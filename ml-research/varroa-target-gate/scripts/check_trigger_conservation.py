#!/usr/bin/env python3
"""Check Stage 1.5 trigger windows against the public Varroa transcriptome assembly.

This is not an allele-frequency analysis. It only tests whether the exact window
is present in the GSE100554 assembly consensus for the targeted transcript.
"""
from __future__ import annotations

import csv
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from target_gate.core import read_fasta  # noqa: E402
from target_gate.offtarget import revcomp  # noqa: E402

TARGETS = {
    "GST_kappa_locus": "VARROA_LOC100907064",
    "esterase_locus": "VARROA_contig_11862",
}
WINDOWS = ROOT / "results" / "trigger-windows.tsv"
GSE = ROOT / "data" / "GSE100554_contigs.fa.gz"
OUT = ROOT / "results" / "stage1-5-consensus-check.tsv"


def main() -> int:
    records = {name: seq.upper() for name, seq in read_fasta(GSE)}
    rows = []
    with WINDOWS.open() as f:
        for row in csv.DictReader(f, delimiter="\t"):
            target = TARGETS[row["locus"]]
            seq = records.get(target)
            state = "missing_target" if seq is None else ("exact" if row["sequence"] in seq or revcomp(row["sequence"]) in seq else "missing")
            rows.append({
                "locus": row["locus"],
                "length_nt": row["length_nt"],
                "start_0based": row["start_0based"],
                "gc_percent": row["gc_percent"],
                "seed_16mer_hits": row["seed_16mer_hits"],
                "target_contig": target,
                "consensus_check": state,
            })
    with OUT.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]), delimiter="\t", lineterminator="\n")
        w.writeheader()
        w.writerows(rows)
    n_exact = sum(r["consensus_check"] == "exact" for r in rows)
    print(f"wrote {OUT} ({len(rows)} rows; exact={n_exact})")
    return 0 if n_exact == len(rows) else 1


if __name__ == "__main__":
    raise SystemExit(main())
