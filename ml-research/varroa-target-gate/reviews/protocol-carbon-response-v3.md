# Response to Carbon protocol review v3

Carbon v3 verdict: **SUPPORT** for protocol readiness, conditional on five implementation items before funding/Day −1 lock. The review is in `protocol-carbon-review-v3.md`.

The protocol is not being represented as a finished SOP. It is a lab-review draft with a locked target, controls, blinding plan, analysis rules, and explicit stop conditions.

Changes after v3:

- Reproduction is now an **optional, separately funded cohort**, not merged into the survival cohort.
- One locked dsRNA lot per arm is required across all replicates; the conflicting "fresh preparation per replicate" wording was removed.
- Both qPCR primers must sit outside the 250-nt trigger.
- The primary model is specified on the log scale; LOD/censoring and reference-gene stability are specified.
- Bee sentinel exposure requires gravimetric intake or tracer plus an evaporation blank; a chemical toxicant, if used, is segregated from autoclaved biohazard waste.
- Data dictionary now carries life stage, vital status, alive/total/escaped, and gravimetric feeding.
- Day −1 custody hashes now include the pre-specified protocol locks and analysis script, not just allocation/raw data.
- `randomization.py` now allocates separate longitudinal, 48-h, and 72-h cohorts, plate positions, and bee cage codes.

Remaining lab-specific items:

- exact primer sequences/efficiencies and amplicon isoform coverage;
- final L/D/reproduction counts from the lab's power calculation;
- delivery method, tracer, and pilot doses;
- whether commercial Norroa can be blinded or must be an unblinded positive control;
- handling of unblinded U/P codes at the bench without exposing the E/N key.

Those are implementation decisions the receiving lab must lock and hash, not facts this repository can invent.
