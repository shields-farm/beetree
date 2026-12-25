#!/usr/bin/env python3
"""Fetch and verify the public inputs used by the Varroa target-gate run.

The script is intentionally fail-closed: a hash mismatch is an error, not a
silent warning. Large third-party FASTA/GFF dumps are not committed.
"""
from __future__ import annotations

import argparse
import gzip
import hashlib
import shutil
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
INPUTS = ROOT / "inputs"

USER_AGENT = "varroa-target-gate/1.0 (research reproducibility; mark@beejiujitsu.com)"

DOWNLOADS = [
    {
        "url": "https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/002/443/255/GCF_002443255.2_Vdes_3.0/GCF_002443255.2_Vdes_3.0_protein.faa.gz",
        "dest": DATA / "vdes_protein.faa.gz",
        "sha256_gz": None,  # compressed bytes are not canonical; verify after decompression
        "decompress_to": DATA / "vdes_protein.faa",
        "sha256": "dc96e8c630a7df9530ce5cd7f6058fe95e979aad01659f06c99065b97fdfe1bf",
    },
    {
        "url": "https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/003/254/395/GCF_003254395.2_Amel_HAv3.1/GCF_003254395.2_Amel_HAv3.1_protein.faa.gz",
        "dest": DATA / "amel_protein.faa.gz",
        "sha256_gz": None,
        "decompress_to": DATA / "amel_protein.faa",
        "sha256": "6acabba2284261c7e1da7a4ea841db84b64c58e74d9844f0e38738de792c923f",
    },
    {
        "url": "https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/002/443/255/GCF_002443255.2_Vdes_3.0/GCF_002443255.2_Vdes_3.0_cds_from_genomic.fna.gz",
        "dest": DATA / "GCF_002443255.2_Vdes_3.0_cds_from_genomic.fna.gz",
        "sha256": "e4f35fbfeadd52749b2825ada6b78d91ebaf8f85023809b96f7ece46dcb48902",
    },
    {
        "url": "https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/003/254/395/GCF_003254395.2_Amel_HAv3.1/GCF_003254395.2_Amel_HAv3.1_cds_from_genomic.fna.gz",
        "dest": DATA / "GCF_003254395.2_Amel_HAv3.1_cds_from_genomic.fna.gz",
        "sha256": "e7eab8f3e59eb5b6ccff5f5e3f71f299d61a54afe802b3f2d5fdade241a4e393",
    },
    {
        "url": "https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/003/254/395/GCF_003254395.2_Amel_HAv3.1/GCF_003254395.2_Amel_HAv3.1_rna_from_genomic.fna.gz",
        "dest": DATA / "GCF_003254395.2_Amel_HAv3.1_rna_from_genomic.fna.gz",
        "sha256": "fbb821988480a681da1595ddddfd40d0ba4796dfb077283ee488ad36eff56baf",
    },
    {
        "url": "https://ftp.ncbi.nlm.nih.gov/geo/series/GSE100nnn/GSE100554/suppl/GSE100554_Varroa_counts.csv.gz",
        "dest": DATA / "GSE100554_Varroa_counts.csv.gz",
        "sha256": "d91a118822c3ac83609578ced5e9306a01bffb6e7a69bd46e73fbfb4c950b93a",
    },
    {
        "url": "https://ftp.ncbi.nlm.nih.gov/geo/series/GSE100nnn/GSE100554/suppl/GSE100554_contigs.fa.gz",
        "dest": DATA / "GSE100554_contigs.fa.gz",
        "sha256": "cb614c04ab5daf9e3320f51c8040e9176b22f0a54dfa960af90e463246f919d0",
    },
    {
        "url": "https://ftp.ncbi.nlm.nih.gov/geo/series/GSE100nnn/GSE100554/matrix/GSE100554_series_matrix.txt.gz",
        "dest": DATA / "GSE100554_series_matrix.txt.gz",
        "sha256": "0101f3e3c39467c691055092e703574f125f1edb328b467c116d40d1778e65b2",
    },
]

LOCAL = [
    (INPUTS / "targets.faa", "19a38a53753768586f9e7e05eb21f74cce1165b0d53346381f8681c3a57872f6"),
    (INPUTS / "vjacob_translated_cds.faa.gz", "c25806fc16e2cfa6bbd76339a8abec6629d77754a52f3eec9412a6cc5fbb57a2"),
]


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def fetch(url: str, dest: Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=120) as r, open(tmp, "wb") as f:
        shutil.copyfileobj(r, f, length=1024 * 1024)
    tmp.replace(dest)


def gunzip(src: Path, dest: Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    with gzip.open(src, "rb") as fin, open(dest, "wb") as fout:
        shutil.copyfileobj(fin, fout, length=1024 * 1024)


def verify(path: Path, expected: str) -> None:
    actual = sha256(path)
    if actual != expected:
        raise SystemExit(f"hash mismatch for {path}\n  expected {expected}\n  actual   {actual}")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true", help="re-download even if present")
    args = ap.parse_args()

    for path, expected in LOCAL:
        if not path.exists():
            raise SystemExit(f"missing committed input: {path}")
        verify(path, expected)
        print(f"ok local {path.name}")

    vj_gz = INPUTS / "vjacob_translated_cds.faa.gz"
    vj = INPUTS / "vjacob_translated_cds.faa"
    if args.force or not vj.exists():
        gunzip(vj_gz, vj)
    verify(vj, "556dc80178af484777dfa23d1f884fe3ec45376b53ce9325e84b9a52be8c7a67")
    print("ok vjacob_translated_cds.faa")

    for item in DOWNLOADS:
        dest: Path = item["dest"]
        if args.force or not dest.exists():
            print(f"fetch {item['url']}")
            fetch(item["url"], dest)
        if "decompress_to" in item:
            out: Path = item["decompress_to"]
            if args.force or not out.exists():
                gunzip(dest, out)
            verify(out, item["sha256"])
            print(f"ok {out.name}")
        else:
            verify(dest, item["sha256"])
            print(f"ok {dest.name}")

    print("all inputs verified")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
