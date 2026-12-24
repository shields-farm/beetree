#!/usr/bin/env python3
"""Run a narrow second-opinion audit with a small local/cloud model.

This is deliberately scoped to one control or one diff, not the whole dossier.
The model is a reviewer, not an oracle; its output is stored verbatim.
"""
from __future__ import annotations

import argparse
import json
import os
import urllib.request
from pathlib import Path

ROOT = Path(os.environ.get("VARROA_TARGET_GATE_ROOT", Path(__file__).resolve().parents[1])).resolve()
BASE = os.environ.get("SECOND_OPINION_BASE_URL", "https://ollama.com/v1")
MODEL = os.environ.get("SECOND_OPINION_MODEL", "inkling-2-small")

CASES = {
    "vadescana": {
        "files": [
            "scripts/check_vadescana_control.py",
            "results/vadescana-control.tsv",
            "controls/vadescana/README.md",
            "target_gate/offtarget.py",
        ],
        "question": """Audit only this vadescana positive control. Answer these questions:
1. Does the script scan both strands of the dsRNA, as the candidate scan does?
2. Is 704 unique 21-mers the expected count for a 372-nt duplex?
3. Does the bee k-mer set have a self-hit, so 0/0 is not just an empty or corrupted reference?
4. Is the claim "0 exact / 0 one-mismatch in bee CDS and full transcriptome" supported?
5. What does this control NOT prove?
Be concrete. Flag any bug. Max 300 words. Return a verdict PASS/WEAK/FAIL first.""",
    },
}


def read(rel: str) -> str:
    return (ROOT / rel).read_text(encoding="utf-8", errors="replace")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--case", default="vadescana", choices=sorted(CASES))
    ap.add_argument("--model", default=MODEL)
    ap.add_argument("--out", default="reviews/second-opinion-vadescana.md")
    ap.add_argument("--max-tokens", type=int, default=12000)
    args = ap.parse_args()

    key = os.environ.get("OLLAMA_API_KEY", "")
    if not key:
        for line in Path(os.path.expanduser("~/.hermes/.env")).read_text().splitlines():
            if line.startswith("OLLAMA_API_KEY="):
                key = line.split("=", 1)[1].strip().strip('"').strip("'")
                break
    if not key:
        raise SystemExit("no OLLAMA_API_KEY")

    case = CASES[args.case]
    parts = []
    for rel in case["files"]:
        parts.append(f"\n===== {rel} =====\n{read(rel)}")
    prompt = case["question"] + "".join(parts)

    body = {
        "model": args.model,
        "messages": [
            {"role": "system", "content": "You are a precise code and data auditor. Be brief. Do not browse. Do not invent results."},
            {"role": "user", "content": prompt},
        ],
        "temperature": 0.1,
        "max_tokens": args.max_tokens,
    }
    req = urllib.request.Request(
        BASE.rstrip("/") + "/chat/completions",
        data=json.dumps(body).encode(),
        headers={"Authorization": "Bearer " + key, "Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=600) as r:
        data = json.loads(r.read())
    msg = data["choices"][0]["message"]
    content = msg.get("content") or ""
    reasoning = msg.get("reasoning") or ""
    out = ROOT / args.out
    out.write_text(
        f"# Second opinion: {args.case}\n\n"
        f"**Model:** {data.get('model', args.model)}\n"
        f"**Usage:** {json.dumps(data.get('usage', {}), sort_keys=True)}\n\n"
        + (f"**Reasoning:** {reasoning}\n\n" if reasoning else "")
        + content
        + "\n",
        encoding="utf-8",
    )
    print(f"wrote {out} content_chars={len(content)} usage={json.dumps(data.get('usage', {}), sort_keys=True)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
