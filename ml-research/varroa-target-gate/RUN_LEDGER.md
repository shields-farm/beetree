# Run Ledger — Varroa v4 Stage 1

This is the decision trail for the Stage 1 packet. It is not a substitute for `MANIFEST.sha256`; it explains why the packet looks the way it does and what was tried and rejected.

## Scope and non-goals

- This is a computational kill filter, not a target-validation result.
- No claim here authorizes in-hive use or field release.
- Models are reviewers, not evidence. Biological conclusions require wet-lab work.
- The workflow is intentionally evidence-first: raw provider outputs are committed, derived tables are reproducible, and model reviews are stored verbatim.

## Stage 1.5 result

- **esterase/Iah1-like** is the only computational lead: expression is high and stable across all 40 GSE100554 samples, catalytic Ser16/Asp206/His209 are high-confidence in the AlphaFold model, and it has the lowest 16-mer seed/cleavage burden across 250/300/350/372 nt windows.
- **GST-kappa** is not advanced: 40/40 detectability, but lower abundance, worse seed/cleavage burden, and a non-ideal match to the human GST-kappa catalytic geometry.
- Stage 1.5 does **not** establish field efficacy. It only justifies a contained bench assay with vadescana and non-targeting controls.


## Stage 1 decision

- Whole-CDS advance: **0 of 7 accessions / 2 loci**. All 7 are `HOLD` for whole-CDS Stage 2 advancement.
- Locus collapse: GST kappa and esterase, not seven independent targets.
- A 16-mer seed/cleavage screen is recorded as a **relative burden metric**, not a gate: GST kappa has more exact 16-mers than esterase, but the vadescana control itself has nonzero hits and no zero-hit 250-nt subwindow, so a zero-hit rule is invalid.
- This is a Stage-1.5 computational result, not Stage-2 readiness.

## Chronological decisions and reversals

1. **Initial target selection**: GST-kappa and esterase-like carboxy/ester hydrolases selected from Varroa annotations.
2. **Expression/orthology/domain scan** supported both loci as biologically plausible but did not establish causality.
3. **First Carbon review (`reviews/stage1-carbon-review.md`)**: verdict `WEAK`.
   - Correctly forced three changes: treat 7 accessions as 2 loci; distinguish strict same-accession RBH from locus-level RBH; replace CDS-only 21-mer scan with full bee transcriptome scan.
   - Resulting gate: `max_one_mismatch_bee_hits = 0`; all 7 HOLD.
4. **Grounding audit built**: file/table/hash checks added; now catches expression, orthology, dsRNA, vadescana, window, and manifest mismatches.
5. **Vadescana positive control added** after comparing against known Norroa design.
   - Purpose: verify the 21-mer matcher can clear a real designed trigger.
   - Not a claim that Norroa equals these candidates.
   - Inkling-2-small narrow review caught a sense-strand-only control bug and a tautological self-hit; fixed with two-strand scan, spike-ins, and provenance hashes.
6. **Carbon v2/v3**: v2 produced no final answer; v3 (`medium`, larger output) produced WEAK and identified the mismatch between a designed 372-nt trigger and whole-CDS scans, plus packet/provenance gaps.
7. **Trigger-window screen added**: initially scanned one strand only; Carbon v4 correctly rejected this as contaminated.
8. **Duplex fix**: windows now require both strands to have no exact/1-mismatch 21-mer and the audit re-checks all listed windows.
9. **Seed-aware annotation**: the 11 full-transcriptome 1-mismatch hits are annotated by guide-strand position. Esterase hits preserve guide positions 1–16; GST-kappa hits disrupt positions 4–5.
10. **Strict 16-mer seed/cleavage screen (later corrected)**: after Carbon v5, an initial implementation rejected GST-kappa windows. Carbon v6 then found the guide-coordinate mapping was wrong and the zero-hit rule uncalibrated; this entry is retained as a failed intermediate, not as a result.
11. **Provenance disclosed**: original `provenance.json` is absent; `RUN_MANIFEST.md` and `MANIFEST.sha256` are the replacement. `inputs/vjacob_translated_cds.faa.gz` is pinned but not independently reproduced from current RefSeq.
12. **Carbon v6 exposed a deeper orientation bug and a calibration failure:** the 16-mer seed/cleavage scan was looking at the wrong guide coordinates and initially implied a zero-hit rule. After correction, the known-active vadescana control itself has nonzero 16-mer hits (`14` over 372 nt; no zero-hit 250-nt subwindow). Therefore the zero rule was discarded; the metric is now reported only as a relative burden.
13. **Current interpretation:** esterase has lower 16-mer burden than GST-kappa across 250/300/350/372 nt. Item 12 stands: this is a design-ranking signal, not a safety determination.
14. **Stage 1.5 outcome:** the esterase locus is the only candidate for a contained Stage 2 bench assay; GST-kappa stays on hold. This is documented in `reports/stage1-5-report.md` and does not authorize field use.

## Model reviews and what changed because of them

| Review | Model | Outcome | Material effect |
|---|---|---|---|
| `stage1-cheap-review.md` | Ollama `gemma4:31b` | Weak criticism, partly wrong | Cheap sanity check only |
| `stage1-carbon-review.md` | Gemini 4 Carbon | WEAK | Forced transcriptome scan and locus collapse |
| `stage1-carbon-review-v3.md` | Gemini 4 Carbon, medium effort | WEAK | Forced trigger-window framing and packet fixes |
| `stage1-carbon-review-v4.md` | Gemini 4 Carbon | REJECT | Caught one-strand trigger bug and seed/prose errors |
| `second-opinion-vadescana-final.md` | Inkling-2-small | PASS (narrow) | Positive control hardened |
| `stage1-carbon-review-v5.md` | Gemini 4 Carbon | SUPPORT for Stage 1.5 only | Required canonical duplex windows and seed/cleavage scan |
| `stage1-carbon-review-v6.md` | Gemini 4 Carbon | No clean verdict; partial findings used | Exposed guide-coordinate bug, top-5 truncation, and failure to calibrate the zero-16-mer rule against vadescana |

## Known limitations, explicitly accepted

- No wet-lab evidence.
- Bee reference is one assembly; field haplotypes are not modeled.
- Expression is bulk life-cycle RNA-seq, not tissue/stage-specific validated knockdown.
- Domain family ≠ enzyme activity; catalytic residues unchecked in this packet.
- Expression isoforms are collapsed informally to loci; the gate still reports 7 accessions for provenance.
- One-mismatch screen is not a full siRNA off-target model, but the strict 16-mer screen is now used for trigger design.
- The pinned `vjacob_translated_cds.faa.gz` is not independently byte-reproduced from current RefSeq.

## How to reproduce

```bash
python3 scripts/fetch_inputs.py
python3 target_gate.py --config configs/varroa_v4.yaml all
python3 scripts/check_vadescana_control.py --write
python3 scripts/find_trigger_windows.py
python3 scripts/annotate_seed_hits.py
python3 scripts/verify_grounding.py
```

## Next decision gate

The Stage 1.5 computational review supports a contained Stage 2 bench assay for the esterase locus only. Before any field or regulatory work:

1. independent re-derivation of the chosen trigger sequence and off-target screen;
2. public *Varroa* read-level allele coverage for the chosen window;
3. replicate-level expression and protein-domain confirmation;
4. vadescana positive and non-targeting negative dsRNA controls;
5. a measurable phenotype with bee-cage safety assessment.

GST-kappa remains held unless esterase fails and GST obtains independent functional evidence.
