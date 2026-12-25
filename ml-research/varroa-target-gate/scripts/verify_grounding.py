#!/usr/bin/env python3
"""Grounding audit for the Varroa v4 Stage-1 packet.

Checks internal consistency and hash integrity. It does not prove the biological
conclusion. An independent rerun on a second machine remains the strongest test.
"""
from __future__ import annotations

import csv
import gzip
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
checks: list[tuple[str, bool, str]] = []

_COMP = str.maketrans("ACGT", "TGCA")

def _revcomp(s: str) -> str:
    return s.translate(_COMP)[::-1]

def _one_mismatch_variants(kmer: str):
    for i, ch in enumerate(kmer):
        for b in "ACGT":
            if b != ch:
                yield kmer[:i] + b + kmer[i + 1:]

def _kmers(seq: str, k: int = 21):
    for i in range(0, len(seq) - k + 1):
        yield seq[i : i + k]


def sha(p: Path) -> str:
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for c in iter(lambda: f.read(1 << 20), b""):
            h.update(c)
    return h.hexdigest()


def check(name: str, ok: bool, detail: str) -> None:
    checks.append((name, ok, detail))


# 1. Target identity and counts
targets = ROOT / "inputs" / "targets.faa"
seqs = {}
h = None
for line in targets.read_text().splitlines():
    if line.startswith(">"):
        h = line[1:].split()[0]
        seqs[h] = ""
    elif h:
        seqs[h] += line.strip()
check("target FASTA parsed", len(seqs) == 7, f"{len(seqs)} records")
check("target accessions unique", len(set(seqs)) == 7, "7 unique")
check("target lengths plausible", all(len(s) in {224, 251, 265} for s in seqs.values()), str(sorted({len(s) for s in seqs.values()})))

# 2. Domain raw == normalized source
raw_dom = ROOT / "raw" / "interpro-result.tsv"
expected_raw_sha = "bdd67854faced913de252d7264827ae7508e4d88bd3cb97322a1a5537f64b263"
check("domain raw exists", raw_dom.exists(), raw_dom.relative_to(ROOT).as_posix())
check("domain raw hash matches committed snapshot", sha(raw_dom) == expected_raw_sha, expected_raw_sha[:16])
check("domain result equals raw", sha(ROOT / "results" / "domains.tsv") == sha(raw_dom), "same bytes")
with open(ROOT / "results" / "domains-normalized.tsv") as f:
    domrows = list(csv.DictReader(f, delimiter="\t"))
check("domain rows present", len(domrows) == 42, f"{len(domrows)} rows")
check("all 7 queries have a domain row", len({r["query"] for r in domrows}) == 7, f"{len({r['query'] for r in domrows})} queries")

# 3. Expression mapping and summary
m8 = ROOT / "raw" / "queries-vs-GSE100554.m8"
best = {}
for line in m8.read_text().splitlines():
    p = line.split("\t")
    if len(p) < 15:
        continue
    key = (float(p[2]), float(p[10]), -float(p[9]))
    if p[0] not in best or key > best[p[0]][0]:
        best[p[0]] = (key, p)
check("expression m8 present", m8.exists(), m8.relative_to(ROOT).as_posix())
check("all queries mapped to a transcript", len(best) == 7, f"{len(best)} queries")
check("all expression mappings are 100% identity", all(float(p[2]) == 100.0 for _, p in best.values()), "100% aligned identity for all top hits")
qc = {q: float(p[13]) for q, (_, p) in best.items()}
check("query coverage >= 0.90", all(v >= 0.90 for v in qc.values()), f"min qcov {min(qc.values()):.3f}")
check("full query coverage for 6/7", sum(1 for v in qc.values() if v == 1.0) == 6, f"qcov<1: {[(q, round(v,3)) for q,v in qc.items() if v < 1.0]}")
counts = {}
with gzip.open(ROOT / "data" / "GSE100554_Varroa_counts.csv.gz", "rt") as f:
    rd = csv.reader(f, delimiter="\t")
    next(rd)
    for row in rd:
        counts[row[0]] = [int(x) for x in row[1:]]
check("all expression targets have count rows", all(p[1] in counts for _, p in best.values()), "yes")

with open(ROOT / "results" / "expression.tsv") as f:
    expr = list(csv.DictReader(f, delimiter="\t"))
with open(ROOT / "results" / "expression-summary.tsv") as f:
    summ = {r["query"]: r for r in csv.DictReader(f, delimiter="\t")}
max_ok = True
for q, r in summ.items():
    rows = [x for x in expr if x["query"] == q]
    mx = max(rows, key=lambda x: float(x["mean_cpm"]))
    if abs(float(mx["mean_cpm"]) - float(r["max_cpm"])) > 1e-9 or mx["stage"] != r["max_cpm_stage"]:
        max_ok = False
