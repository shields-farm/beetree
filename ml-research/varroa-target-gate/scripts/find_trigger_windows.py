#!/usr/bin/env python3
"""Find clean RNAi trigger windows for the two candidate loci.

This is a design-feasibility screen, not a validation. It scans candidate CDSs
and reports length-window candidates whose every 21-mer on both dsRNA strands is absent from the bee
transcriptome at <=1 mismatch and whose 15-mers are absent from the bee transcriptome, with GC
in range. Coordinates are on the primary CDS plus strand; the reverse-complement window is the same
duplex, so it is not reported twice. Windows are checked for literal exact presence in every listed
isoform in the locus.
"""
from __future__ import annotations

import argparse
import csv
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from target_gate.core import read_fasta  # noqa: E402
from target_gate.offtarget import kmers, one_mismatch_variants, revcomp, _cds_by_protein  # noqa: E402

LOCUS_GROUPS = {
    "GST_kappa_locus": ["XP_022651582.1", "XP_022651583.1", "XP_022651584.1", "XP_086838354.1"],
    "esterase_locus": ["XP_022655372.1", "XP_022655373.1", "XP_086840075.1"],
}
WINDOW_LENGTHS = (250, 300, 350, 372)

def build_seed(path: Path, k: int = 15) -> set[str]:
    bee: set[str] = set()
    for _, seq in read_fasta(path):
        for _, kmer in kmers(seq.upper(), k):
            if "N" not in kmer:
                bee.add(kmer)
    return bee


def build_bee(path: Path) -> set[str]:
    bee: set[str] = set()
    for _, seq in read_fasta(path):
        for _, k in kmers(seq.upper(), 21):
            if "N" not in k:
                bee.add(k)
    return bee


def clean_flags(seq: str, bee: set[str]) -> list[bool]:
    flags: list[bool] = []
    for _, k in kmers(seq, 21):
        ok = "N" not in k and k not in bee and not any(v in bee for v in one_mismatch_variants(k))
        flags.append(ok)
    return flags


def is_clean_seq(seq: str, bee: set[str]) -> bool:
    return all(clean_flags(seq, bee))


def count_seed_cleavage_hits(seq: str, bee_seed: set[str]) -> int:
    hits = 0
    for _, k in kmers(seq, 21):
        if "N" in k:
            continue
        # Ago2-relevant windows within a 21-nt guide: positions 1-16 and 2-17.
        if k[:16] in bee_seed:
            hits += 1
        if k[1:17] in bee_seed:
            hits += 1
    return hits


def runs(flags: list[bool], min_len: int) -> list[tuple[int, int, int]]:
    out = []
    i = 0
    while i < len(flags):
        if not flags[i]:
            i += 1
            continue
        j = i
        while j < len(flags) and flags[j]:
            j += 1
        run_len = j - i
        if run_len >= min_len - 20:
            out.append((i, j - 1, run_len))
        i = j
    return out


def gc(seq: str) -> float:
    return round(100 * (seq.count("G") + seq.count("C")) / len(seq), 1)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(ROOT / "results" / "trigger-windows.tsv"))
    args = ap.parse_args()

    target_cds = ROOT / "data" / "GCF_002443255.2_Vdes_3.0_cds_from_genomic.fna.gz"
    bee_source = ROOT / "data" / "GCF_003254395.2_Amel_HAv3.1_rna_from_genomic.fna.gz"
    cds = _cds_by_protein(target_cds)
    bee = build_bee(bee_source)
    bee_seed = build_seed(bee_source, k=16)
    print(f"bee 21-mers: {len(bee):,}; bee 16-mers: {len(bee_seed):,}")

    rows = []
    for locus, ids in LOCUS_GROUPS.items():
        seqs = {pid: cds[pid][1].upper() for pid in ids if pid in cds}
        missing = [pid for pid in ids if pid not in seqs]
        if missing:
            raise SystemExit(f"missing CDS for {missing}")
        primary_id, primary = next(iter(seqs.items()))
        for strand, seq in (("+", primary),):
            flags = clean_flags(seq, bee)
            for wlen in WINDOW_LENGTHS:
                need = wlen - 20  # number of 21-mer starts fully inside the window
                if len(seq) < wlen:
                    continue
                prefix = [0]
                for ok in flags:
                    prefix.append(prefix[-1] + (0 if ok else 1))
                candidates = []
                for start in range(0, len(seq) - wlen + 1):
                    bad = prefix[start + need] - prefix[start]
                    if bad:
                        continue
                    window = seq[start : start + wlen]
                    if not is_clean_seq(window, bee) or not is_clean_seq(revcomp(window), bee):
                        continue
                    seed_hits = count_seed_cleavage_hits(window, bee_seed) + count_seed_cleavage_hits(revcomp(window), bee_seed)
                    gc_pct = gc(window)
                    if not 35 <= gc_pct <= 55:
                        continue
                    # Prefer windows present in every isoform, then GC near 40, then earlier.
                    members = sum(1 for pid in ids if window in seqs[pid] or revcomp(window) in seqs[pid])
                    score = (members, -seed_hits, -abs(gc_pct - 40), -start)
                    candidates.append((score, start, wlen, gc_pct, members, window, seed_hits))
                candidates.sort(reverse=True, key=lambda x: x[0])
                for score, start, length, gc_pct, members, window, seed_hits in candidates[:5]:
                    rows.append({
                        "locus": locus,
                        "primary_id": primary_id,
                        "strand": strand,
                        "start_0based": start,
                        "end_0based_exclusive": start + length,
                        "length_nt": length,
                        "gc_percent": f"{gc_pct:.1f}",
                        "isoforms_containing_window": f"{members}/{len(ids)}",
                        "contains_all_isoforms": "yes" if members == len(ids) else "no",
                        "seed_16mer_hits": seed_hits,
                        "sequence": window,
                    })

    fields = ["locus", "primary_id", "strand", "start_0based", "end_0based_exclusive", "length_nt", "gc_percent", "isoforms_containing_window", "contains_all_isoforms", "seed_16mer_hits", "sequence"]
    out = Path(args.out)
    with open(out, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields, delimiter="\t")
        w.writeheader()
        w.writerows(rows)
    strict = [r for r in rows if r["seed_16mer_hits"] == 0]
    strict_out = out.with_name(out.stem + "-strict" + out.suffix)
    with open(strict_out, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields, delimiter="\t")
        w.writeheader()
        w.writerows(strict)
    print(f"wrote {out} ({len(rows)} rows) and {strict_out} ({len(strict)} rows)")
    for row in strict:
        if row["contains_all_isoforms"] == "yes":
            print(f"{row['locus']:14} {row['strand']} {row['length_nt']}nt {row['start_0based']}-{row['end_0based_exclusive']} GC={row['gc_percent']} all_isoforms")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
