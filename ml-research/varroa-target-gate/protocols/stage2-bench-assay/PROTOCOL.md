# Stage 2 blinded bench-assay protocol

**Version:** 0.1 draft  
**Status:** written for lab review; not executed  
**Scope:** contained bench work only. No hive treatment, no field release, no regulatory claim.

## 1. Purpose

Test whether the locked esterase 250-nt dsRNA reduces its intended *Varroa destructor* transcript and produces a measurable mite phenotype, while a bee-cage sentinel arm looks for an obvious safety signal.

This is a **go/no-go** experiment for the target, not a product trial.

## 2. Hypothesis and falsification

**Primary hypothesis:** esterase dsRNA produces greater target knockdown than a non-targeting dsRNA control in adult *V. destructor*.

**Secondary hypothesis:** that knockdown is accompanied by a measurable mite phenotype (survival, feeding, or reproduction).

**Falsification:** if the esterase arm shows no knockdown, or knockdown with no mite phenotype, the target does not advance. A phenotype without knockdown is treated as a failed assay, not a positive result.

## 3. Design

Five arms, run in three independent biological replicates:

| Code | Arm | Purpose |
|---|---|---|
| U | Untreated, unhandled | Baseline colony/arena mortality |
| V | Vehicle only, handled | Handling and delivery baseline |
| N | Non-targeting dsRNA (GFP or equivalent) | dsRNA/process control |
| E | Esterase dsRNA | Test article |
| P | Vadescana/Norroa, legally sourced, or matched positive control | Positive control |

U is an unblinded baseline: it exists to separate handling/vehicle toxicity from dsRNA effects and is excluded from the blinded primary E-vs-N comparison. Do not use U as the denominator for knockdown.

Do **not** add an acaricide factor in the first run. A later, separate factorial study can test sensitization after the primary phenotype is established.

## 4. Test article

- Locked sequence: esterase primary-CDS 250-nt window, 0-based start 12, from `results/trigger-windows.tsv`. The exact sequence and SHA-256 are in `TARGET.md`.
- Sequence must be re-extracted from the committed CDS by script, not copied from prose.
- Synthesis: T7 in-vitro transcription or commercial dsRNA synthesis.
- QC: A260/280, gel or capillary integrity check, sequence confirmation of the template, and a no-RT/no-template control in qPCR.
- Store aliquots at −80 °C; avoid freeze-thaw cycles.
- Use **one locked synthesis lot per arm for the whole study**. Do not prepare a new dsRNA lot per replicate; a lot change would confound preparation with treatment. Record lot, concentration, synthesis date, and template hash.

The exact 250-nt sequence is data, not a suggestion: if the template changes, the study is a different study.

## 5. Mite source and handling

- Adult female *V. destructor* from a lab colony or a documented source. Record life stage (phoretic, pre-laying, laying, post-laying); do not mix stages silently.
- For the primary knockdown/survival cohort, use phoretic adult females.
- For the reproduction cohort, use pre-laying or laying females on a suitable host/arena; phoretic females are not a reproduction model.
- Acclimate under the lab’s standard conditions before randomization.
- Exclude visibly injured, moribund, or abnormally small mites using a pre-written criterion.
- Record collection date, host source, and any known acaricide exposure.
- Do not pool mites across colonies without recording colony as a blocking factor.

## 6. Delivery

Use one validated method for the whole study. Acceptable examples include the lab’s established membrane-feeding or larval-feeding system. Do not change delivery method between replicates.

Before the main run, perform a small range-finding pilot with the vehicle and **non-targeting dsRNA (N)** to set delivery volume, concentration, and exposure time. Do not use the esterase arm in the unblinded pilot; that would leak treatment performance before the parameters are locked. The main-study dose is the lowest dose that gives defensible uptake without vehicle toxicity; record the selection rule before the main run.

Minimum delivery controls:

- untreated/unhandled arm;
- vehicle-only arm handled identically;
- non-targeting dsRNA arm at the same concentration and volume;
- dose recorded per mite or per arena;
- feeding/uptake verified by observation or a tracer where the lab has one.

If the lab cannot demonstrate uptake, the study is not interpretable.

## 7. Blinding and randomization

1. A person not involved in dosing or scoring generates the allocation list.
2. The allocation is generated once for all replicates; do not generate separate lists per replicate.
3. Master stocks and arena tubes are labelled with random codes, not arm names. If master stocks are shared across arenas, the custodian records the master-to-arena mapping.
4. The key is stored in a sealed file or with an independent custodian.
5. Dosing staff use only the coded labels.
6. Survival/phenotype scoring is performed by someone who does not know the key.
7. qPCR plate positions are randomized separately by the custodian; do not load samples in code order.
8. If commercial Norroa is visibly different from the aqueous test articles (colour, viscosity, foaming), the custodian prepares it and adds a formulation-only control if the formulation can be matched. If it cannot be blinded, analyse P as an unblinded positive control outside the primary blinded comparison.
9. qPCR for the vadescana target, if run, is analysed by an unblinded analyst only after the primary esterase comparison is locked.
10. The key is opened only after raw data are locked and the analysis script has been run once on coded data.

