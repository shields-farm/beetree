"""Shared IO and provenance helpers for target-gate."""
from __future__ import annotations

import gzip
import hashlib
import json
import os
import shlex
import shutil
import subprocess
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterable

import yaml


def expand(path: str | Path) -> Path:
    return Path(os.path.expandvars(os.path.expanduser(str(path)))).resolve()


def ensure_dir(path: str | Path) -> Path:
    p = expand(path)
    p.mkdir(parents=True, exist_ok=True)
    return p


def now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def sha256_file(path: str | Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def read_fasta(path: str | Path) -> list[tuple[str, str]]:
    p = expand(path)
    if p.suffix == ".gz":
        fh = gzip.open(p, "rt", encoding="utf-8", errors="replace")
    else:
        fh = open(p, "r", encoding="utf-8", errors="replace")
    records: list[tuple[str, str]] = []
    header = None
    seq: list[str] = []
    with fh:
        for line in fh:
            line = line.rstrip("\n\r")
            if line.startswith(">"):
                if header is not None:
                    records.append((header, "".join(seq)))
                header = line[1:]
                seq = []
            elif header is not None:
                seq.append(line.strip())
        if header is not None:
            records.append((header, "".join(seq)))
    return records


def write_fasta(path: str | Path, records: Iterable[tuple[str, str]]) -> Path:
    p = expand(path)
    ensure_dir(p.parent)
    with open(p, "w", encoding="utf-8") as f:
        for header, seq in records:
            f.write(f">{header}\n")
            for i in range(0, len(seq), 70):
                f.write(seq[i : i + 70] + "\n")
    return p


def fasta_ids(records: Iterable[tuple[str, str]]) -> dict[str, str]:
    return {h.split()[0]: s for h, s in records}


def gunzip_to(src: str | Path, dst: str | Path) -> Path:
    src_p, dst_p = expand(src), expand(dst)
    if dst_p.exists() and dst_p.stat().st_size > 0:
        return dst_p
    ensure_dir(dst_p.parent)
    with gzip.open(src_p, "rb") as fin, open(dst_p, "wb") as fout:
        shutil.copyfileobj(fin, fout)
    return dst_p


def run(cmd: list[str], cwd: str | Path | None = None) -> subprocess.CompletedProcess:
    p = subprocess.run(cmd, cwd=str(cwd) if cwd else None, text=True, capture_output=True)
    if p.returncode != 0:
        raise RuntimeError(
            f"command failed ({p.returncode}): {' '.join(shlex.quote(x) for x in cmd)}\n"
            f"stdout:\n{p.stdout[-4000:]}\nstderr:\n{p.stderr[-4000:]}"
        )
    return p


def download(url: str, dst: str | Path) -> Path:
    out = expand(dst)
    if out.exists() and out.stat().st_size > 0:
        return out
    ensure_dir(out.parent)
    run(["curl", "-fsSL", "-A", "Mozilla/5.0", "--retry", "3", "--max-time", "600", "-o", str(out), url])
    return out


def load_config(path: str | Path) -> dict:
    p = expand(path)
    with open(p, "r", encoding="utf-8") as f:
        cfg = yaml.safe_load(f)
    cfg["_config_path"] = str(p)
    cfg["_config_dir"] = str(p.parent)
    return cfg


def add_provenance(outdir: str | Path, section: str, data: dict) -> None:
    p = expand(outdir) / "provenance.json"
    existing = {}
    if p.exists():
        existing = json.loads(p.read_text())
    existing.setdefault(section, []).append({"time": now_iso(), **data})
    p.write_text(json.dumps(existing, indent=2, sort_keys=True) + "\n")


def tool_version(name: str) -> str:
    try:
        p = subprocess.run([name, "--version"], text=True, capture_output=True, timeout=10)
        text = (p.stdout or p.stderr).strip().splitlines()
        return text[0] if text else "unknown"
    except Exception:
        return "missing"
