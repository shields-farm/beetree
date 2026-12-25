# Varroa v4 Stage 1 — Brief

**Bottom line:** no whole-gene target is ready for field use. The packet supports, at most, a contained bench test of one esterase-like Varroa gene against a vadescana/Norroa comparator. GST-kappa is not the lead.

## What this PR is

A reproducible computational review of two Varroa target loci:

1. a GST-kappa-like detoxification enzyme;
2. an esterase/Iah1-like enzyme.

It contains inputs, hashes, scripts, outputs, an internal audit, model reviews, and a run ledger. It is not an efficacy claim and not a regulatory package.

## What it found

- Both loci are real, expressed in Varroa RNA-seq data and conserved at locus level in *V. jacobsoni*.
- Neither whole gene is clean enough to advance as a blanket target.
- GST-kappa has weaker computational support: lower expression, incomplete catalytic-pattern match, and more predicted 16-mer seed/cleavage burden.
- The esterase locus is the better candidate: stronger expression, intact GDS/Asp/His catalytic geometry, lower seed/cleavage burden, and exact presence across the checked Varroa transcriptome.
- Vadescana is the benchmark: it clears the 21-mer bee screen but does **not** clear a naive zero-16-mer rule. That rules out using that rule as a standalone safety gate.

## What is supported

- Moving the esterase locus to a small, controlled bench experiment.
- Keeping GST-kappa as a backup, not the lead.
- Using this packet as the audit trail for why those decisions were made.

## What is not supported

- Field release, hive treatment, production scale-up.
- Claims that this replaces chemical controls or solves resistance.
- Any claim that “no bee hit found” means “no bee risk.”
- Any claim that RNAi will work without a live knockdown and phenotype assay.

## What would change the decision

Esterase advances only if:

1. the trigger is conserved in sequenced Varroa populations,
2. dsRNA reduces the target transcript in a controlled mite assay,
3. there is a measurable mite phenotype or acaricide-sensitization effect, and
4. bees are not harmed under the same exposure.

If any of those fail, reject it. If esterase fails in the bench assay, GST-kappa is not automatically promoted; it needs its own evidence.

## What to read first

1. `BRIEF.md` — one-page decision summary.
2. `reports/stage1-5-report.md` — current decision and rationale.
3. `reports/stage2-bench-assay-plan.md` — what a credible blinded bench test would require.
4. `protocols/stage2-bench-assay/PROTOCOL.md` — lab-facing protocol, randomization code, target lock, and data dictionary.
5. `RUN_LEDGER.md` — how the result changed under review.
6. `reports/grounding-audit.md` — machine-checkable internal consistency.
7. `reviews/` — adversarial model reviews, kept for traceability, not authority.
8. `reports/stage1-report.md` — Stage 1 gate and positive-control details.

## Reviewer note

The packets’ value is that it shows its work and records its failures. The correct review posture is to attack the assumptions, not to look for a clean verdict hidden in the prose.