Use `randomization.py --reps 3 --longitudinal-per-arm L --destructive-per-timepoint D --bee-cages-per-arm 3` once for the whole study. The script allocates Cohort A, separate 48/72 h Cohort B arenas, qPCR plate positions, and bee cage codes. Do not generate independent per-replicate lists.

## 8. Sample size

The final number must come from a power calculation using the lab’s own pilot variance. The following is a planning example, not a result:

- Continuous knockdown effect, standardized difference ≈1.0, two-sided α=0.05, power=0.80: about 16–18 biological units per arm before attrition.
- Survival shift from 20% to 50%, two-sided α=0.05, power=0.80: about 36–40 mites per arm before attrition.
- Use at least three independent biological replicates, not three wells from one batch.
- Add 10–20% for loss and failed qPCR.
- Treat one individually housed mite as the experimental unit where possible. If mites are group-housed, the arena is the unit and individual mites are subsamples; the analysis must include an arena effect.
- Budget the total per replicate: `5 × (longitudinal-per-arm + 2 × destructive-per-timepoint)` mite arenas, plus `4 × bee-cages-per-arm` sentinel cages. A reproduction cohort, if funded, is a separate `5 × reproduction-per-arm` block. A 40-per-arm survival design plus 18 per timepoint is more than 1,100 mite arenas across three replicates; confirm the insectary can carry it before committing.

The script requires the three allocation counts; do not accept a default. Pass values from the power calculation. Do not choose the final n after seeing the treatment effect.

## 9. Procedure

Two primary cohorts per replicate:

- **Cohort A (longitudinal):** survival and feeding; never sampled for RNA.
- **Cohort B (destructive):** separate arenas, sampled at 48 h and 72 h for qPCR; not used for survival analysis after sampling.

A reproduction cohort is optional and must be separately funded and randomized. If it is run, use pre-laying/laying females as a distinct `reproduction` cohort; do not merge it into Cohort A. If it is not run, do not claim a reproduction effect.

### Day −1

- Prepare and QC dsRNA.
- Prepare coded tubes and allocation list for both cohorts.
- Label qPCR tubes and extraction plates by code.
- Confirm primers and reference genes are valid.

### Day 0

- Randomize mites to coded arenas in both cohorts.
- Dose according to the lab’s validated delivery method.
- Record start time, dose, temperature, humidity, and observer.
- Keep food/host material identical across arms.

### 24, 48, 72 hours

- Cohort A: score survival and any obvious phenotype without breaking the code.
- Cohort B: collect the pre-specified mites at 48 and 72 h for RNA extraction. The 48-h and 72-h cohorts are separate arenas; never sample the same arena twice. Collect all scheduled mites regardless of vital status, record status, and process within the same fixed time window. Do not collect only the sickest or healthiest.
- Snap-freeze or process according to the RNA protocol.
- Record any missing or escaped mites.

### Optional reproduction follow-up

- If funded, separate `reproduction` arenas are followed until the lab’s pre-specified offspring endpoint (typically beyond 72 h; set the duration before the run).
- Do not use the 72-h qPCR cohort or the survival cohort for reproduction claims.

### End of assay

- Score reproduction/offspring in Cohort A.
- Collect all remaining samples.
- Lock the raw data files, compute hashes, and record them with the custodian before unblinding.

## 10. qPCR

- Extract RNA from individual mites or pre-specified pools; keep the unit of analysis consistent.
- Treat with DNase.
- Include no-RT and no-template controls.
- Use validated primers for the esterase target and at least two stable reference genes.
- **Primer placement is mandatory:** both primers of the esterase qPCR pair must bind outside the 250-nt dsRNA trigger window (0-based CDS coordinates 12–262), ideally spanning an exon junction outside the trigger. Do not use any primer that anneals inside the delivered dsRNA; residual input RNA can otherwise prime extension and masquerade as template.
- Report primer efficiency; accept 90–110% for the primary analysis.
- Run technical duplicates; use the mean Cq for analysis.
- Report raw Cq, not only ΔΔCq.
- Normalize using the geometric mean of the two validated reference genes, and use efficiency-corrected relative quantities (Pfaffl) rather than assuming 100% efficiency. Report the formula and efficiency values.
- The lab designs and validates primers; primer sequences, coordinates, and efficiencies must be deposited before the run. The computational side can propose primer positions outside the trigger, but the lab must validate them.

## 11. Bee-cage sentinel arm

This is a safety signal, not a regulatory study.

- Three cages per arm **per biological replicate** (nine cages per arm total), with a pre-specified number of age-matched adult bees.
- Oral exposure via sucrose or the lab’s standard dosing route. The dose must be justified from measured or nominal exposure, not called “field-relevant”; no field formulation exists for this lead.
- Arms: untreated, vehicle, non-targeting dsRNA, esterase dsRNA. Vadescana is optional if legally available.
- Include an exposure-positive control if the lab permits one (e.g., a reference toxicant at a known active concentration) or a measurable ingestion tracer. Without either, a “no effect” result is uninterpretable.
- Monitor survival, feeding, and obvious behavior for 96 h.
- Use the same dsRNA lot as the mite study where possible; check dsRNA stability in the sucrose solution over the exposure period.
- Do not call this a colony-level safety study.

