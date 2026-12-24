# Varroa v4 — Stage 1.5 target-selection review

**Decision:** keep whole-CDS designs HOLD. GST-kappa does **not** advance. Esterase is the only computational lead: advance it to a controlled, non-field Stage 2 bench assay if the team accepts the work. Neither locus is ready for field use.

This is not evidence that either gene is essential in a live mite, that dsRNA delivery will work, or that treatment will improve bee colony survival. It only says one sequence-based design is worth testing before spending on a larger program.

## Scope

Two genomic loci, collapsed from seven RefSeq accessions:

- **GST-kappa-like** — `XP_022651582.1`, `XP_022651583.1`, `XP_022651584.1`, `XP_086838354.1`
- **esterase/Iah1-like** — `XP_022655372.1`, `XP_022655373.1`, `XP_086840075.1`

The review uses the committed RefSeq inputs, GSE100554 counts/contigs, AlphaFold models, and the existing off-target screens. It does not use new sequencing.

## Evidence summary

| Check | GST kappa | esterase / Iah1-like |
|---|---:|---:|
| Primary model | `A0A7M7JS53`, pLDDT 94.88 | `A0A7M7JQ00`, pLDDT 90.12 |
| Target transcript | `VARROA_LOC100907064`, 100% identity | `VARROA_contig_11862`, 100% identity |
| Replicates ≥10 CPM | 40/40 | 40/40 |
| phoretic CPM, min / mean | 23.7 / 44.8 | 56.5 / 123.1 |
| all-stage min CPM | 18.3 | 46.5 |
| 100% identity coverage | primary GST isoforms: full; `XP_086838354.1`: 0.908 | full |
| Catalytic architecture | Ser16 present at high pLDDT; G-site differs from hGSTK at the Ser200 position | Ser16, Asp206, His209 present at high pLDDT |
| Strict same-accession RBH | mixed across isoforms | mixed across isoforms |
| Locus RBH to V. jacobsoni | yes | yes |
| Bee 1-mismatch whole-CDS hit | 2 | 1 |
| Best seed/cleavage 16-mers, 250/300/350/372 nt | 8 / 12 / 18 / 20 | 0 / 2 / 2 / 4 |
| Recommended status | **Do not advance** | **Stage 2 bench assay only** |

## What changed from Stage 1

Stage 1 asked the wrong question for trigger design: “is the whole CDS free of one-mismatch bee hits?” Stage 1.5 asks a narrower one: “is there a discrete 250–372 nt duplex that preserves the target with acceptable computationally estimated bee burden?”

The answer is different by locus:

- **Esterase:** several overlapping 250-nt windows are exact-match-clean in all isoforms, have zero exact 16-mer seed/cleavage hits, GC ≈ 49.6–52%, and are present in the GSE100554 consensus contig. Example: primary-CDS coordinates 12–262 (`start 12`, 0-based), sequence beginning `ATCGATTATCCAAAAGTGCT...` and contained in `results/trigger-windows.tsv`.
- **GST-kappa:** windows exist under the simple 21-mer screen, but every tested family carries seed/cleavage 16-mer hits. The best 250-nt family has 8; there is no zero-hit candidate. That is not proof of danger, but it removes GST-kappa from the short list.

## Expression stability

These values are per-sample CPM, not model estimates.

| Locus | phoretic mean ± SD | phoretic range | all 40 samples min | ≥10 CPM |
|---|---:|---:|---:|---|
| GST kappa | 44.78 ± 14.10 | 23.7–53.6 | 18.3 | 40/40 |
| esterase | 123.11 ± 45.71 | 56.5–159.3 | 46.5 | 40/40 |

Esterase is materially more abundant and never approaches the 10 CPM floor in this dataset. GST-kappa is detectable but lower and more variable, with a male-stage mean around 29.8 vs phoretic 44.8.

## Structure and catalytic chemistry

### GST kappa