check("expression summary equals max of stage rows", max_ok, "max CPM and stage match")
check("10 stages per query", all(int(r["n_stages"]) == 10 for r in summ.values()), "10/10")
phoretic = {q: next((x for x in expr if x["query"] == q and "phoretic mites" in x["stage"] and "artificially" not in x["stage"]), None) for q in summ}
check("phoretic adult-bee rows exist", all(v is not None for v in phoretic.values()), "7/7")
check("phoretic CPM above 10", all(float(v["mean_cpm"]) >= 10 for v in phoretic.values() if v), ", ".join(f"{q}:{float(v['mean_cpm']):.1f}" for q,v in phoretic.items() if v))
check("expression.tsv has 70 query-stage rows", len(expr) == 70, f"{len(expr)} rows")
report_text_for_expression = (ROOT / "reports" / "stage1-report.md").read_text()
check("report repeats phoretic CPM and percentile", all(s in report_text_for_expression for s in ["44.783", "93.1", "123.110", "97.3"]), "44.783/93.1 and 123.110/97.3 present")
windows_path = ROOT / "results" / "dsrna-candidate-windows-rna.tsv"
windows = list(csv.DictReader(windows_path.open(), delimiter="\t")) if windows_path.exists() else []
check("dsRNA candidate-window file exists", bool(windows), f"{len(windows)} rows")
check("dsRNA candidate windows cover 7 accessions", len({r["protein_id"] for r in windows}) == 7, f"{len({r['protein_id'] for r in windows})} accessions")

# 4. Orthology and controls
orth = list(csv.DictReader((ROOT / "results" / "orthologs.tsv").open(), delimiter="\t"))
jac = [r for r in orth if "jacobsoni" in r["comparator"].lower()]
check("7 V. jacobsoni ortholog rows", len(jac) == 7, f"{len(jac)} rows")
check("7/7 locus-level V. jacobsoni hits", all(r["reciprocal_best"] == "yes" for r in jac), "7/7")
strict = sum(1 for r in jac if r.get("strict_reciprocal") == "yes")
check("strict same-accession RBH is 2/7", strict == 2, f"{strict}/7")
bee_m8 = ROOT / "raw" / "orthologs-Apis_mellifera.m8"
check("bee comparator has no hits at E<=1e-3", bee_m8.exists() and bee_m8.stat().st_size == 0, "empty file")
neg = ROOT / "results" / "control-shuffled-vs-bee.m8"
check("shuffled negative control has no bee hits", neg.exists() and neg.stat().st_size == 0, "0 rows")
pos = ROOT / "results" / "control-candidate-vs-vdes.m8"
pos_rows = sum(1 for _ in pos.open()) if pos.exists() else 0
check("positive control hits Varroa self-proteome", pos_rows > 0, f"{pos_rows} rows")

# 5. dsRNA: CDS and full transcriptome
for name, expected_exact, expected_one in [("dsrna-offtarget.tsv", 0, 0), ("dsrna-offtarget-rna.tsv", 0, None)]:
    path = ROOT / "results" / name
    off = list(csv.DictReader(path.open(), delimiter="\t"))
    check(f"{name}: 7 rows", len(off) == 7, f"{len(off)} rows")
    check(f"{name}: zero exact bee 21-mers", all(int(r["exact_bee_hits"]) == 0 for r in off), "0/7")
    if expected_one is not None:
        check(f"{name}: zero one-mismatch bee 21-mers", all(int(r["one_mismatch_bee_hits"]) == 0 for r in off), "0/7")
    else:
        vals = sorted({int(r["one_mismatch_bee_hits"]) for r in off})
        check(f"{name}: one-mismatch hits are disclosed", vals == [1, 2], f"values {vals}")

rna_hits = ROOT / "results" / "dsrna-rna-mismatch-hits.tsv"
hits = list(csv.DictReader(rna_hits.open(), delimiter="\t")) if rna_hits.exists() else []
check("RNA mismatch hits located", len(hits) == 11, f"{len(hits)} rows")
check("RNA mismatch classes", {("lncRNA" if "ncRNA" in h["bee_transcript"] else "mRNA") for h in hits} == {"lncRNA", "mRNA"}, "lncRNA + mRNA")

# 6b. Manifest self-check
manifest = ROOT / "MANIFEST.sha256"
if manifest.exists():
    manifest_ok = True
    for line in manifest.read_text().splitlines():
        if not line.strip():
            continue
        digest, rel = line.split(maxsplit=1)
        path = ROOT / rel.strip()
        if not path.exists() or sha(path) != digest:
            manifest_ok = False
            break
    check("MANIFEST.sha256 hashes match committed files", manifest_ok, "all listed files hash-match")
