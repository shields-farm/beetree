"""Stage-1 expression check using a public Varroa life-cycle RNA-seq matrix.

The expression source is a GEO supplementary count table plus its transcript
assembly. Candidate proteins are mapped to transcripts with translated
MMseqs2 search; counts are converted to CPM and summarized by life-cycle stage.
This is detectability, not differential expression.
"""
from __future__ import annotations

import csv
import gzip
import statistics
from collections import defaultdict
from pathlib import Path

from .core import add_provenance, ensure_dir, expand, gunzip_to, read_fasta, run, sha256_file, tool_version


def _parse_series_matrix(path: Path) -> tuple[list[str], dict[str, str]]:
    with gzip.open(path, "rt", encoding="utf-8", errors="replace") as f:
        lines = f.read().splitlines()
    titles: list[str] = []
    stages: list[str] = []
    for line in lines:
        if line.startswith("!Sample_title"):
            titles = [x.strip().strip('"') for x in line.split("\t")[1:]]
        elif line.startswith("!Sample_characteristics_ch1") and "life cycle stage:" in line:
            stages = [x.split("life cycle stage:")[-1].strip().strip('"') for x in line.split("\t")[1:]]
    if not titles or not stages or len(titles) != len(stages):
        raise RuntimeError(f"could not parse sample titles/stages from {path}")
    return titles, dict(zip(titles, stages))


def _read_counts(path: Path) -> tuple[list[str], dict[str, list[int]]]:
    with gzip.open(path, "rt", encoding="utf-8", errors="replace") as f:
        rd = csv.reader(f, delimiter="\t")
        header = next(rd)
        samples = header[1:]
        counts: dict[str, list[int]] = {}
        for row in rd:
            if not row:
                continue
            counts[row[0]] = [int(x) for x in row[1:]]
    if not counts:
        raise RuntimeError(f"no count rows in {path}")
    return samples, counts


def _short_stage(s: str) -> str:
    return s.split("(")[0].strip().lower().replace(" ", "_")


def run_expression(cfg: dict, force: bool = False) -> Path:
    outdir = ensure_dir(cfg["outdir"])
    raw = ensure_dir(outdir / "raw")
    work = ensure_dir(outdir / "work")
    results = ensure_dir(outdir / "results")
    exp = cfg["target"]["expression"]
    counts_gz = expand(exp["counts"])
    contigs_gz = expand(exp["contigs"])
    matrix_gz = expand(exp["series_matrix"])
    out_tsv = results / "expression.tsv"
    query_fasta = expand(cfg["queries"])

    if out_tsv.exists() and not force:
        print(f"[expression] reusing {out_tsv}")
        add_provenance(outdir, "expression", {"status": "reused", "tsv": str(out_tsv)})
        return out_tsv

    contigs = gunzip_to(contigs_gz, work / "GSE100554_contigs.fa")
    m8 = raw / "queries-vs-GSE100554.m8"
    tmp = work / "mmseqs_expression_tmp"
    cmd = [
        "mmseqs", "easy-search", str(query_fasta), str(contigs), str(m8), str(tmp),
        "--search-type", "2", "--translation-mode", "1", "--threads", "10",
        "-s", "7.5", "-e", "1000", "--max-seqs", "20",
        "--format-output", "query,target,pident,alnlen,mismatch,qstart,qend,tstart,tend,evalue,bits,qlen,tlen,qcov,tcov",
    ]
    print("[expression] " + " ".join(cmd))
    run(cmd, cwd=outdir)

    best: dict[str, list[str]] = {}
    for line in m8.read_text().splitlines():
        p = line.split("\t")
        if len(p) < 14:
            continue
        q = p[0]
        # higher bits, then lower E-value, then longer alignment
        key = (float(p[10]), -float(p[9]), int(p[3]))
        if q not in best or key > best[q][0]:
            best[q] = (key, p)
    samples, counts = _read_counts(counts_gz)
    titles, stage_by_title = _parse_series_matrix(matrix_gz)
    # The counts header order is not the series-matrix order; map by sample title.
    totals = [sum(row[i] for row in counts.values()) for i in range(len(samples))]

    rows_out = []
    for q in sorted(best):
        p = best[q][1]
        target = p[1]
        row = counts.get(target)
        if row is None:
            rows_out.append({"query": q, "target": target, "stage": "NO_COUNTS_ROW", "mean_cpm": "", "percentile": ""})
            continue
        cpm = [row[i] / totals[i] * 1e6 for i in range(len(samples))]
        # Percentile per sample, averaged within stage.
        stage_values: dict[str, list[float]] = defaultdict(list)
        stage_pcts: dict[str, list[float]] = defaultdict(list)
        for i, title in enumerate(samples):
            stage = stage_by_title[title]
            stage_values[stage].append(cpm[i])
            all_vals = sorted(counts[g][i] / totals[i] * 1e6 for g in counts)
            pct = sum(1 for x in all_vals if x < cpm[i]) / len(all_vals) * 100.0
            stage_pcts[stage].append(pct)
        for stage in sorted(stage_values):
            rows_out.append(
                {
                    "query": q,
                    "target": target,
                    "stage": stage,
                    "mean_cpm": f"{statistics.mean(stage_values[stage]):.3f}",
                    "percentile": f"{statistics.mean(stage_pcts[stage]):.1f}",
                }
            )

    with open(out_tsv, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["query", "target", "stage", "mean_cpm", "percentile"], delimiter="\t")
        w.writeheader()
        w.writerows(rows_out)

    # Compact per-query summary used by the gate.
    summary = results / "expression-summary.tsv"
    by_q: dict[str, list[dict]] = defaultdict(list)
    for r in rows_out:
        if r["stage"] != "NO_COUNTS_ROW":
            by_q[r["query"]].append(r)
    with open(summary, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, delimiter="\t")
        w.writerow(["query", "target", "max_cpm", "max_cpm_stage", "max_percentile", "n_stages"])
        for q, rs in sorted(by_q.items()):
            top = max(rs, key=lambda r: float(r["mean_cpm"]))
            w.writerow([q, top["target"], top["mean_cpm"], top["stage"], top["percentile"], len(rs)])
    add_provenance(
        outdir,
        "expression",
        {
            "status": "finished",
            "counts": str(counts_gz),
            "counts_sha256": sha256_file(counts_gz),
            "contigs": str(contigs_gz),
            "contigs_sha256": sha256_file(contigs_gz),
            "matrix": str(matrix_gz),
            "matrix_sha256": sha256_file(matrix_gz),
            "m8": str(m8),
            "m8_sha256": sha256_file(m8),
            "mmseqs": tool_version("mmseqs"),
            "command": cmd,
        },
    )
    return out_tsv
