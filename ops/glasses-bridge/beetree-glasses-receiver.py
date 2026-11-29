#!/usr/bin/env python3
"""
BeeTree glasses audio receiver.

Accepts batched raw-audio POSTs from the BeeTree Bridge miniapp running in the
Mentra App, spools them to disk, and forwards to the Hermes STT stage.

Store-and-forward by design (same contract as the Omi receiver): ack fast,
write the media first and the sidecar JSON last, and never let the sender wait
on a slow downstream call. The glasses' forwarder treats a non-2xx as "keep it
queued", so a 202 here means the batch is safely on disk.

Port 18791. Deliberately NOT 18789 (Omi receiver), 18790 (Renpho scale receiver), or
8787 (Hermes API server). Check the port is free before binding — three neighbours in
this range are already taken on this machine.

Run:  python3 beetree-glasses-receiver.py
Logs: ~/.hermes/logs/beetree-glasses-receiver.log
Data: ~/.hermes/memories/glasses-audio/YYYY-MM-DD/<unix-ms>/
"""

from __future__ import annotations

import base64
import hashlib
import json
import logging
import os
import re
import subprocess
import sys
import time
import urllib.request
import wave
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

# --- config ------------------------------------------------------------------

HERMES_HOME = Path(os.environ.get("HERMES_HOME", Path.home() / ".hermes"))
DATA_ROOT = HERMES_HOME / "memories" / "glasses-audio"
LOG_PATH = HERMES_HOME / "logs" / "beetree-glasses-receiver.log"
PORT = int(os.environ.get("GLASSES_RECEIVER_PORT", "18791"))
# Bind address. Default stays 0.0.0.0 for compatibility, but set this to the
# LAN address (e.g. 192.168.86.76) so the receiver is not reachable over the
# tailnet at all — the glasses have no Tailscale client and only need the LAN.
BIND_HOST = os.environ.get("GLASSES_RECEIVER_BIND", "0.0.0.0")

# Optional bearer token. Set this to reject unauthenticated posts — the
# receiver binds to *:PORT, so anything on the tailnet can reach it.
AUTH_TOKEN = os.environ.get("GLASSES_RECEIVER_TOKEN", "")

# Hard caps so a malformed or hostile payload cannot fill the disk.
MAX_BODY_BYTES = 8 * 1024 * 1024
MAX_CHUNK_BYTES = 2 * 1024 * 1024

# --- logging -----------------------------------------------------------------

LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(message)s",
    handlers=[logging.FileHandler(LOG_PATH), logging.StreamHandler(sys.stdout)],
)
log = logging.getLogger("glasses-receiver")

# --- helpers -----------------------------------------------------------------

_SAFE_ID = re.compile(r"[^A-Za-z0-9._-]")


def safe_id(value: object, fallback: str = "unknown") -> str:
    """Sanitize an id that arrived over the wire before it becomes a path part.

    Strips separators and leading/trailing dots so it can neither be a dotfile
    nor escape the state directory.
    """
    cleaned = _SAFE_ID.sub("", str(value or ""))[:64].strip(".")
    return cleaned or fallback


def declared_ext(fmt: object) -> str:
    """Map a reported audio format to a file extension.

    Whitelist, never passthrough: the format string arrives over the wire, and
    a hostile value like "../sh" would otherwise name a file something
    executable inside the data dir. Unknown formats become "bin".
    """
    if not fmt:
        return "bin"
    f = str(fmt).lower()
    if "lc3" in f:
        return "lc3"
    if "opus" in f:
        return "opus"
    if "pcm" in f or "l16" in f:
        return "pcm"
    return "bin"


def sniff_audio(blob: bytes, ext: str) -> str:
    """Trust magic bytes over the declared format.

    A mislabelled payload otherwise reaches STT as a valid-looking file. When
    the bytes disagree with the declaration, the bytes win.
    """
    if blob[:4] == b"\x1a\x45\xdf\xa3":
        return "webm"  # EBML
    if blob[:4] == b"OggS":
        return "ogg"
    if blob[:3] == b"ID3" or blob[:2] in (b"\xff\xfb", b"\xff\xf3"):
        return "mp3"
    if blob[:4] == b"RIFF" and blob[8:12] == b"WAVE":
        return "wav"
    return ext


