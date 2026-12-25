"""dsRNA off-target screen: candidate CDS kmers against honey-bee CDS.

This is a seed-level screen, not a full RNAi safety assessment. A perfect
21-mer match in bee coding sequence is a red flag; no match is not proof of
safety.
"""
from __future__ import annotations

import csv
import re
from collections import Counter, defaultdict
from pathlib import Path

from .core import add_provenance, ensure_dir, expand, read_fasta, sha256_file

COMP = str.maketrans("ACGTacgt", "TGCAtgca")


def revcomp(s: str) -> str:
    return s.translate(COMP)[::-1]


def kmers(seq: str, k: int):
    for i in range(0, len(seq) - k + 1):
        yield i, seq[i : i + k]


def one_mismatch_variants(kmer: str):
    alphabet = "ACGT"
    for i, ch in enumerate(kmer):
        for b in alphabet:
            if b != ch:
                yield kmer[:i] + b + kmer[i + 1 :]


def _cds_by_protein(path: Path) -> dict[str, tuple[str, str]]:
    out: dict[str, tuple[str, str]] = {}
    for header, seq in read_fasta(path):
        m = re.search(r"\[protein_id=([^\]]+)\]", header)
        if not m:
            continue
        pid = m.group(1)
        if pid not in out:
            out[pid] = (header, seq.upper())
    return out


def run_offtarget(cfg: dict, force: bool = False) -> Path:
    outdir = ensure_dir(cfg["outdir"])
    raw = ensure_dir(outdir / "raw")
    results = ensure_dir(outdir / "results")
    offt = cfg["offtarget"]
    target_cds = expand(cfg["target"]["cds"])
    bee_cds = expand(offt["bee_cds"])
    bee_rna = expand(offt["bee_rna"]) if offt.get("bee_rna") else None
    bee_source = bee_rna or bee_cds
    suffix = "-rna" if bee_rna else ""
    out_tsv = results / f"dsrna-offtarget{suffix}.tsv"
    if out_tsv.exists() and not force:
        print(f"[offtarget] reusing {out_tsv}")
        add_provenance(outdir, "offtarget", {"status": "reused", "tsv": str(out_tsv)})
        return out_tsv

    candidate_cds = _cds_by_protein(target_cds)
    query_ids = [h.split()[0] for h, _ in read_fasta(cfg["queries"])]
    missing = [q for q in query_ids if q not in candidate_cds]
    if missing:
        raise RuntimeError(f"candidate proteins missing from CDS file: {missing}")

    # Bee plus-strand kmer set. Candidate antisense kmers are checked against it
    # as well, because an siRNA antisense strand can target bee mRNA.
    bee_kmers: dict[int, set[str]] = {}
    for k in [int(x) for x in offt.get("lengths", [21])]:
        s = set()
        for _, seq in read_fasta(bee_source):
            seq = seq.upper()
            for _, km in kmers(seq, k):
                if "N" not in km:
                    s.add(km)
        bee_kmers[k] = s
        print(f"[offtarget] bee {k}-mer set: {len(s):,}")

    rows = []
    window_rows = []
    for pid in query_ids:
        header, seq = candidate_cds[pid]
        for k in [int(x) for x in offt.get("lengths", [21])]:
            bset = bee_kmers[k]
            seen = set()
            exact = 0
            one_mm = 0
            good_windows = []
            for strand, s in (("+", seq), ("-", revcomp(seq))):
                for pos, km in kmers(s, k):
                    if "N" in km or km in seen:
                        continue
                    seen.add(km)
                    if km in bset:
                        exact += 1
                        continue
                    n1 = sum(1 for v in one_mismatch_variants(km) if v in bset)
                    if n1:
                        one_mm += 1
                    else:
                        gc = (km.count("G") + km.count("C")) / len(km) * 100
                        if 35 <= gc <= 55:
                            good_windows.append((strand, pos, km, gc))
            good_windows.sort(key=lambda x: (abs(x[3] - 40), x[1]))
            best = good_windows[:10]
            rows.append(
                {
                    "protein_id": pid,
                    "k": k,
                    "total_unique_kmers": len(seen),
                    "exact_bee_hits": exact,
                    "one_mismatch_bee_hits": one_mm,
                    "clean_windows": len(good_windows),
                    "best_window_strand": best[0][0] if best else "",
                    "best_window_pos": best[0][1] if best else "",
                    "best_window_gc": f"{best[0][3]:.1f}" if best else "",
                    "best_window": best[0][2] if best else "",
                }
            )
            for strand, pos, km, gc in best:
                window_rows.append(
                    {
                        "protein_id": pid,
                        "k": k,
                        "strand": strand,
                        "position": pos,
                        "gc_percent": f"{gc:.1f}",
                        "sequence": km,
                    }
                )

    with open(out_tsv, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()), delimiter="\t")
        w.writeheader()
        w.writerows(rows)
    with open(results / f"dsrna-candidate-windows{suffix}.tsv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(window_rows[0].keys()), delimiter="\t")
        w.writeheader()
        w.writerows(window_rows)
    add_provenance(
        outdir,
        "offtarget",
        {
            "status": "finished",
            "target_cds": str(target_cds),
            "target_cds_sha256": sha256_file(target_cds),
            "bee_source": str(bee_source),
            "bee_source_sha256": sha256_file(bee_source),
            "bee_source_kind": "rna" if bee_rna else "cds",
            "k": [int(x) for x in offt.get("lengths", [21])],
        },
    )
    return out_tsv