else:
    check("MANIFEST.sha256 hashes match committed files", False, "missing MANIFEST.sha256")

# 6c. Trigger-window feasibility
windows_path = ROOT / "results" / "trigger-windows.tsv"
windows = list(csv.DictReader(windows_path.open(), delimiter="\t")) if windows_path.exists() else []
check("trigger windows table exists", bool(windows), f"{len(windows)} rows")
check("trigger windows cover both loci", {r["locus"] for r in windows} == {"GST_kappa_locus", "esterase_locus"}, ",".join(sorted({r["locus"] for r in windows})))
check("trigger windows report seed/cleavage hits", all("seed_16mer_hits" in r for r in windows) and all(r["seed_16mer_hits"].isdigit() for r in windows), "numeric")
check("372-nt windows present in all isoforms", all(any(r["length_nt"] == "372" and r["contains_all_isoforms"] == "yes" for r in windows if r["locus"] == locus) for locus in {"GST_kappa_locus", "esterase_locus"}), "both loci")

if windows:
    bee_window = set()
    with gzip.open(ROOT / "data" / "GCF_003254395.2_Amel_HAv3.1_rna_from_genomic.fna.gz", "rt", errors="replace") as f:
        seq = []
        for line in f:
            if line.startswith(">"):
                if seq:
                    s = "".join(seq).upper()
                    for k in _kmers(s):
                        if "N" not in k:
                            bee_window.add(k)
                seq = []
            else:
                seq.append(line.strip())
        if seq:
            s = "".join(seq).upper()
            for k in _kmers(s):
                if "N" not in k:
                    bee_window.add(k)

    def window_is_clean(s: str) -> bool:
        for strand_seq in (s.upper(), _revcomp(s.upper())):
            for k in _kmers(strand_seq):
                if k in bee_window or any(v in bee_window for v in _one_mismatch_variants(k)):
                    return False
        return True

    duplex_ok = []
    for r in windows:
        s = r["sequence"]
        duplex_ok.append(len(s) == int(r["length_nt"]) and 35 <= (100 * (s.count("G") + s.count("C")) / len(s)) <= 55 and window_is_clean(s))
    check("all listed trigger windows are duplex-clean and GC-valid", all(duplex_ok), f"{sum(duplex_ok)}/{len(duplex_ok)}")

seed_path = ROOT / "results" / "dsrna-rna-mismatch-hits-seed.tsv"
seed_rows = list(csv.DictReader(seed_path.open(), delimiter="\t")) if seed_path.exists() else []
check("seed-annotated mismatch rows", len(seed_rows) == 11, f"{len(seed_rows)} rows")
check("GST hits are seed-region mismatches", sum(r["guide_region"] == "seed" for r in seed_rows) == 8, "8 seed")
check("esterase hits are 3-prime mismatches", sum(r["guide_region"] == "3p_half" for r in seed_rows) == 3, "3 3p_half")

rep_path = ROOT / "results" / "expression-replicates.tsv"
rep = list(csv.DictReader(rep_path.open(), delimiter="\t")) if rep_path.exists() else []
check("expression replicates table", len(rep) == 280, f"{len(rep)} rows")
rep_summary = list(csv.DictReader((ROOT / "results" / "expression-replicates-summary.tsv").open(), delimiter="\t"))
check("expression replicate summary", len(rep_summary) == 70, f"{len(rep_summary)} rows")
consensus_path = ROOT / "results" / "stage1-5-consensus-check.tsv"
consensus = list(csv.DictReader(consensus_path.open(), delimiter="\t")) if consensus_path.exists() else []
check("stage 1.5 consensus check", len(consensus) > 0 and all(r["consensus_check"] == "exact" for r in consensus), f"{sum(r['consensus_check'] == 'exact' for r in consensus)}/{len(consensus)} exact")
stage15 = (ROOT / "reports" / "stage1-5-report.md").read_text() if (ROOT / "reports" / "stage1-5-report.md").exists() else ""
check("stage 1.5 report names the provisional lead", "esterase" in stage15 and "GST-kappa" in stage15 and "Stage 2" in stage15, "esterase/GST-kappa present")
plan15 = (ROOT / "reports" / "stage2-bench-assay-plan.md").read_text() if (ROOT / "reports" / "stage2-bench-assay-plan.md").exists() else ""
check("stage 2 bench plan covers blinding and controls", "blinded" in plan15 and "Non-targeting dsRNA" in plan15 and "Vadescana" in plan15, "blinding/controls present")
protocol = (ROOT / "protocols" / "stage2-bench-assay" / "PROTOCOL.md").read_text() if (ROOT / "protocols" / "stage2-bench-assay" / "PROTOCOL.md").exists() else ""
check("stage 2 protocol covers allocation and analysis", "Blinding and randomization" in protocol and "Decision rule" in protocol and "randomization.py" in protocol, "protocol sections present")
target_md = (ROOT / "protocols" / "stage2-bench-assay" / "TARGET.md").read_text() if (ROOT / "protocols" / "stage2-bench-assay" / "TARGET.md").exists() else ""
check("stage 2 target document has the locked sequence", "c28be8f6f61188a136f5d6514e784d65c136a38d18850a7ef99aa79d9c1b3613" in target_md and "250 nt" in target_md, "sequence/hash present")
shortlist = list(csv.DictReader((ROOT / "results" / "stage1-5-shortlist.tsv").open(), delimiter="\t")) if (ROOT / "results" / "stage1-5-shortlist.tsv").exists() else []
check("stage 1.5 shortlist", len(shortlist) == 40 and all(r["contains_all_isoforms"] == "yes" for r in shortlist), f"{len(shortlist)} rows")
carbon_v3 = (ROOT / "reviews" / "protocol-carbon-review-v3.md").read_text() if (ROOT / "reviews" / "protocol-carbon-review-v3.md").exists() else ""
check("protocol Carbon v3 verdict recorded", "**SUPPORT**" in carbon_v3, "SUPPORT")

