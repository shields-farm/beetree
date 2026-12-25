"""InterProScan5 REST adapter.

The provider is EBI's iprscan5 service. It is asynchronous: submit a FASTA,
poll status, then fetch TSV. Raw responses are kept so a reviewer can see
exactly what the service returned.
"""
from __future__ import annotations

import csv
import time
import urllib.parse
import urllib.request
from pathlib import Path

from .core import add_provenance, ensure_dir, expand, read_fasta, run, sha256_file, write_fasta

BASE = "https://www.ebi.ac.uk/Tools/services/rest/iprscan5"


def _get(url: str, timeout: int = 30) -> str:
    with urllib.request.urlopen(url, timeout=timeout) as r:
        return r.read().decode("utf-8", "replace")


def _submit(fasta: Path, email: str, title: str) -> str:
    p = run(
        [
            "curl", "-fsS", "--max-time", "90", "-X", "POST", f"{BASE}/run",
            "--data-urlencode", f"email={email}",
            "--data-urlencode", f"title={title}",
            "--data-urlencode", f"sequence@{fasta}",
        ]
    )
    job = p.stdout.strip()
    if not job:
        raise RuntimeError("InterProScan returned an empty job id")
    return job


def _wait(job: str, timeout: int = 1800, interval: int = 10) -> str:
    deadline = time.time() + timeout
    last = ""
    while time.time() < deadline:
        status = _get(f"{BASE}/status/{job}").strip()
        if status != last:
            print(f"[domains] {job}: {status}")
            last = status
        if status == "FINISHED":
            return status
        if status in {"FAILED", "ERROR", "NOT_FOUND"}:
            raise RuntimeError(f"InterProScan job {job} ended with {status}")
        time.sleep(interval)
    raise TimeoutError(f"InterProScan job {job} did not finish within {timeout}s")


def _normalize(text: str, out_path: Path) -> None:
    rows = list(csv.reader(text.splitlines(), delimiter="\t"))
    with open(out_path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, delimiter="\t")
        w.writerow(["query", "analysis", "signature", "description", "start", "stop", "evalue", "interpro", "interpro_description"])
        for r in rows:
            if len(r) < 10:
                continue
            # TSV columns: query, md5, length, analysis, signature, description,
            # start, stop, score, status, date, interpro, interpro_desc, GO, pathways
            w.writerow([
                r[0], r[3], r[4], r[5], r[6], r[7], r[8],
                r[11] if len(r) > 11 else "",
                r[12] if len(r) > 12 else "",
            ])


def run_domains(cfg: dict, force: bool = False) -> Path:
    outdir = ensure_dir(cfg["outdir"])
    raw = ensure_dir(outdir / "raw")
    results = ensure_dir(outdir / "results")
    query_fasta = expand(cfg["queries"])
    domain_cfg = cfg.get("domain", {})
    email = domain_cfg.get("email")
    if not email:
        raise ValueError("domain.email is required for the InterProScan service")

    tsv_path = results / "domains.tsv"
    normalized = results / "domains-normalized.tsv"
    job_path = raw / "interpro-job-id.txt"
    query_hash = sha256_file(query_fasta)
    if tsv_path.exists() and not force and job_path.exists():
        print(f"[domains] reusing {tsv_path}")
        if not normalized.exists():
            _normalize(tsv_path.read_text(), normalized)
        job = job_path.read_text().strip()
        add_provenance(
            outdir,
            "domains",
            {
                "status": "reused",
                "job": job,
                "tsv": str(tsv_path),
                "query_sha256": query_hash,
                "raw_tsv": str(raw / "interpro-result.tsv"),
                "raw_sha256": sha256_file(raw / "interpro-result.tsv") if (raw / "interpro-result.tsv").exists() else "",
            },
        )
        return tsv_path

    records = read_fasta(query_fasta)
    clean_fasta = raw / "queries.faa"
    write_fasta(clean_fasta, records)
    job = _submit(clean_fasta, email, f"target-gate-{query_hash[:12]}")
    job_path.write_text(job + "\n")
    print(f"[domains] submitted {job}")
    _wait(job)
    text = _get(f"{BASE}/result/{job}/tsv", timeout=90)
    (raw / "interpro-result.tsv").write_text(text)
    tsv_path.write_text(text)

    # Normalize the interesting columns into a compact table.
    _normalize(text, normalized)
    add_provenance(
        outdir,
        "domains",
        {
            "status": "finished",
            "service": "InterProScan5",
            "job": job,
            "query_fasta": str(query_fasta),
            "query_sha256": query_hash,
            "raw_tsv": str(raw / "interpro-result.tsv"),
            "raw_sha256": sha256_file(raw / "interpro-result.tsv"),
            "tsv": str(tsv_path),
        },
    )
    return tsv_path
