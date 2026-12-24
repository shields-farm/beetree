#!/usr/bin/env python3
"""Positive-control check: vadescana vs the honey-bee off-target screen.

This does not assess efficacy. It checks whether the known commercial RNAi
active ingredient passes the same 21-mer bee off-target screen applied to the
candidate genes, and whether the screen can detect a true bee match.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import os
import sys
from pathlib import Path

ROOT = Path(os.environ.get("VARROA_TARGET_GATE_ROOT", Path(__file__).resolve().parents[1])).resolve()
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "scripts"))

from target_gate.core import read_fasta  # noqa: E402
from target_gate.offtarget import kmers, one_mismatch_variants, revcomp  # noqa: E402
from find_trigger_windows import build_seed, count_seed_cleavage_hits  # noqa: E402

VADESCANA = ROOT / "controls" / "vadescana" / "vadescana.fa"
FIELDS = [
    "source",
    "bee_kmers",
    "bee_spike_exact",
    "bee_spike_one_mm",
    "bee_spike_minus_exact",
    "bee_spike_minus_one_mm",
    "exact_hits",
    "one_mismatch_hits",
    "unique_21mers",
    "one_mismatch_positions",
    "seed_16mer_hits_full",
    "seed_16mer_hits_250_min",
    "seed_16mer_hits_250_max",
    "seed_16mer_zero_250_windows",
]


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def build_bee(source: Path) -> tuple[set[str], str]:
    bee: set[str] = set()
    spike = ""
    for _, seq in read_fasta(source):
        seq = seq.upper()
        if not spike:
            for i in range(0, len(seq) - 40 + 1):
                q = seq[i : i + 40]
                if "N" not in q:
                    spike = q
                    break
        for _, k in kmers(seq, 21):
            if "N" not in k:
                bee.add(k)
    if not spike:
        raise RuntimeError(f"could not find a clean 40-nt spike in {source}")
    return bee, spike


def count_hits(seq: str, bee: set[str]) -> dict:
    exact = one = 0
    one_positions = []
    seen = set()
    for strand, s in (("+", seq), ("-", revcomp(seq))):
        for pos, k in kmers(s, 21):
            if "N" in k or k in seen:
                continue
            seen.add(k)
            if k in bee:
                exact += 1
                continue
            if any(v in bee for v in one_mismatch_variants(k)):
                one += 1
                one_positions.append(f"{strand}{pos}")
    return {"exact": exact, "one": one, "unique": len(seen), "positions": one_positions}


def scan(source: Path, seq: str) -> dict:
    bee, spike = build_bee(source)
    bee_seed = build_seed(source, k=16)
    exact_spike = count_hits(spike, bee)
    mid = 20
    alphabet = "ACGT"
    alt = alphabet[(alphabet.index(spike[mid]) + 1) % 4]
    mutated = spike[:mid] + alt + spike[mid + 1 :]
    mm_spike = count_hits(mutated, bee)
    minus_spike = count_hits(revcomp(spike), bee)
    minus_mm_spike = count_hits(revcomp(mutated), bee)
    hit = count_hits(seq, bee)
    seed_full = count_seed_cleavage_hits(seq, bee_seed) + count_seed_cleavage_hits(revcomp(seq), bee_seed)
    sub250 = [count_seed_cleavage_hits(seq[i:i + 250], bee_seed) + count_seed_cleavage_hits(revcomp(seq[i:i + 250]), bee_seed) for i in range(0, len(seq) - 250 + 1)]
    return {
        "source": source.name,
        "bee_kmers": len(bee),
        "bee_spike_exact": exact_spike["exact"],
        "bee_spike_one_mm": mm_spike["one"],
        "bee_spike_minus_exact": minus_spike["exact"],
        "bee_spike_minus_one_mm": minus_mm_spike["one"],
        "exact_hits": hit["exact"],
        "one_mismatch_hits": hit["one"],
        "unique_21mers": hit["unique"],
        "one_mismatch_positions": ",".join(hit["positions"]) or "-",
        "seed_16mer_hits_full": seed_full,
        "seed_16mer_hits_250_min": min(sub250) if sub250 else "",
        "seed_16mer_hits_250_max": max(sub250) if sub250 else "",
        "seed_16mer_zero_250_windows": sum(1 for x in sub250 if x == 0),
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--write", action="store_true", help="write results/vadescana-control.tsv and provenance")
    args = ap.parse_args()

    records = read_fasta(VADESCANA)
    if len(records) != 1:
        raise SystemExit("expected exactly one vadescana record")
    seq = records[0][1].upper().replace("U", "T")
    if len(seq) != 372:
        raise SystemExit(f"vadescana sequence length {len(seq)} != 372")

    cal_path = VADESCANA.parent / "XM_022799184.1.fna"
    cal = read_fasta(cal_path)[0][1].upper().replace("U", "T")
    if seq not in cal:
        raise SystemExit("vadescana sequence is not an exact substring of XM_022799184.1")
    print(f"vadescana maps exactly to XM_022799184.1 at 1-based position {cal.find(seq) + 1}")

    sources = [
        ROOT / "data" / "GCF_003254395.2_Amel_HAv3.1_cds_from_genomic.fna.gz",
        ROOT / "data" / "GCF_003254395.2_Amel_HAv3.1_rna_from_genomic.fna.gz",
    ]
    rows = [scan(source, seq) for source in sources]
    spike_fields = ["bee_spike_exact", "bee_spike_one_mm", "bee_spike_minus_exact", "bee_spike_minus_one_mm"]
    failed = [r["source"] for r in rows if min(int(r[k]) for k in spike_fields) < 20]
    if failed:
        raise SystemExit(f"sensitivity spike failed for: {failed}")

    print("\t".join(FIELDS))
    for r in rows:
        print("\t".join(str(r[k]) for k in FIELDS))

    if args.write:
        out = ROOT / "results" / "vadescana-control.tsv"
        with open(out, "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=FIELDS, delimiter="\t")
            w.writeheader()
            w.writerows(rows)
        provenance = {
            "vadescana_sha256": sha256(VADESCANA),
            "vadescana_length": len(seq),
            "xm_022799184_1_sha256": sha256(cal_path),
            "sources": {
                source.name: {
                    "sha256": sha256(source),
                    "bee_kmers": row["bee_kmers"],
                    "bee_spike_exact": row["bee_spike_exact"],
                    "bee_spike_one_mm": row["bee_spike_one_mm"],
                    "bee_spike_minus_exact": row["bee_spike_minus_exact"],
                    "bee_spike_minus_one_mm": row["bee_spike_minus_one_mm"],
                    "exact_hits": row["exact_hits"],
                    "one_mismatch_hits": row["one_mismatch_hits"],
                    "seed_16mer_hits_full": row["seed_16mer_hits_full"],
                    "seed_16mer_hits_250_min": row["seed_16mer_hits_250_min"],
                    "seed_16mer_hits_250_max": row["seed_16mer_hits_250_max"],
                    "seed_16mer_zero_250_windows": row["seed_16mer_zero_250_windows"],
                }
                for source, row in zip(sources, rows)
            },
        }
        prov_path = ROOT / "results" / "vadescana-control.provenance.json"
        prov_path.write_text(json.dumps(provenance, indent=2, sort_keys=True) + "\n", encoding="utf-8")
        print(f"wrote {out} and {prov_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