def write_batch(payload: dict) -> Path:
    """Spool one batch to disk. Returns the directory it was written to.

    Ordering rule: audio files first, sidecar JSON last. The sidecar is the
    commit marker, so a crash mid-write can never leave an entry pointing at a
    truncated image/audio file.
    """
    day = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    stamp = int(time.time() * 1000)
    dest = DATA_ROOT / day / str(stamp)
    dest.mkdir(parents=True, exist_ok=True)

    chunks = payload.get("chunks") or []
    written = []

    for i, chunk in enumerate(chunks):
        raw = chunk.get("data")
        if not isinstance(raw, str):
            continue
        try:
            blob = base64.b64decode(raw, validate=False)
        except Exception as exc:  # malformed base64 — skip, don't fail the batch
            log.warning("chunk %d: base64 decode failed: %s", i, exc)
            continue
        if not blob or len(blob) > MAX_CHUNK_BYTES:
            log.warning("chunk %d: implausible size %d, skipping", i, len(blob))
            continue

        ext = sniff_audio(blob, declared_ext(chunk.get("format")))
        name = f"{i:04d}-{safe_id(chunk.get('at', i), str(i))}.{ext}"
        (dest / name).write_bytes(blob)

        written.append(
            {
                "file": name,
                "bytes": len(blob),
                "sha256": hashlib.sha256(blob).hexdigest(),
                "captured_at": chunk.get("at"),
                "declared_format": chunk.get("format"),
                "resolved_format": ext,
                "sample_rate": chunk.get("sampleRate"),
            }
        )

    # The commit marker. Written last, always.
    sidecar = {
        "received_at": stamp,
        "source": safe_id(payload.get("source"), "unknown"),
        "package_name": safe_id(payload.get("packageName"), "unknown"),
        "captured_from": payload.get("capturedFrom"),
        "captured_to": payload.get("capturedTo"),
        "chunk_count": len(written),
        "chunks": written,
        "forwarded": False,
    }
    (dest / "batch.json").write_text(json.dumps(sidecar, indent=2))

    return dest


# --- utterance → answer (glasses voice loop, phase 1) -------------------------

WHISPER_BIN = os.environ.get("WHISPER_BIN", "/opt/homebrew/bin/whisper-cli")
WHISPER_MODEL = os.environ.get("WHISPER_MODEL", str(HERMES_HOME / "models" / "ggml-base.en.bin"))
UTTERANCE_DIR = DATA_ROOT / "utterances"
BEETREE_URL = os.environ.get("BEETREE_URL", "http://127.0.0.1:3001")
BEETREE_ENV = Path(os.environ.get("BEETREE_ENV", "/Users/markshields/beetree/server/.env"))
UTTERANCE_TIMEOUT_S = int(os.environ.get("UTTERANCE_TIMEOUT_S", "120"))


def _beetree_api_key() -> str:
    """Read BEETREE_API_KEY from the BeeTree server's .env at call time.

    Keeps the token out of this file, the plist, and the process environment.
    """
    try:
        for line in BEETREE_ENV.read_text().splitlines():
            m = re.match(r"^\s*BEETREE_API_KEY\s*=\s*(.+?)\s*$", line)
            if m:
                return m.group(1).strip().strip('"').strip("'")
    except OSError:
        pass
    return os.environ.get("BEETREE_API_KEY", "")


def _pcm_to_wav(pcm: bytes, path: Path, sample_rate: int = 16000) -> None:
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sample_rate)
        w.writeframes(pcm)


def transcribe(wav_path: Path) -> str:
    """Local whisper.cpp. Returns the transcript, or '' on failure."""
    try:
        out = subprocess.run(
            [WHISPER_BIN, "-m", WHISPER_MODEL, "-f", str(wav_path), "-nt", "-np"],
            capture_output=True, timeout=90, text=True, check=False,
        )
        return re.sub(r"\s+", " ", out.stdout).strip()
    except Exception as exc:
        log.warning("whisper failed: %s", exc)
        return ""


def ask_beetree(question: str) -> str:
    """One-shot call to BeeTree /api/chat (non-streaming). Returns the answer text."""
    key = _beetree_api_key()
    if not key:
        return "BeeTree API key not found; the hive brain is unreachable."
    body = json.dumps({
        "messages": [{"role": "user", "content": question}],
        "stream": False,
    }).encode()
    req = urllib.request.Request(
        BEETREE_URL.rstrip("/") + "/api/chat",
        data=body, method="POST",
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {key}"},
    )
    with urllib.request.urlopen(req, timeout=UTTERANCE_TIMEOUT_S) as resp:
        payload = json.loads(resp.read())
    return str(
        payload.get("content") or payload.get("error") or payload.get("message") or ""
    ).strip()


def _log_utterance(result: dict, stamp: int) -> None:
    try:
        UTTERANCE_DIR.mkdir(parents=True, exist_ok=True)
        with (UTTERANCE_DIR / "utterances.jsonl").open("a") as f:
            f.write(json.dumps({"at": stamp, **result}) + "\n")
    except OSError:
        log.warning("could not append utterance log")


