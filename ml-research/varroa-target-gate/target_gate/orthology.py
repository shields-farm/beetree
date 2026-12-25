"""Reciprocal-best-hit orthology check across a small comparator set."""
from __future__ import annotations

import csv
import re
from pathlib import Path

from .core import add_provenance, ensure_dir, expand, read_fasta, run, sha256_file, write_fasta


def _best_hits(m8: Path) -> dict[str, list[str]]:
    best: dict[str, list[str]] = {}
    for line in m8.read_text().splitlines():
        p = line.split("\t")
        if len(p) < 14:
            continue
        q = p[0]
        key = (float(p[10]), -float(p[9]), int(p[3]))
        if q not in best or key > best[q][0]:
            best[q] = (key, p)
    return {q: v[1] for q, v in best.items()}


def _lookup(fasta: Path) -> dict[str, str]:
    out: dict[str, str] = {}
    for h, s in read_fasta(fasta):
        keys = {h, h.split()[0]}
        if h.startswith("lcl|"):
            keys.add(h[4:])
            keys.add(h[4:].split()[0])
        m = re.search(r"\[protein_id=([^\]]+)\]", h)
        if m:
            keys.add(m.group(1))
        for k in keys:
            out.setdefault(k, s)
    return out


def run_orthologs(cfg: dict, force: bool = False) -> Path:
    outdir = ensure_dir(cfg["outdir"])
    raw = ensure_dir(outdir / "raw")
    work = ensure_dir(outdir / "work")
    results = ensure_dir(outdir / "results")
    query_fasta = expand(cfg["queries"])
    target_proteome = expand(cfg["target"]["proteome"])
    out_tsv = results / "orthologs.tsv"
    if out_tsv.exists() and not force:
        print(f"[orthologs] reusing {out_tsv}")
        add_provenance(outdir, "orthologs", {"status": "reused", "tsv": str(out_tsv)})
        return out_tsv

    query_ids = {h.split()[0] for h, _ in read_fasta(query_fasta)}
    rows = []
    prov = []
    all_tops: list[tuple[str, str]] = []  # (query, target_accession)
    for comp in cfg["comparators"]:
        name = comp["name"]
        proteome = expand(comp["proteome"])
        m8 = raw / f"orthologs-{name.replace(' ', '_')}.m8"
        cmd = [
            "mmseqs", "easy-search", str(query_fasta), str(proteome), str(m8), str(work / f"tmp_{name.replace(' ', '_')}"),
            "--threads", "10", "-s", "7.5", "-e", "1e-3", "--max-seqs", "10",
            "--format-output", "query,target,pident,alnlen,mismatch,qstart,qend,tstart,tend,evalue,bits,qlen,tlen,qcov,tcov",
        ]
        print("[orthologs] " + " ".join(cmd))
        run(cmd, cwd=outdir)
        best = _best_hits(m8)
        for q, p in best.items():
            all_tops.append((q, p[1]))
        # Write comparator top-hit sequences for the reciprocal direction.
        comp_prot = _lookup(proteome)
        top_records = [(q + "|" + p[1], comp_prot[p[1]]) for q, p in best.items() if p[1] in comp_prot]
        write_fasta(work / f"top_hits_{name.replace(' ', '_')}.faa", top_records)
        prov.append({"comparator": name, "proteome": str(proteome), "proteome_sha256": sha256_file(proteome), "m8": str(m8), "command": cmd})

    # Reciprocal search: all top hits from all comparators against Varroa.
    top_faa = work / "all_comparator_top_hits.faa"
    combined: list[tuple[str, str]] = []
    for comp in cfg["comparators"]:
        name = comp["name"]
        path = work / f"top_hits_{name.replace(' ', '_')}.faa"
        for h, s in read_fasta(path):
            combined.append((h, s))
    write_fasta(top_faa, combined)
    back_m8 = raw / "orthologs-top-hits-vs-varroa.m8"
    back_cmd = [
        "mmseqs", "easy-search", str(top_faa), str(target_proteome), str(back_m8), str(work / "tmp_back"),
        "--threads", "10", "-s", "7.5", "-e", "1e-3", "--max-seqs", "10",
        "--format-output", "query,target,pident,alnlen,mismatch,qstart,qend,tstart,tend,evalue,bits,qlen,tlen,qcov,tcov",
    ]
    print("[orthologs] " + " ".join(back_cmd))
    run(back_cmd, cwd=outdir)
    back_best = _best_hits(back_m8)

    for comp in cfg["comparators"]:
        name = comp["name"]
        m8 = raw / f"orthologs-{name.replace(' ', '_')}.m8"
        best = _best_hits(m8)
        for q, p in sorted(best.items()):
            compound = q + "|" + p[1]
            back = back_best.get(compound)
            rbh_target = back[1] if back else ""
            rbh = rbh_target in query_ids
            strict = rbh_target == q
            rows.append(
                {
                    "query": q,
                    "comparator": name,
                    "top_hit": p[1],
                    "pident": p[2],
                    "alnlen": p[3],
                    "evalue": p[9],
                    "bits": p[10],
                    "reciprocal_best": "yes" if rbh else "no",
                    "strict_reciprocal": "yes" if strict else "no",
                    "reciprocal_target": rbh_target,
                }
            )

    with open(out_tsv, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()), delimiter="\t")
        w.writeheader()
        w.writerows(rows)
    add_provenance(
        outdir,
        "orthologs",
        {
            "status": "finished",
            "query_fasta": str(query_fasta),
            "query_sha256": sha256_file(query_fasta),
            "comparators": prov,
            "reciprocal_m8": str(back_m8),
            "reciprocal_m8_sha256": sha256_file(back_m8),
        },
    )
    return out_tsv
