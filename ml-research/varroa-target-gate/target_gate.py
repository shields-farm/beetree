#!/usr/bin/env python3
"""CLI for target-gate."""
from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

os.environ.setdefault("VARROA_TARGET_GATE_ROOT", str(Path(__file__).resolve().parent))

from target_gate.core import load_config
from target_gate.domains import run_domains
from target_gate.expression import run_expression
from target_gate.offtarget import run_offtarget
from target_gate.orthology import run_orthologs
from target_gate.report import write_report
from target_gate.structure import run_structure


def _run_step(name, func, cfg, force):
    print(f"\n== {name} ==")
    try:
        path = func(cfg, force=force)
        print(f"[{name}] -> {path}")
        return True
    except Exception as e:
        print(f"[{name}] FAILED: {type(e).__name__}: {e}", file=sys.stderr)
        return False


def main(argv=None) -> int:
    p = argparse.ArgumentParser(description="Stage-1 target evidence gate")
    p.add_argument("--config", required=True, help="YAML config path")
    p.add_argument("--force", action="store_true", help="recompute cached stages")
    sub = p.add_subparsers(dest="command", required=True)
    for name in ["run", "domains", "expression", "orthologs", "offtarget", "structure", "report"]:
        sub.add_parser(name)
    args = p.parse_args(argv)
    cfg = load_config(args.config)

    ok = True
    if args.command in {"run", "domains"}:
        ok &= _run_step("domains", run_domains, cfg, args.force)
    if args.command in {"run", "expression"}:
        ok &= _run_step("expression", run_expression, cfg, args.force)
    if args.command in {"run", "orthologs"}:
        ok &= _run_step("orthologs", run_orthologs, cfg, args.force)
    if args.command in {"run", "offtarget"}:
        ok &= _run_step("offtarget", run_offtarget, cfg, args.force)
    if args.command in {"run", "structure"}:
        ok &= _run_step("structure", run_structure, cfg, args.force)
    if args.command in {"run", "report"}:
        ok &= _run_step("report", lambda c, force=False: write_report(c), cfg, args.force)
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