def handle_utterance(payload: dict) -> tuple[int, dict]:
    """Glasses voice round trip: PCM in, answer text out.

    Phase-1 note: the caller (the Mentra miniapp) decides when an utterance
    exists (button-triggered capture until a wake-word model ships). The
    receiver does NOT run a wake word here; that stage lands separately.
    """
    # Two accepted shapes: (a) one pcm_b64 blob (whole utterance),
    # (b) chunks: [{data: <b64>, sampleRate?}] as emitted by the miniapp's
    # in-flight chunk stream — no client-side re-assembly needed.
    chunks = payload.get("chunks")
    if isinstance(chunks, list):
        parts = []
        for ch in chunks:
            blob = ch.get("data") if isinstance(ch, dict) else None
            if not isinstance(blob, str):
                continue
            try:
                parts.append(base64.b64decode(blob))
            except Exception:
                continue
        pcm = b"".join(parts)
        if not pcm:
            return 400, {"error": "no decodable chunks"}
    else:
        raw = payload.get("pcm_b64") or payload.get("data")
        if not isinstance(raw, str):
            return 400, {"error": "pcm_b64 or chunks required"}
        try:
            pcm = base64.b64decode(raw)
        except Exception:
            return 400, {"error": "bad base64"}
    rate = int(payload.get("sampleRate") or 16000)
    if rate != 16000:
        return 400, {"error": f"sampleRate must be 16000, got {rate}"}
    if len(pcm) < 1600:
        return 400, {"error": "utterance too short"}
    if len(pcm) > 16_000_000:
        return 413, {"error": "utterance too long"}

    UTTERANCE_DIR.mkdir(parents=True, exist_ok=True)
    stamp = int(time.time() * 1000)
    wav = UTTERANCE_DIR / f"{stamp}.wav"
    _pcm_to_wav(pcm, wav, rate)

    t0 = time.time()
    transcript = transcribe(wav)
    stt_s = time.time() - t0
    if not transcript:
        result = {"answer": "", "transcript": "", "error": "stt_failed",
                  "stt_seconds": round(stt_s, 2)}
        _log_utterance(result, stamp)
        return 422, result

    def _query():
        return ask_beetree(transcript)

    t0 = time.time()
    upstream_ok = True
    try:
        answer = _query()
    except Exception as exc1:
        log.warning("beetree call failed once (%s); retrying in 5s", exc1)
        time.sleep(5)
        try:
            answer = _query()
        except Exception as exc2:
            log.exception("beetree call failed after retry")
            answer = "Sorry — BeeTree didn't answer in time. Ask again in a moment."
            upstream_ok = False
    chat_s = time.time() - t0

    result = {
        "answer": answer,
        "upstream_ok": upstream_ok,
        "transcript": transcript,
        "stt_seconds": round(stt_s, 2),
        "chat_seconds": round(chat_s, 2),
        "wav": str(wav),
    }
    _log_utterance(result, stamp)
    return 200, result

# --- HTTP --------------------------------------------------------------------


class Receiver(BaseHTTPRequestHandler):
    server_version = "BeeTreeGlasses/1.0"

    def _send(self, code: int, body: dict) -> None:
        data = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _authorized(self) -> bool:
        if not AUTH_TOKEN:
            return True
        header = self.headers.get("Authorization", "")
        return header == f"Bearer {AUTH_TOKEN}"

    def do_GET(self) -> None:  # noqa: N802
        if self.path.split("?")[0] == "/health":
            self._send(
                200,
                {
                    "ok": True,
                    "auth_required": bool(AUTH_TOKEN),
                    "routes": ["/ingest", "/hooks/glasses", "/v1/utterance", "/health"],
                    "data_root": str(DATA_ROOT),
                },
            )
            return
        self._send(404, {"error": "not found"})

    def do_POST(self) -> None:  # noqa: N802
        path = self.path.split("?")[0]
        if path not in ("/ingest", "/hooks/glasses", "/v1/utterance"):
            self._send(404, {"error": "not found"})
            return

        if not self._authorized():
            log.warning("401 unauthorized from %s", self.client_address[0])
            self._send(401, {"error": "unauthorized"})
            return

        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            self._send(400, {"error": "bad content-length"})
            return

        if length <= 0 or length > MAX_BODY_BYTES:
            self._send(413, {"error": "body too large or empty"})
            return

        raw = self.rfile.read(length)
        try:
            payload = json.loads(raw)
        except Exception:
            self._send(400, {"error": "invalid json"})
            return

        if not isinstance(payload, dict):
            self._send(400, {"error": "expected a json object"})
            return

        if path == "/v1/utterance":
            code, out = handle_utterance(payload)
            self._send(code, out)
            return

        try:
            dest = write_batch(payload)
        except Exception as exc:
            log.exception("write failed: %s", exc)
            self._send(500, {"error": "write failed"})
            return

        log.info(
            "stored %s chunks -> %s",
            payload.get("chunk_count") or len(payload.get("chunks") or []),
            dest,
        )
        # 202: spooled to disk. The sender may drop the batch.
        self._send(202, {"stored": True, "path": str(dest)})

    def log_message(self, format: str, *args) -> None:  # noqa: A002 - stdlib name
        log.debug("%s - %s", self.client_address[0], format % args)


def main() -> int:
    DATA_ROOT.mkdir(parents=True, exist_ok=True)
    log.info("glasses receiver listening on %s:%d", BIND_HOST, PORT)
    log.info("data root: %s", DATA_ROOT)
    log.info("auth: %s", "bearer token required" if AUTH_TOKEN else "DISABLED")

    server = ThreadingHTTPServer((BIND_HOST, PORT), Receiver)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        log.info("shutting down")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())