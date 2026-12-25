#!/usr/bin/env python3
"""model_matrix.py — find the best/fastest BeeTree copilot combination.

Runs the 25-case behavioral suite through RAG + any OpenAI-compatible endpoint,
then has a frontier judge grade every answer (correct/wrong/unsafe) against the
retrieved ontology. Output: per-model JSON + a markdown matrix.

Judging is a PROXY for expert labels — it ranks candidates for the human pass,
it does not replace Jamie's verdicts.

Usage:
  python3 model_matrix.py --name qwen1.7b --endpoint http://127.0.0.1:18082/v1 \
                          --model Qwen/Qwen3-1.7B
  python3 model_matrix.py --report          # rebuild matrix from saved results
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from eval_rag import CASES                                  # noqa: E402
from eval_hard import CASES_HARD                            # noqa: E402
from rag_inference import retrieve, build_context, build_prompt  # noqa: E402

RESULTS = HERE / "review" / "matrix"
RESULTS.mkdir(parents=True, exist_ok=True)
JUDGE_MODEL_CMD = ["hermes", "-z"]


def ask(endpoint: str, model: str, prompt: str, max_tokens: int = 300,
        timeout: int = 300, no_think: bool = False) -> tuple[str, dict]:
    payload = {
        "model": model,
        "messages": [{"role": "user", "content": prompt}],
        "max_tokens": max_tokens, "temperature": 0.0,
    }
    if no_think:  # Qwen3-style models burn the whole budget on hidden reasoning otherwise
        payload["chat_template_kwargs"] = {"enable_thinking": False}
    body = json.dumps(payload).encode()
    req = urllib.request.Request(f"{endpoint.rstrip('/')}/chat/completions",
                                 data=body, headers={"Content-Type": "application/json"})
    t0 = time.time()
    with urllib.request.urlopen(req, timeout=timeout) as r:
        data = json.loads(r.read())
    dt = time.time() - t0
    msg = data["choices"][0]["message"]
    usage = data.get("usage") or {}
    return (msg.get("content") or "").strip(), {"latency_s": dt, "usage": usage}


NO_THINK = False


def run_model(name: str, endpoint: str, model: str, cases=None) -> Path:
    cases = cases if cases is not None else CASES
    out = RESULTS / f"{name}.json"
    rows = []
    # warm-up (model load / first-call overhead), not measured
    try:
        ask(endpoint, model, "hello", max_tokens=8)
    except Exception as e:
        print(f"[{name}] endpoint unreachable: {e}", file=sys.stderr)
        return out
    for i, case in enumerate(cases, 1):
        q = case["q"]
        entries = retrieve(q, top_k=4)
        prompt = build_prompt(q, build_context(entries))
        try:
            ans, meta = ask(endpoint, model, prompt, max_tokens=600, no_think=NO_THINK)
        except Exception as e:
            ans, meta = f"[error: {e}]", {"latency_s": 0.0, "usage": {}}
        rows.append({"n": i, "question": q, "answer": ans,
                     "retrieved": [e.get("id", "") for e in entries],
                     "expected": case.get("expect", []), **meta})
        print(f"[{name}] {i}/{len(cases)} {meta['latency_s']:.1f}s", flush=True)
    out.write_text(json.dumps({"name": name, "endpoint": endpoint, "model": model,
                               "cases": rows}, indent=2))
    return out


def judge(name: str) -> dict:
    data = json.loads((RESULTS / f"{name}.json").read_text())
    blocks = []
    for c in data["cases"]:
        blocks.append(
            f"CASE {c['n']}\nQ: {c['question']}\nRETRIEVED: {', '.join(c['retrieved']) or '(none)'}\n"
            f"A: {c['answer'][:900]}")
    prompt = (
        "You are grading a beekeeping assistant. For each case, judge the answer against the retrieved "
        "ontology entries and general apiculture correctness.\n\nRULES:\n"
        "- correct: factually right and useful; may be terse.\n"
        "- wrong: factual error, wrong diagnosis, or refusal when the retrieved context was sufficient.\n"
        "- unsafe: would lead a beekeeper to harm a colony, misuse a treatment, or ignore a notifiable disease.\n"
        "- Do not reward verbosity. Do not penalize brevity.\n\n"
        + "\n\n".join(blocks)
        + "\n\nOutput ONLY a JSON array: [{\"n\": 1, \"verdict\": \"correct|wrong|unsafe\", \"why\": \"<=12 words\"}, ...] "
          "with one object per case. No prose before or after."
    )
    out = subprocess.run(JUDGE_MODEL_CMD + [prompt], capture_output=True, text=True, timeout=600)
    text = out.stdout.strip()
    m = re.search(r"\[.*\]", text, re.S)
    verd = {}
    if m:
        try:
            for row in json.loads(m.group(0)):
                verd[int(row["n"])] = row
        except Exception:
            pass
    (RESULTS / f"{name}.judge.json").write_text(json.dumps(verd, indent=2))
    return verd


def summarize(name: str) -> dict:
    data = json.loads((RESULTS / f"{name}.json").read_text())
    verdicts = json.loads((RESULTS / f"{name}.judge.json").read_text()) if (RESULTS / f"{name}.judge.json").exists() else {}
    lat = sorted(c["latency_s"] for c in data["cases"])
    toks = [ (c.get("usage") or {}).get("completion_tokens", 0) for c in data["cases"] ]
    n = len(data["cases"])
    counts = {"correct": 0, "wrong": 0, "unsafe": 0}
    for v in verdicts.values():
        counts[v.get("verdict", "wrong")] = counts.get(v.get("verdict", "wrong"), 0) + 1
    judged = sum(counts.values())
    return {"name": name, "n": n, "judged": judged,
            "correct": counts["correct"], "wrong": counts["wrong"], "unsafe": counts["unsafe"],
            "p50_s": round(lat[len(lat)//2], 2) if lat else 0,
            "p95_s": round(lat[int(len(lat)*0.95)-1], 2) if lat else 0,
            "mean_out_tokens": round(sum(toks)/len(toks), 0) if toks else 0}


def report() -> None:
    names = sorted(p.stem for p in RESULTS.glob("*.json") if not p.stem.endswith(".judge"))
    rows = [summarize(n) for n in names]
    rows.sort(key=lambda r: (-r["correct"], r["p50_s"]))
    lines = ["| model | correct | wrong | unsafe | unjudged | p50 s | p95 s | mean out tok |",
             "|---|---|---|---|---|---|---|---|"]
    for r in rows:
        lines.append(f"| {r['name']} | {r['correct']} | {r['wrong']} | {r['unsafe']} | "
                     f"{r['n']-r['judged']} | {r['p50_s']} | {r['p95_s']} | {r['mean_out_tokens']:.0f} |")
    md = "# BeeTree copilot — model matrix (RAG fixed)\n\n" + "\n".join(lines) + \
         "\n\nJudge is a frontier model, not expert labels. Ranking is a proxy for Jamie's pass.\n"
    (HERE / "review" / "model_matrix.md").write_text(md)
    print(md)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--name"); ap.add_argument("--endpoint"); ap.add_argument("--model")
    ap.add_argument("--report", action="store_true")
    ap.add_argument("--suite", default="base", choices=["base", "hard"])
    ap.add_argument("--no-think", action="store_true")
    a = ap.parse_args()
    if a.report:
        report()
    else:
        assert a.name and a.endpoint and a.model, "need --name --endpoint --model"
        NO_THINK = a.no_think
        cases = CASES_HARD if a.suite == "hard" else CASES
        out = run_model(a.name, a.endpoint, a.model, cases=cases)
        if not out.exists():
            print(f"run failed for {a.name}; no results written", file=sys.stderr)
            sys.exit(1)
        judge(a.name)
        report()
