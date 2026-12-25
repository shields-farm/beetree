# target-gate architecture

## Purpose

Stage 1 is a **kill filter** for sequence-derived target leads. It is designed to answer four questions with evidence that a skeptical reviewer can rerun:

1. Is the predicted protein family actually present?
2. Is the transcript detectable in the relevant organism stage?
3. Is the conservation pattern consistent with a mite target and not a bee target?
4. Is there an obvious dsRNA seed-level off-target in the host?

It is not a target-validation engine. No in-silico result can prove selectivity, safety, or function.

## Flow

```mermaid
flowchart LR
    C[YAML config] --> Q[Freeze query FASTA]
    Q --> D[InterProScan5 adapter]
    Q --> X[Expression adapter]
    Q --> O[Orthology adapter]
    Q --> R[dsRNA off-target adapter]
    D --> G[Gate evaluator]
    X --> G
    O --> G
    R --> G
    G --> P[Markdown report]
    G --> J[Gate JSON]
    Q --> H[provenance.json]
    D --> H
    X --> H
    O --> H
    R --> H
```

## Components

| File | Role | Extensible point |
|---|---|---|
| `target_gate/core.py` | FASTA, hashing, downloads, command execution | add a new provider helper |
| `target_gate/domains.py` | InterProScan5 REST submission and normalization | swap for local HMMER/InterProScan |
| `target_gate/expression.py` | GEO counts + translated MMseqs mapping | replace with local RNA-seq quantification |
| `target_gate/orthology.py` | Reciprocal best hits across comparator proteomes | add OrthoFinder or more species |
| `target_gate/offtarget.py` | Candidate CDS 21-mer scan against bee CDS and full transcriptome | add 19-mers, more mismatch models, seed-position weighting |
| `target_gate/gates.py` | Config-driven pass/fail logic | add gate weights or mandatory structure |
| `target_gate/report.py` | Human-readable dossier | swap Markdown for HTA/PDF rendering |

## Data contract

Every stage writes two things:

- a **raw** provider response under `raw/`
- a **derived** normalized table under `results/`

`provenance.json` records the input path, SHA-256, command, and tool version for each stage. A result is not allowed to exist only in prose.

## Gate semantics

- `ADVANCE`: domain, expression, orthology, and dsRNA gates pass. This means “worth Stage 2,” not “validated.”
- `HOLD`: at least one non-core gate is missing or ambiguous. Do not spend wet-lab money yet.
- `REJECT`: no expected domain or no detectable expression. This is a kill, not a request for more searching.

## Why these gates

- **Domain before expression.** A transcript can be abundant and still be the wrong protein family.
- **Expression before orthology.** A perfectly conserved gene that is not expressed in the parasitic stage is a poor target.
- **Orthology before dsRNA.** A bee reciprocal best hit is a selectivity warning that no seed-level screen fixes.
- **dsRNA last.** It is a red-flag screen, not an efficacy or safety assay.

## Reuse

To add another organism pair:

1. Copy `configs/varroa_v4.yaml`.
2. Point `queries`, `target.proteome`, `target.cds`, `comparators`, and `offtarget.bee_cds` at the new files.
3. Set `expected` domains per accession.
4. Run `python3 target_gate.py --config <new>.yaml run`.

No code change is required unless the new organism needs a different expression provider or a non-standard CDS header format.
