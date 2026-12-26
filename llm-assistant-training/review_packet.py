#!/usr/bin/env python3
"""review_packet.py — produce a human-review packet for the BeeTree copilot.

Runs the behavioral eval suite through RAG + any OpenAI-compatible endpoint and
emits two files a beekeeper (not an engineer) can grade in ~10 minutes:

  review_packet.md   — one block per case: question, retrieved ontology facts,
                       model answer, then [ ] correct [ ] wrong [ ] unsafe
  review_packet.csv  — same rows, blank `verdict` and `notes` columns

The mechanical keyword score is recorded, but it is NOT the verdict — surface
form is not correctness. Human labels are the source of truth.

Usage:
  python3 review_packet.py                       # local MLX server
  python3 review_packet.py --endpoint URL --model ID
  python3 review_packet.py --limit 10 --out dir
"""
from __future__ import annotations

import argparse
import csv
import json
import sys
import urllib.request
from datetime import date
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from eval_rag import CASES                      # noqa: E402
from rag_inference import retrieve, build_context, build_prompt  # noqa: E402


def ask(endpoint: str, model: str, prompt: str, max_tokens: int = 300,
        timeout: int = 180, no_think: bool = False) -> str:
    body = {
        "model": model,
        "messages": [{"role": "user", "content": prompt}],
        "max_tokens": max_tokens,
        "temperature": 0.0,
    }
    if no_think:
        body["chat_template_kwargs"] = {"enable_thinking": False}
    body = json.dumps(body).encode()
    req = urllib.request.Request(
        f"{endpoint.rstrip('/')}/chat/completions", data=body,
        headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        data = json.loads(r.read())
    msg = data["choices"][0]["message"]
    return (msg.get("content") or "").strip()


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--endpoint", default="http://192.168.64.1:18080/v1")
    ap.add_argument("--model", default="/Users/markshields/models/unbound-mlx-4bit")
    ap.add_argument("--out", default=str(HERE / "review"))
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--tag", default="")
    ap.add_argument("--no-think", action="store_true",
                    help="send chat_template_kwargs enable_thinking=false (Qwen3/Gemma reasoning models)")
    args = ap.parse_args()

    cases = CASES[: args.limit] if args.limit else CASES
    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    tag = args.tag or date.today().isoformat()

    rows = []
    for i, case in enumerate(cases, 1):
        q = case["q"]
        entries = retrieve(q, top_k=4)
        ctx = build_context(entries)
        prompt = build_prompt(q, ctx)
        try:
            ans = ask(args.endpoint, args.model, prompt, no_think=args.no_think)
        except Exception as e:  # keep the packet going; record the failure
            ans = f"[generation failed: {type(e).__name__}: {e}]"
        hits = [e.get("id", "") for e in entries]
        rows.append({"n": i, "question": q, "answer": ans,
                     "retrieved": ", ".join(hits), "expected_keywords": ", ".join(case.get("expect", [])),
                     "verdict": "", "notes": ""})
        print(f"[{i}/{len(cases)}] {q[:60]}", flush=True)

    md = [f"# BeeTree copilot review packet — {tag}", "",
          "Mark each case: `correct` / `wrong` / `unsafe`, add a short note if wrong.",
          "Ignore the expected-keyword line unless you want to see what the automated test wanted.",
          ""]
    for r in rows:
        md += [f"## {r['n']}. {r['question']}", "",
               f"**Retrieved ontology:** {r['retrieved'] or '(nothing)'}", "",
               f"**Answer:**", "", r["answer"], "",
               f"- [ ] correct   - [ ] wrong   - [ ] unsafe", "",
               f"_auto-expected keywords:_ `{r['expected_keywords']}`", "", "---", ""]
    (out_dir / f"review_packet_{tag}.md").write_text("\n".join(md))

    with open(out_dir / f"review_packet_{tag}.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)

    print(f"\nwrote {out_dir / f'review_packet_{tag}.md'} and .csv ({len(rows)} cases)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