- `A0A7M7JS53` is 224 aa; modeled pLDDT 94.88.
- Ser16 is present and high-confidence (mean B-factor 97.3).
- The canonical kappa G-site pattern seen in human GST kappa (`Ser-Asp-Arg` at the terminal G-site positions) is not reproduced cleanly here: the candidate has `Gln-Asp-Arg` at the corresponding positions (`QDR` at 200–202).
- Interpretation: the protein is plausibly GST-kappa-like, but catalytic competence is unverified. Do not advance on annotation alone.

### Esterase

- `A0A7M7JQ00` is 265 aa; modeled pLDDT 90.12.
- GDS block: `Gly14-Asp15-Ser16`; Ser16 pLDDT 98.6.
- Catalytic acid/base pair: Asp206 / His209; pLDDT 96.4 / 98.1.
- Disordered C-terminal tail after the catalytic block is not part of the evidence and should not be interpreted as catalytic.

This does **not** prove activity. It supports that the intended RNA target encodes the expected catalytic fold rather than an unrelated or pseudogenized fragment.

## Off-target calibration

The Norroa/vadescana positive control is essential context. It clears the 21-mer screen with 0 exact and 0 one-mismatch hits, but it produces **nonzero** exact 16-mer seed/cleavage hits:

- 14 hits across the 372-nt trigger
- 8–16 hits across 250-nt subwindows
- no zero-hit 250-nt window

Therefore a rule of “zero exact 16-mer hits” is not usable: it would reject the marketed positive control. The 16-mer count is a relative burden metric only.

By that metric:

| Length | GST-kappa min hits | esterase min hits |
|---:|---:|---:|
| 250 nt | 8 | 0 |
| 300 nt | 12 | 2 |
| 350 nt | 18 | 2 |
| 372 nt | 20 | 4 |

This is a reason to prefer esterase, not permission to proceed without assay.

## Conservation / reference support

- `results/stage1-5-consensus-check.tsv`: every duplex-clean candidate in `trigger-windows.tsv` is present exactly in the corresponding `GSE100554` contig.
- This validates sequence concordance with the local transcriptome assembly, not allele frequency across mite populations.
- No population-scale Varroa variant analysis was possible from the committed inputs. Before any field-scale claim, the locked trigger must be checked against read-level Varroa data or broadly sampled genomes.

## Stage 1.5 decision

1. **GST-kappa: HOLD / do not advance.** Higher 16-mer burden, lower expression, and an imperfect match to the human GST-kappa catalytic architecture. Revisit only if esterase fails experimentally and GST gets independent functional evidence.
2. **Esterase: advance to a contained Stage 2 bench test, not field use.** Advance the 250-nt family, not a whole CDS. Use one locked trigger, not a cocktail yet.
3. **Vadescana remains the benchmark.** Any assay must include vadescana-positive, non-targeting dsRNA-negative, and untreated controls.
4. **Success criterion for Stage 2 must be pre-registered:** e.g., ≥70% target transcript reduction by RT-qPCR at 48–72 h plus a measurable mite phenotype, without increased bee mortality in a cage assay. If it misses either arm, stop.

## Next step

The bench-assay requirements are specified in `reports/stage2-bench-assay-plan.md`. In brief: blind and randomize the arms, include vehicle / non-targeting / vadescana positives, measure target knockdown and a mite phenotype, and run a bee-cage safety arm before any field discussion.

## What would falsify this decision

- Population sequencing shows common Varroa variants inside the chosen 250-nt window.
- dsRNA knockdown is strong but no mite phenotype appears.
- Bee mortality or fecundity effects appear at the measured or nominal sentinel exposure.
- A competing target achieves the same knockdown with cleaner off-target burden.

## Files produced

- `scripts/expression_replicates.py` — replicate-level CPM and stage summary.
- `results/expression-replicates.tsv` — 280 sample × target rows.
- `results/expression-replicates-summary.tsv` — 70 stage summaries.
- `scripts/check_trigger_conservation.py` — exact-match check of candidate windows against GSE100554 contigs.
- `results/stage1-5-consensus-check.tsv` — 1440/1440 exact-consensus checks.
- `results/trigger-windows.tsv` — duplex-clean windows and 16-mer burden metric.
- `results/vadescana-control.tsv` — positive-control calibration, including 16-mer hits.
