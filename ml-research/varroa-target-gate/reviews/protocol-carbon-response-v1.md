# Response to Carbon protocol review v1

Carbon's v1 review is stored in `protocol-carbon-review.md`. It was run before `TARGET.md` existed in the packet, so its "missing target hash" objection is stale but the underlying requirement was valid.

Actions taken:

1. **Added `TARGET.md`** with the exact 250-nt sequence, coordinates, length, GC, and SHA-256. The protocol now points to it.
2. **Added an untreated/unhandled arm (U).** The design is now five arms: U, V, N, E, P.
3. **Added range-finding before the main run.** The main dose is selected by a pre-written rule, not after seeing the result.
4. **Separated longitudinal and destructive cohorts.** Survival/reproduction mites are never the same mites sacrificed for qPCR.
5. **Locked primer placement outside the trigger.** At least one esterase qPCR primer must bind outside the 250-nt dsRNA window; the computational side may propose positions but the lab validates.
6. **Replaced 2^−ΔΔCq with efficiency-corrected quantities** using the geometric mean of two reference genes.
7. **Clarified the unit of analysis** and added arena/colony handling to the model.
8. **Locked quantitative decision hurdles** for knockdown, replication, phenotype, positive control, and bee sentinel.
9. **Fixed the bee sentinel design:** three cages per arm per replicate, no "field-relevant" wording, exposure positive/tracer requirement, stability check.
10. **Added containment and waste handling.**
11. **Updated `randomization.py`** to five arms, required `--per-arm`, and clarified one allocation for all replicates.
12. **Removed the primer-supply contradiction** between the protocol and lay plan.

Still lab-dependent, not protocol defects:

- exact primer sequences and efficiencies;
- final sample size from the lab's pilot variance;
- a validated delivery method and dose range;
- whether commercial Norroa can be blinded against aqueous T7 dsRNA. If not, it is handled as an unblinded positive control outside the primary comparison.
