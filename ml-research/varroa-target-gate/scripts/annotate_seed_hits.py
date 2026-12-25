#!/usr/bin/env python3
"""Annotate bee 21-mer one-mismatch hits with guide-strand seed position.

The off-target screen scans both strands and records the mismatch position in
the scanned candidate k-mer. RNAi interpretation needs the position in the
expected guide strand (the strand complementary to the bee transcript). This
script adds that orientation without changing the underlying hits.
"""
from __future__ import annotations

import csv
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from target_gate.offtarget import revcomp  # noqa: E402

IN = ROOT / "results" / "dsrna-rna-mismatch-hits.tsv"
OUT = ROOT / "results" / "dsrna-rna-mismatch-hits-seed.tsv"


def region(pos1: int) -> str:
    if pos1 == 1:
        return "5p_terminal"
    if 2 <= pos1 <= 8:
        return "seed"
    if 9 <= pos1 <= 12:
        return "cleavage_region"
    return "3p_half"


with IN.open() as f:
    rows = list(csv.DictReader(f, delimiter="\t"))

fields = (rows[0].keys() if rows else []) and list(rows[0].keys()) + [
    "guide_mismatch_pos_0based",
    "guide_mismatch_pos_1based",
    "guide_region",
]
with OUT.open("w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=fields, delimiter="\t")
    w.writeheader()
    for r in rows:
        mismatch_pos = int(r["mismatch_pos"])
        guide_pos0 = 20 - mismatch_pos
        guide_pos1 = guide_pos0 + 1
        r = dict(r)
        r["guide_mismatch_pos_0based"] = guide_pos0
        r["guide_mismatch_pos_1based"] = guide_pos1
        r["guide_region"] = region(guide_pos1)
        w.writerow(r)
print(f"wrote {OUT} ({len(rows)} rows)")
for r in csv.DictReader(OUT.open(), delimiter="\t"):
    print(r["protein_id"], r["candidate_strand"], f"guide_pos={r['guide_mismatch_pos_1based']}", r["guide_region"])