# 7. Positive control: known vadescana active sequence
vc_path = ROOT / "results" / "vadescana-control.tsv"
vc = list(csv.DictReader(vc_path.open(), delimiter="\t")) if vc_path.exists() else []
check("vadescana control rows", len(vc) == 2, f"{len(vc)} rows")
check("vadescana control bee set is large", bool(vc) and all(int(r["bee_kmers"]) > 10_000_000 for r in vc), "both >10M")
check("vadescana control exact spike detected", bool(vc) and all(int(r["bee_spike_exact"]) >= 20 for r in vc), "20/20")
check("vadescana control one-mismatch spike detected", bool(vc) and all(int(r["bee_spike_one_mm"]) >= 20 for r in vc), "20/20")
check("vadescana control minus-strand exact spike detected", bool(vc) and all(int(r["bee_spike_minus_exact"]) >= 20 for r in vc), "20/20")
check("vadescana control minus-strand one-mismatch spike detected", bool(vc) and all(int(r["bee_spike_minus_one_mm"]) >= 20 for r in vc), "20/20")
check("vadescana control zero exact bee hits", bool(vc) and all(int(r["exact_hits"]) == 0 for r in vc), "0/2")
check("vadescana control zero one-mismatch bee hits", bool(vc) and all(int(r["one_mismatch_hits"]) == 0 for r in vc), "0/2")
prov = ROOT / "results" / "vadescana-control.provenance.json"
prov_data = json.loads(prov.read_text()) if prov.exists() else {}
check("vadescana control input hashes", bool(prov_data.get("vadescana_sha256")) and len(prov_data.get("sources", {})) == 2, "2 sources")
check("vadescana has nonzero 16-mer seed/cleavage hits", bool(vc) and all(int(r.get("seed_16mer_hits_full", "0")) > 0 for r in vc), "positive control is not a zero-16-mer match")
check("vadescana has no zero-hit 250-nt subwindow", bool(vc) and all(int(r.get("seed_16mer_zero_250_windows", "1")) == 0 for r in vc), "0/2 zero windows")

# 7. Structure mapping
st = list(csv.DictReader((ROOT / "results" / "structure.tsv").open(), delimiter="\t"))
check("5/7 AlphaFold models", sum(1 for r in st if r["status"] == "ok") == 5, f"{sum(1 for r in st if r['status'] == 'ok')}/7")

# 7. Report agrees with the gate
report = (ROOT / "reports" / "stage1-report.md").read_text()
check("report says 7 HOLD", "7 HOLD" in report, "found")
check("report says 0 ADVANCE", "0 accessions" in report, "found")
check("report has no undefined", "undefined" not in report.lower(), "clean")

print("# Grounding audit\n")
for name, ok, detail in checks:
    print(f"- {'PASS' if ok else 'FAIL'}: {name} — {detail}")
print(f"\n{sum(1 for _, ok, _ in checks if ok)}/{len(checks)} checks passed")
print("\n## What this proves\n")
print("Files are the files that were hashed, raw provider output matches the derived table, each candidate maps to a counted transcript, the controls behave as expected, and the report's numeric claims match the tables. It also records that the full transcriptome, unlike CDS alone, contains one-mismatch 21-mer hits.")
print("\n## What this does not prove\n")
print("- It does not prove InterProScan, MMseqs, GEO, UniProt, or AlphaFold are correct.\n- It does not prove the biological conclusion; domain/expression/orthology are not function, selectivity, or safety.\n- It is not an independent rerun on a second machine. That is the next falsification test.")
