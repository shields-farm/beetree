#!/usr/bin/env python3
"""Compute per-replicate CPM and stage summaries for the Stage 1/1.5 candidates.

The Stage 1 report used stage means. This script preserves the replicate-level
values so Stage 1.5 can see whether expression is driven by one outlier pool.
"""
from __future__ import annotations

import csv
import gzip
import math
import re
import statistics
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
COUNTS = ROOT / "data" / "GSE100554_Varroa_counts.csv.gz"
MATRIX = ROOT / "data" / "GSE100554_series_matrix.txt.gz"
M8 = ROOT / "raw" / "queries-vs-GSE100554.m8"
OUT = ROOT / "results" / "expression-replicates.tsv"
SUMMARY = ROOT / "results" / "expression-replicates-summary.tsv"


def parse_series() -> list[dict[str, str]]:
    title_line = None
    stage_line = None
    with gzip.open(MATRIX, "rt", errors="replace") as f:
        for line in f:
            if line.startswith("!Sample_title\t"):
                title_line = line.rstrip("\n").split("\t")[1:]
            elif line.startswith("!Sample_characteristics_ch1\t") and stage_line is None:
                cells = line.rstrip("\n").split("\t")[1:]
                if any("life cycle stage:" in c for c in cells):
                    stage_line = cells
            elif line.startswith("!series_matrix_table_begin") and title_line and stage_line:
                break
    if not title_line or not stage_line:
        raise SystemExit("could not parse sample titles/stages from series matrix")
    samples = []
    for title, characteristic in zip(title_line, stage_line):
        stage = characteristic.split("life cycle stage:", 1)[1].strip().strip('"')
        samples.append({"sample": title.strip('"'), "stage": stage})
    return samples


def top_targets() -> dict[str, str]:
    best: dict[str, tuple[tuple[float, float, float], str]] = {}
    with M8.open() as f:
        for line in f:
            p = line.rstrip("\n").split("\t")
            if len(p) < 15:
                continue
            query, target = p[0], p[1]
            pident = float(p[2])
            bitscore = float(p[10])
            neg_evalue = -float(p[9])
            # Prefer 100% identity, then bitscore, then lower e-value. This selects the exact 100%-identity contigs used by the Stage 1 report.
            key = (pident, bitscore, neg_evalue)
            if query not in best or key > best[query][0]:
                best[query] = (key, target)
    return {q: t for q, (_, t) in best.items()}


def main() -> int:
    samples = parse_series()
    sample_names = [s["sample"] for s in samples]
    sample_index = {name: i for i, name in enumerate(sample_names)}

    with gzip.open(COUNTS, "rt") as f:
        reader = csv.reader(f, delimiter="\t")
        header = next(reader)[1:]
        counts_rows = {row[0]: [int(x) for x in row[1:]] for row in reader}
    col_order = [sample_index[s] for s in header]
    totals = [sum(counts_rows[contig][i] for contig in counts_rows) for i in range(len(header))]
    totals_by_sample = {header[i]: totals[i] for i in range(len(header))}
    if any(t <= 0 for t in totals):
        raise SystemExit("zero-count sample library")

    mapping = top_targets()
    rows = []
    for query, target in sorted(mapping.items()):
        if target not in counts_rows:
            continue
        counts = counts_rows[target]
        for sample in samples:
            col = sample_index[sample["sample"]]
            raw_col = header.index(sample["sample"])
            cpm = counts[raw_col] / totals_by_sample[sample["sample"]] * 1_000_000
            rows.append({
                "query": query,
                "target": target,
                "sample": sample["sample"],
                "stage": sample["stage"],
                "count": counts[raw_col],
                "library_size": totals_by_sample[sample["sample"]],
                "cpm": f"{cpm:.6g}",
            })

    fields = ["query", "target", "sample", "stage", "count", "library_size", "cpm"]
    with OUT.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields, delimiter="\t")
        w.writeheader()
        w.writerows(rows)

    summary_rows = []
    for query in sorted({r["query"] for r in rows}):
        qrows = [r for r in rows if r["query"] == query]
        for stage in sorted({r["stage"] for r in qrows}):
            vals = [float(r["cpm"]) for r in qrows if r["stage"] == stage]
            mean = statistics.fmean(vals)
            sd = statistics.stdev(vals) if len(vals) > 1 else 0.0
            summary_rows.append({
                "query": query,
                "target": next(r["target"] for r in qrows),
                "stage": stage,
                "n": len(vals),
                "mean_cpm": f"{mean:.6g}",
                "sd_cpm": f"{sd:.6g}",
                "min_cpm": f"{min(vals):.6g}",
                "max_cpm": f"{max(vals):.6g}",
                "cv": f"{(sd / mean if mean else 0.0):.3f}",
                "replicates_above_10_cpm": sum(v >= 10 for v in vals),
            })

    fields2 = ["query", "target", "stage", "n", "mean_cpm", "sd_cpm", "min_cpm", "max_cpm", "cv", "replicates_above_10_cpm"]
    with SUMMARY.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields2, delimiter="\t")
        w.writeheader()
        w.writerows(summary_rows)

    print(f"wrote {OUT} ({len(rows)} rows)")
    print(f"wrote {SUMMARY} ({len(summary_rows)} rows)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
