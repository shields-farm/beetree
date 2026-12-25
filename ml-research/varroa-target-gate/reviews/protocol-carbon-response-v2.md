# Response to Carbon protocol review v2

Carbon v2 is stored in `protocol-carbon-review-v2.md`. The remaining blocking issues were real enough to fix before calling the protocol executable.

Changes:

1. **Range-finding no longer uses esterase.** The pilot uses vehicle and non-targeting dsRNA (N) only.
2. **`randomization.py` now allocates cohorts and timepoints.** It generates Longitudinal, 48-h destructive, and 72-h destructive blocks, plus randomized qPCR plate positions and bee-cage codes.
3. **Separate 48/72-h arenas locked.** Section 9 forbids sampling the same arena twice.
4. **Undetected Cq and dead-mite rules added.** Primary LOD handling plus sensitivity analysis; dead mites are processed and reported, not silently dropped.
5. **Both esterase qPCR primers must sit outside the 250-nt trigger.**
6. **Holm contradiction fixed.** Primary test is unadjusted two-sided p<0.05; Holm applies only to the pre-specified secondary family.
7. **Decision thresholds tightened.** Phenotype hurdle must be locked before Day 0; bee margin is numeric (<20 percentage-point upper bound).
8. **Bee cages scale with replicate.** Three cages per arm per replicate, with exposure control/tracer and stability check.
9. **U is explicitly unblinded and excluded from the primary comparison.** It is a baseline only.
10. **Colony blocking added** to the analysis and data dictionary.
11. **Data-dictionary qPCR schema fixed** to one row per reaction with a `gene_role`.
12. **Day −1 hash custody added** in an append-only log.
13. **`TARGET.md` added to the package README.**
14. **Removed "field-relevant" wording** from the Stage 1.5 report.

Still lab-specific: primer sequences, final n, delivery method, and whether commercial Norroa can be blinded. Those are explicitly left to the lab rather than invented here.
