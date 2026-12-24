#!/usr/bin/env python3
"""Positive-control check: vadescana vs the honey-bee off-target screen.

This does not assess efficacy. It checks whether the known commercial RNAi
active ingredient passes the same 21-mer bee off-target screen applied to the
candidate genes. A strong result is zero exact and zero one-mismatch hits in
both bee CDS and the full bee transcriptome.
"""
from __future__ import annotations

import argparse
import csv
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from target_gate.core import read_fasta  # noqa: E402
from target_gate.offtarget import kmers, one_mismatch_variants  # noqa: E402

VADescANA = ROOT / "controls" / "vadescana" / "vadescana.fa"


def scan(source: Path, seq: str) -> dict:
    bee = set()
    nc = mrna = other = 0
    for header, s in read_fasta(source):
        header_l = header.lower()
        kind = "ncRNA" if "ncrna" in header_l else "mRNA" if "mrna" in header_l else "other"
        for _, k in kmers(s.upper(), 21):
            if "N" not in k:
                bee.add(k)
                if kind == "ncRNA":
                    nc += 1
                elif kind == "mRNA":
                    mrna += 1
                else:
                    other += 1
    exact = 0
    one = 0
    one_hits = []
    for pos, k in kmers(seq, 21):
        if k in bee:
            exact += 1
            continue
        variants = [v for v in one_mismatch_variants(k) if v in bee]
        if variants:
            one += 1
            one_hits.append((pos, k, len(variants)))
    return {
        "source": source.name,
        "exact_hits": exact,
        "one_mismatch_hits": one,
        "unique_21mers": len(set(k for _, k in kmers(seq, 21))),
        "one_mismatch_positions": ",".join(str(x[0]) for x in one_hits) or "-",
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--write", action="store_true", help="write results/vadescana-control.tsv")
    args = ap.parse_args()

    records = read_fasta(VADescANA)
    if len(records) != 1:
        raise SystemExit("expected exactly one vadescana record")
    seq = records[0][1].upper().replace("U", "T")
    if len(seq) != 372:
        raise SystemExit(f"vadescana sequence length {len(seq)} != 372")

    cal = read_fasta(ROOT / "controls" / "vadescana" / "XM_022799184.1.fna")[0][1].upper().replace("U", "T")
    if seq not in cal:
        raise SystemExit("vadescana sequence is not an exact substring of XM_022799184.1")
    print(f"vadescana maps exactly to XM_022799184.1 at 1-based position {cal.find(seq) + 1}")

    rows = [
        scan(ROOT / "data" / "GCF_003254395.2_Amel_HAv3.1_cds_from_genomic.fna.gz", seq),
        scan(ROOT / "data" / "GCF_003254395.2_Amel_HAv3.1_rna_from_genomic.fna.gz", seq),
    ]
    out = ROOT / "results" / "vadescana-control.tsv"
    print("\t".join(["source", "exact_hits", "one_mismatch_hits", "unique_21mers", "one_mismatch_positions"]))
    for r in rows:
        print("\t".join(str(r[k]) for k in ["source", "exact_hits", "one_mismatch_hits", "unique_21mers", "one_mismatch_positions"]))
    if args.write:
        with open(out, "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=["source", "exact_hits", "one_mismatch_hits", "unique_21mers", "one_mismatch_positions"], delimiter="\t")
            w.writeheader()
            w.writerows(rows)
        print(f"wrote {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
