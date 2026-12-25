"""Structure adapter: RefSeq -> UniProt -> AlphaFold DB model metadata."""
from __future__ import annotations

import csv
import json
import time
from pathlib import Path

from .core import add_provenance, download, ensure_dir, expand, read_fasta, run, sha256_file


def _post_form(url: str, data: dict) -> str:
    cmd = ["curl", "-fsS", "--max-time", "120", "--retry", "3", "-X", "POST", url]
    for k, v in data.items():
        cmd += ["--data-urlencode", f"{k}={v}"]
    return run(cmd).stdout


def _get_json(url: str):
    p = run(["curl", "-fsS", "--max-time", "120", "--retry", "3", url])
    return json.loads(p.stdout)


def _map_refseq(ids: list[str]) -> dict[str, str]:
    if not ids:
        return {}
    job = json.loads(_post_form("https://rest.uniprot.org/idmapping/run", {"from": "RefSeq_Protein", "to": "UniProtKB", "ids": ",".join(ids)}))["jobId"]
    for _ in range(120):
        status = _get_json(f"https://rest.uniprot.org/idmapping/status/{job}")
        if status.get("jobStatus") == "FINISHED":
            break
        time.sleep(3)
    else:
        raise TimeoutError(f"UniProt mapping job {job} did not finish")
    text = run(["curl", "-fsS", "--max-time", "120", "--retry", "3", f"https://rest.uniprot.org/idmapping/stream/{job}?format=tsv"]).stdout
    lines = text.splitlines()
    out = {}
    for line in lines[1:]:
        p = line.split("\t")
        if len(p) >= 2:
            out[p[0]] = p[1]
    return out


def run_structure(cfg: dict, force: bool = False) -> Path:
    outdir = ensure_dir(cfg["outdir"])
    raw = ensure_dir(outdir / "raw" / "structures")
    results = ensure_dir(outdir / "results")
    query_fasta = expand(cfg["queries"])
    out_tsv = results / "structure.tsv"
    if out_tsv.exists() and not force:
        print(f"[structure] reusing {out_tsv}")
        add_provenance(outdir, "structure", {"status": "reused", "tsv": str(out_tsv)})
        return out_tsv

    seqs = {h.split()[0]: s for h, s in read_fasta(query_fasta)}
    mapping = _map_refseq(list(seqs))
    rows = []
    for q, seq in sorted(seqs.items()):
        up = mapping.get(q, "")
        if not up:
            rows.append({"query": q, "uniprot": "", "model": "", "plddt": "", "very_high": "", "sequence_identity": "", "pdb": "", "status": "no_uniprot_mapping"})
            continue
        data = _get_json(f"https://alphafold.ebi.ac.uk/api/prediction/{up}")
        if not data:
            rows.append({"query": q, "uniprot": up, "model": "", "plddt": "", "very_high": "", "sequence_identity": "", "pdb": "", "status": "no_afdb_model"})
            continue
        m = data[0]
        model_seq = m.get("sequence", "")
        identity = ""
        if model_seq:
            n = min(len(seq), len(model_seq))
            identity = f"{sum(a == b for a, b in zip(seq[:n], model_seq[:n])) / n * 100:.1f}" if n else ""
        pdb_url = m.get("pdbUrl", "")
        pdb_path = raw / f"{up}.pdb"
        if pdb_url:
            download(pdb_url, pdb_path)
        rows.append(
            {
                "query": q,
                "uniprot": up,
                "model": m.get("modelEntityId", ""),
                "plddt": f"{float(m.get('globalMetricValue', 0)):.2f}",
                "very_high": f"{float(m.get('fractionPlddtVeryHigh', 0)) * 100:.1f}",
                "sequence_identity": identity,
                "pdb": str(pdb_path) if pdb_url else "",
                "status": "ok",
            }
        )
    with open(out_tsv, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()), delimiter="\t")
        w.writeheader()
        w.writerows(rows)
    add_provenance(
        outdir,
        "structure",
        {
            "status": "finished",
            "query_fasta": str(query_fasta),
            "query_sha256": sha256_file(query_fasta),
            "mapping": mapping,
            "provider": "UniProt ID mapping + AlphaFold DB",
            "tsv": str(out_tsv),
        },
    )
    return out_tsv
