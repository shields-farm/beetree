# varroa-target-gate

Reproducible Stage-1 evidence gate for the two Varroa candidate genes discussed in `../../docs/adr/` / BeeTree research logs.

This is a **review and falsification bundle**, not a target-validation result. The current committed decision is:

> **HOLD both loci.** The two genes are real, expressed, and conserved in *V. jacobsoni*, but the full honey-bee transcriptome contains one-mismatch 21-mer hits. The strict gate therefore holds all 7 accessions.

Do not read this as evidence that the candidates are safe, effective, selective, or suitable for field release.

## What is in this directory

- `target_gate/` / `target_gate.py` — the gate implementation.
- `configs/varroa_v4.yaml` — the exact gate configuration.
- `inputs/` — small inputs committed to git (`targets.faa`, gzipped `vjacob_translated_cds.faa`).
- `controls/vadescana/` — the known Norroa active-ingredient sequence as a positive control; it passes the same off-target screen with 0 exact / 0 one-mismatch hits.
- `data/` — downloaded on demand by `scripts/fetch_inputs.py`; not committed.
- `raw/` — raw provider outputs from the run being audited (InterProScan, MMseqs m8 files, AlphaFold/UniProt metadata).
- `results/` — derived tables used by the report.
- `reports/` — the report, PDF, and grounding audit.
- `reviews/` — external model red-team reviews. These are evidence of review, not measurement. Review prompts are in `reviews/prompts/`.
- `BRIEF.md` — high-level project brief and decision summary for reviewers.
- `RUN_LEDGER.md` — decision trail: prompts, models, reversals, costs, and what each review changed.
- `reports/stage1-report.md`, `reports/stage1-5-report.md` — Stage 1 and Stage 1.5 evidence reports.
- `reports/stage2-bench-assay-plan.md` — draft blinded bench-assay design, controls, endpoints, and stop rules.
- `protocols/stage2-bench-assay/` — lab-facing protocol, target lock, randomization code, and data dictionary.
- `scripts/fetch_inputs.py` — download and verify public inputs.
- `scripts/verify_grounding.py` — check internal consistency of committed outputs.
- `MANIFEST.sha256` — hashes for everything committed in this directory.

## Requirements

- Python 3.11+ with `PyYAML` (`pip install -r requirements.txt`)
- `mmseqs` on `PATH` for a fresh run
- `curl`, `gzip`
- Optional: `pandoc` and `weasyprint` to rebuild the PDF

## Verify the committed packet

```sh
python3 scripts/fetch_inputs.py   # downloads and verifies ~100 MB of public data
python3 scripts/verify_grounding.py
```

Expected: `69/69 checks passed`.

## Reproduce from scratch

```sh
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
make reproduce
```

`make reproduce` downloads the same inputs, reruns the gate, writes to `build/`, and regenerates the report/PDF. It calls live external services (InterProScan5, UniProt, AlphaFold DB), so byte-for-byte equality with `results/` is not guaranteed. The committed `raw/` directory is the exact evidence for the committed decision.

## Current result

| Check | Result |
|---|---|
| Domains | expected GST-kappa / esterase families found |
| Expression | detectable in all 10 adult stages; phoretic: 44.8 CPM GST, 123.1 CPM esterase |
| Orthology | 7/7 locus-level *V. jacobsoni* reciprocal hits; strict same-accession RBH 2/7 |
| dsRNA full transcriptome | 0 exact; 1–2 one-mismatch 21-mers per candidate |
| Positive control: vadescana | 0 exact / 0 one-mismatch in bee CDS and full transcriptome |
| Gate | **7 HOLD** |

The vadescana control is important: the screen is not so strict that the known commercial RNAi active ingredient fails it. The candidates are held because the whole-CDS scan finds one-mismatch windows, not because the screen rejects every sequence.

## Important provenance notes

- `vjacob_translated_cds.faa.gz` is the exact translated proteome used for the RBH check. It is pinned because translating the current RefSeq CDS file does not reproduce the historical file byte-for-byte.
- `raw/interpro-result.tsv` is the InterProScan5 response used for the domain calls. A fresh InterProScan run may change labels; the committed raw file is what the report describes.
- The earlier 3 ADVANCE / 4 REJECT → 7 ADVANCE flip was a GST regex fix, not a threshold change. The gate thresholds were unchanged.
- The first CDS-only dsRNA screen reported 0/0. The committed decision uses the later full-transcriptome scan, which supersedes it.

## Scope

This is in-silico prioritization only. No field release, no engineered bee or mite, no claim of acaricide efficacy, and no claim of bee safety. Any next step is a contained laboratory experiment: recombinant enzyme activity, dsRNA knockdown, acaricide dose-response, bee controls.