## 12. Analysis plan

Primary:

- Compare esterase vs non-targeting dsRNA on the efficiency-corrected target quantity at the pre-specified primary timepoint, analysed on the log scale (log relative quantity) for the linear model; the decision-rule thresholds are on the relative-quantity scale.
- Use a linear mixed model with arm as fixed effect and replicate as a fixed blocking factor (only three replicates; do not rely on a random-intercept variance estimate). If mites originate from multiple colonies, include colony as a fixed blocking factor or restrict to one colony. If group-housed with multiple RNA samples per arena, include arena as a random intercept; if one RNA pool equals one arena, do not include an unidentifiable arena term.
- Report effect size, 95% CI, and raw group means.
- Check reference-gene Cq invariance across arms before using the geometric mean; if a reference shifts with treatment, drop it and use the remaining validated reference.

Secondary:

- Survival: Kaplan–Meier curve and Cox model, with arena as cluster if group-housed; censor escaped mites at the time last observed.
- Reproduction/offspring: count model appropriate to the design; arena is the unit.
- Bee survival: separate descriptive and model-based analysis; do not pool with mite data.

Rules:

- Two-sided α=0.05 for the primary comparison.
- Pre-specify the primary timepoint (48 h or 72 h) before the run; the other timepoint is supportive.
- Apply Holm correction to the pre-specified secondary family; label all other analyses exploratory.
- Report all randomized units, including exclusions and the reason. Exclude only by pre-specified criteria.
- Non-amplifying qPCR results are reported as undetected, not silently dropped; failed extraction is a separate category.
- Pre-specify the undetected-Cq rule and LOD before Day 0. Define LOD from the lab’s standard curve; provisional planning value is Cq 38. Primary analysis uses a censored (Tobit) mixed model on the log scale or reports the proportion undetected by arm; a sensitivity analysis assigns the LOD and reports whether the conclusion changes. LOD imputation alone cannot satisfy the primary gate. Do not choose the rule after seeing the knockdown.
- Dead-mite RNA is processed identically and included in the primary extraction set; vital status at collection is recorded and tested as a sensitivity covariate. Do not silently exclude dead mites from the knockdown arm.
- A non-significant result is a result; do not “rescue” it with a subgroup.

## 13. Decision rule

Advance only if all of these are true:

1. **Knockdown:** at the pre-specified primary timepoint, esterase relative expression is ≤0.30 versus non-targeting dsRNA (≥70% knockdown), with a 95% CI excluding 0.70 and a two-sided p<0.05. The primary test is not Holm-adjusted; Holm applies only to the pre-specified secondary family.
2. **Replication:** the point estimate is in the same direction in at least two of three biological replicates, and no replicate has relative expression >1.0 (a clear opposite effect).
3. **Phenotype:** before Day 0, lock **one** primary phenotype hurdle: either ≥20 percentage-point absolute increase in mortality or ≥30% reduction in offspring versus non-targeting dsRNA, with a 95% CI excluding the null. The other phenotypes are secondary.
4. **Positive control:** vadescana or the matched positive control produces its pre-specified expected effect (define before the run: target knockdown, phenotype, or both). If it does not, the run is invalid, not negative.
5. **Bee sentinel:** no statistically credible increase in mortality versus vehicle, and the upper 95% confidence bound for the mortality difference is below 20 percentage points. If the upper bound crosses 20 points, report “inconclusive,” not “safe.” Exposure must be demonstrated by tracer or positive control.

If the target is knocked down but no phenotype reaches its hurdle, stop. If the phenotype appears without knockdown, treat the assay as failed and repeat before interpreting it.

## 14. Records and deviations

Keep:

- allocation list and sealed key;
- SHA-256 hashes of the allocation files, pre-specified protocol locks (primary timepoint, primary phenotype, primer coordinates/efficiencies, LOD rule), analysis script, and raw data; record them in a dated, append-only custodian log **on Day −1 before dosing** and again before unblinding;
- lot and QC records;
- raw Cq and amplification data;
- survival/phenotype sheets;
- protocol deviations and who approved them;
- analysis code and run log.

Any deviation that could affect blinding or dosing must be reported, not silently corrected.

## 15. Containment and waste

- Work in the lab’s approved contained insectary space.
- Treat field-collected mites as potentially carrying bee viruses or acaricide-resistance alleles; use the lab’s containment and disinfection rules.
- Autoclave or chemically inactivate dsRNA-dosed mites, dead bees, sucrose, membrane, and consumables per the lab’s biohazard protocol. **Do not autoclave chemical reference-toxicant waste**; segregate it for chemical hazardous-waste disposal.
- Do not release any treated or field-collected mite or bee.
- Record waste disposal in the study log.

## 16. Limitations

- One gene, one trigger, one lab system.
- A bench phenotype does not predict hive efficacy.
- Bee-cage survival is not colony safety.
- The assay cannot establish resistance management, environmental fate, or regulatory acceptability.
- A negative result does not prove the gene is non-essential; it may mean the trigger, dose, timing, or delivery failed.
