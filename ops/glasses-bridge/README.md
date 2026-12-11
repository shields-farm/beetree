# BeeTree glasses bridge

Hands-free link between the Mentra Live glasses and BeeTree:

```
Mentra Live  →  Mentra app (this miniapp)  →  beetree-glasses-receiver.py  →  BeeTree /api/chat
                                                   │                              │
                                                   ├─ air-gapped spool             └─ streamed answer
                                                   └─ utterances/*.wav (QA)       → miniapp → speaker
```

## Layout

| Path | What it is |
|---|---|
| `beetree-glasses-receiver.py` | HTTP receiver on port **18791**. `/ingest` (audio spools, omi-style), `/v1/utterance` (STT + BeeTree round trip), `/health`. |
| `miniapp/` | Snapshot of the "BeeTree Bridge" Mentra miniapp (background service + status UI). Canonical dev copy lives at `~/Sites/beetree-glasses`; this is the reviewed snapshot for the repo. |

## Deploy the receiver

1. Copy `beetree-glasses-receiver.py` to `~/.hermes/scripts/` (or any stable path).
2. Give it a token and the LAN bind (token deliberately **not** in this file):

   ```
   GLASSES_RECEIVER_TOKEN=<long random string>
   GLASSES_RECEIVER_BIND=<mac LAN IP>     # never 0.0.0.0 — LAN only
   ```

3. Run it under a supervised process. On the Mac Studio it is a `LaunchAgent`
   (`~/Library/LaunchAgents/com.markshields.beetree-glasses-receiver.plist`)
   with `RunAtLoad` + `KeepAlive`, running as the login user. It survives reboots.

The receiver calls BeeTree **on localhost** (`BEETREE_URL`, default
`http://127.0.0.1:3001`) and reads `BEETREE_API_KEY` from the BeeTree
`server/.env` at request time. Nothing secret is baked in.

### `/v1/utterance` contract

`POST /v1/utterance` with

```json
{ "sampleRate": 16000, "chunks": [{"data": "<base64 PCM s16le>", "sampleRate": 16000}, ...] }
```

(or a single `"pcm_b64"` blob). Response `200`:

```json
{ "answer": "...", "transcript": "...", "stt_seconds": 0.3, "chat_seconds": 14.7, "upstream_ok": true }
```

Pipeline: concat chunks → whisper.cpp (`ggml-base.en`, local) → BeeTree
`/api/chat` → answer text. The miniapp then speaks `answer` via the phone.
Every exchange is appended to `memories/glasses-audio/utterances/utterances.jsonl`.

## Build & install the miniapp

```sh
cd ~/Sites/beetree-glasses        # dev copy
bun install
bun dev                            # dev QR → Settings → Mini App Development → Scan
bun run release                    # persistent install
```

Set `AUTH_TOKEN` in `src/background/config.ts` to the same value as
`GLASSES_RECEIVER_TOKEN` **before** building — the repo ships it empty on
purpose. The dev loop requires the phone and this machine on the same Wi-Fi.

### Controls

- **Short press** on the glasses button — start/stop an utterance capture;
  on stop, it's sent to `/v1/utterance` and the answer is spoken.
- **Long press** — speaks the current queue depth aloud.
- Miniapp UI — `Flush now` / `Clear queue`, plus an `Ask BeeTree` button
  equivalent to the short press.

## Known limits

- **Wake word is not in this build.** Triggering is the button (or the Ask
  button). The KWS path (custom "hey buzz" openWakeWord model) is tracked
  separately; see `docs/adr/0001-glasses-field-loop.md`.
- BeeTree `/api/chat` is not fast: expect ~15–60 s for a spoken answer today.
  Streaming TTS or a lower-latency model tier would fix this.
- Utterances are transcribed by `ggml-base.en` — fine for commands, mediocre
  for long monologues.
