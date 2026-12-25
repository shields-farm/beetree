# Gemini 4 Carbon methods review v2 — Stage 2 protocol

**Model:** google/gemini-4-carbon
**Ran:** 2026-12-24 12:58:45 EST
**Usage:** {"completion_tokens": 4482, "completion_tokens_details": {"audio_tokens": 0, "image_tokens": 0, "reasoning_tokens": 0}, "cost": 0.20792, "cost_details": {"upstream_inference_completions_cost": 0.08964, "upstream_inference_cost": 0.20792, "upstream_inference_prompt_cost": 0.11828}, "is_byok": false, "prompt_tokens": 29570, "prompt_tokens_details": {"audio_tokens": 0, "cache_write_tokens": 0, "cached_tokens": 0, "video_tokens": 0}, "total_tokens": 34052}

## 1. Are the v1 objections fixed?

* **Missing `TARGET.md` hash source:** **Partially fixed.** `protocols/stage2-bench-assay/TARGET.md` now exists with sequence and SHA-256, and `PROTOCOL.md` (Section 4) points to it, though `protocols/stage2-bench-assay/README.md` ("Files") still omits `TARGET.md`.
* **Primer location trap & division-of-labour contradiction:** **Fixed.** `PROTOCOL.md` (Section 10) mandates at least one primer outside `0-based CDS coordinates 12–262` and aligns with `reports/stage2-bench-assay-plan.md` ("Division of labour").
* **Undefined dosing parameters:** **Partially fixed.** `PROTOCOL.md` (Section 6) adds a pre-study range-finding pilot, though using `esterase dsRNA` in the pilot introduces an unblinded preview risk.
* **Destructive sampling collision:** **Partially fixed.** `PROTOCOL.md` (Section 9) splits Cohort A (`longitudinal`) and Cohort B (`destructive`), but `randomization.py` was not updated to generate separate cohort allocations or 48 h vs 72 h sub-cohorts.
* **Mite life-stage underspecification:** **Fixed.** `PROTOCOL.md` (Section 5) separates phoretic adult females (knockdown/survival) from pre-laying/laying females (reproduction) and forbids silent stage mixing.
* **Formulation blinding leak (`P`):** **Partially fixed.** `PROTOCOL.md` (Section 7, item 8) handles unblindable commercial Norroa outside the primary blinded comparison, but `randomization.py` (line 14) still hard-codes `"P"` into the blinded code shuffle.
* **Master-stock vs arena-tube ambiguity:** **Partially fixed.** `PROTOCOL.md` (Section 7, item 3) states the custodian records master-to-arena mapping, but `randomization.py` still outputs no master-stock codes.
* **qPCR positive-control target leak:** **Fixed.** `PROTOCOL.md` (Section 7, item 9) defers vadescana target qPCR to an unblinded analyst after locking the primary comparison.
* **`randomization.py` flaws (plate layout, bee cages, per-replicate collision, `--per-arm` default):** **Partially fixed.** Single-run instruction (`PROTOCOL.md` Section 7) and required `--per-arm` (`randomization.py` line 26) are fixed; qPCR plate randomization and bee `cage_code` generation remain absent from `randomization.py`.
* **Missing untreated (`U`) and bee exposure controls:** **Fixed.** `PROTOCOL.md` adds `U` (Section 3) and a bee toxicant/tracer exposure control (Section 11).
* **Vadescana fallback in decision rule:** **Fixed.** `PROTOCOL.md` (Section 3; Section 13, item 4) allows a matched positive control.
* **Unit of analysis & LMM pseudoreplication / 3-replicate random effect:** **Partially fixed.** `PROTOCOL.md` (Sections 8, 12) makes `replicate` a fixed factor and `arena` a random intercept, but Section 12 omits `colony` blocking mentioned in Section 5.
* **Primary timepoint ambiguity, Pfaffl normalization, Holm correction, missing data:** **Partially fixed.** `PROTOCOL.md` (Sections 10, 12) fixes timepoint pre-specification, geometric mean + Pfaffl, Holm correction, and non-amplifying Cq rules, though `data-dictionary.md` ("qPCR") still has a structural row-per-reference schema mismatch.
* **Vague decision-rule hurdles:** **Partially fixed.** `PROTOCOL.md` (Section 13) locks knockdown (`≤0.30`, CI excluding `0.70`), directional replication, and phenotype examples, but leaves bee sentinel (item 5) and "strong opposite effect" (item 2) non-numeric.
* **Bee sentinel cage count, sucrose stability, "field-relevant" overreach:** **Partially fixed.** `PROTOCOL.md` (Section 11) and `reports/stage2-bench-assay-plan.md` are fixed (`3 cages × 3 reps = 9`), but `reports/stage1-5-report.md` ("What would falsify this decision") still says "field-relevant exposure."
* **Containment/waste & hash custody:** **Partially fixed.** Containment is fixed (`PROTOCOL.md` Section 15); custodian hash timing before unblinding is stated (`Section 14`), though no pre-dosing immutable log is specified for `key.csv`.

## 2. Executability

A competent lab can nearly run this, provided it writes study-specific addenda before Day −1, but structural gaps in randomization and cohort allocation remain.

**Must fix before funding (blocking gaps):**
* **Cohort/sub-cohort allocation gap in `randomization.py`:** `PROTOCOL.md` (Section 9) requires Cohort A (longitudinal, potentially split into phoretic survival and laying reproduction per Section 5) and Cohort B (destructive, split into 48 h and 72 h per Section 9), plus 9 bee cages per arm (`Section 11`) and randomized qPCR plates (`Section 7`, item 7). `protocols/stage2-bench-assay/randomization.py` (lines 38–46) generates only a single flat `arena_code` list with no `cohort`, `timepoint_h`, `master_tube`, or `cage_code` fields, contradicting `data-dictionary.md` ("allocation / dosing" and "bee sentinel").
* **Pilot unblinding/cherry-picking loop:** `PROTOCOL.md` (Section 6) instructs running a range-finding pilot with "vehicle and esterase dsRNA only" to pick a dose giving "defensible uptake without vehicle toxicity." Testing `esterase dsRNA` unblinded before the main run allows observing treatment survival/knockdown and tuning dose/exposure time to favor the hypothesis; uptake/toxicity calibration should use `vehicle` and `non-targeting dsRNA` (`N`), not `E`.
* **Data-dictionary qPCR schema conflict:** `protocols/stage2-bench-assay/data-dictionary.md` ("qPCR") defines `target_gene` and `reference_gene` ("one row per reference") on the same row alongside a single `cq` column, which cannot cleanly represent one target reaction and two separate reference reactions per sample without duplicating `target_gene` Cq values across rows.

**Lab can fill in:**
* Validated membrane or larval delivery mechanics, tracer choice, and range-finding concentrations (`PROTOCOL.md` Section 6).
* Primer sequences, exon-junction verification, efficiencies, and *Varroa* reference genes (`PROTOCOL.md` Section 10).
* Pilot variance ($\sigma^2$), ICC, final `--per-arm` sample size, pre-specified primary timepoint (48 h vs 72 h), reproduction follow-up duration, and positive-control hurdle (`PROTOCOL.md` Sections 8, 9, 12, 13).

## 3. Blinding and randomization

Blinding is still vulnerable to operational leaks during handling and dosing:

* **Untreated/unhandled (`U`) leak:** `PROTOCOL.md` (Section 3) defines `U` as "Untreated, unhandled," contradicting `reports/stage2-bench-assay-plan.md` ("Design": "No arm gets a different handling schedule"). Yet `randomization.py` (line 14) assigns `U` standard blinded `arena_code` labels alongside dosed arms. Dosing staff immediately know which coded arenas receive zero liquid/handling, unblinding 20% of the arenas (`U`) to anyone present or if arenas look physically distinct (e.g., dry vs wet feeders).
* **Unblinded `P` breaks `randomization.py`:** `PROTOCOL.md` (Section 7, item 8) allows running commercial Norroa (`P`) as an unblinded control if visibly distinct, or adding a formulation-only control (which would create a 6th arm). `randomization.py` hard-codes 5 arms (`ARMS = ("U", "V", "N", "E", "P")`, line 14); pulling `P` out or adding a 6th formulation control requires editing the code or manually stripping codes from `codes.csv`.
* **Master-stock leak:** If dosing staff pipette from 4–5 coded master stocks into multiple arenas (`PROTOCOL.md` Section 7, item 3), all arenas sharing a master stock are linked in the dosing record (`observer` / pipetting order). Any distinct phenotype or physical property (e.g., slight foaming of dsRNA vs pure buffer `V`) unblinds the entire block of arenas at once.
* **No scripted randomization for qPCR plates or bee cages:** `PROTOCOL.md` (Section 7, item 7; Section 11) relies on ad-hoc manual randomization by the custodian for qPCR wells and bee `cage_code`s, neither of which is implemented in `randomization.py`.

## 4. Controls, sample size, and unit of analysis

* **Controls:** Adding `U` (`PROTOCOL.md` Section 3) separates apparatus/handling stress (`V` vs `U`) from dsRNA pathway effects (`N` vs `V`). However, for commercial Norroa (`P`), unless a matched formulation-blank control is available (`Section 7`, item 8), `P` tests formulation + trigger combined and only proves the mites in that batch can respond to an active formulated RNAi product, not naked aqueous dsRNA uptake.
* **Sample-size honesty:** `PROTOCOL.md` (Section 8) is transparent that 16–18 units (knockdown) and 36–40 mites (survival) are planning examples, and removing the `--per-arm` default in `randomization.py` prevents mindless execution. However, the planning numbers do not explicitly multiply across the split cohorts (`Section 9`): 18 units at 48 h + 18 units at 72 h (Cohort B) + 40 phoretic survival mites + separate reproductive arenas (Cohort A) across 5 arms = ~380+ arenas/mites per replicate (>1,140 total), a major insectary load not highlighted in Section 8.
* **Unit of analysis & pseudoreplication:** Mostly resolved in `PROTOCOL.md` (Section 8, Section 12) by treating group-housed arenas as the cluster (`arena` random intercept in LMM, cluster in Cox, unit in reproduction counts) and `replicate` as a fixed effect. Two gaps remain:
  1. **Colony blocking dropped in model:** `PROTOCOL.md` (Section 5) requires recording host `colony` as a blocking factor if mites are pooled across colonies, but neither `data-dictionary.md` nor the LMM/Cox specification in `PROTOCOL.md` (Section 12) includes `colony`.
  2. **Pooling vs individual mismatch:** `PROTOCOL.md` (Section 10) permits RNA extraction from "individual mites or pre-specified pools." If group-housed arenas are extracted as 1 pool per arena, `arena` has 1 observation and an `(1|arena)` random intercept in `Section 12` is unidentifiable/redundant.

## 5. Endpoints, qPCR, and decision rule

* **Primer placement:** `PROTOCOL.md` (Section 10) requires "at least one primer" outside `12–262`. While reverse transcription of a 250-nt blunt duplex cannot prime amplification outside `12–262`, having one primer inside the trigger still allows linear primer extension on high-copy residual input dsRNA strands during PCR cycles, consuming primer/dNTPs or forming chimeric artifacts; placing **both** primers outside `12–262` on the 798-nt CDS (`265 aa`, `reports/stage1-5-report.md`) is cleaner and completely feasible downstream of position 262.
* **Normalization:** `PROTOCOL.md` (Section 10) specifies Pfaffl efficiency correction with the geometric mean of $\ge 2$ reference genes, but `data-dictionary.md` ("Analysis fields") still includes `delta_cq` and `delta_delta_cq` defined unweighted (`target Cq − geometric mean of reference Cqs`), creating formula confusion if an analyst exponentiates `delta_delta_cq` directly instead of computing gene-specific $E^{\Delta\text{Cq}}$. Furthermore, `PROTOCOL.md` does not specify checking that reference gene Cq is invariant across arms (`E` vs `N`).
* **Timing & Cohort separation:** Cohort A vs B (`PROTOCOL.md` Section 9) eliminates censoring survival by RNA sacrifice. However, within Cohort B, `Section 9` says "collect the pre-specified mites at 48 and 72 h" without forbidding collecting 48-h and 72-h mites from the *same* group-housed arena (disturbing the remaining 72-h mites at 48 h); 48-h and 72-h destructive arenas must be separate arenas randomized at Day 0.
* **Missing-data handling:** `PROTOCOL.md` (Section 12) distinguishes "undetected" Cq from "failed extraction," but gives no quantitative rule for analyzing "undetected" target Cq in the linear mixed model (e.g., dropping undetected esterase samples biases knockdown *downward* if extreme knockdown pushes transcript below LOD, whereas imputing Cq = 40 inflates variance/effect artificially). Also, dead mites in Cohort B at 48/72 h degrade RNA—`Section 9` does not specify whether only live mites are extracted (survivorship bias if `E` kills fastest responders).
* **Falsifiability of decision rule (`PROTOCOL.md` Section 13):**
  * **Holm contradiction (Item 1):** Item 1 requires "a Holm-adjusted p<0.05" for the primary knockdown test, contradicting `Section 12` ("Two-sided α=0.05 for the primary comparison... Apply Holm correction to the pre-specified secondary family").
  * **Ambiguous CI rule (Item 1):** "relative expression is ≤0.30... with a 95% CI excluding 0.70" allows advancing with point estimate 0.30 and upper 95% CI bound 0.69 (only 31% guaranteed knockdown), which is permissive but mathematically falsifiable once scale (log-ratio vs linear) is fixed.
  * **Subjective clause (Item 2):** "no replicate showing a strong opposite effect" is undefined ("strong" is subjective; e.g., >1.0 vs >1.25).
  * **Unlocked examples (Item 3):** Uses "e.g., ≥20 percentage-point..."—must be locked before Day 0, not left as examples.
  * **Undefined bee threshold (Item 5):** "no mortality or feeding signal" lacks a numeric non-inferiority margin or toxicity ceiling; at $n=9$ cages/arm, relying on $p>0.05$ equates low power with safety.

## 6. Bee sentinel arm

* **Credibility:** Credible only for its bounded purpose—detecting catastrophic, acute (≤96 h) oral toxicity in caged adult workers (`PROTOCOL.md` Section 11). Scaling to 9 cages per arm across 3 replicates fixes the worst v1 sample-size flaw, and checking dsRNA stability in sucrose prevents false negatives from degraded input.
* **What it cannot claim:** Colony-level safety (`PROTOCOL.md` Sections 11, 16), brood/larval or queen toxicity, chronic/delayed RNAi mortality (>96 h after protein depletion), sublethal behavioral/foraging impairment, or safety of any future hive formulation.
* **Does the exposure control solve "no effect = no exposure"?** Only partially (`PROTOCOL.md` Section 11).
  * A **separate reference-toxicant arm** (e.g., dimethoate) proves the cage feeder design and bee batch *can* ingest sucrose and die in separate cages, but does **not** prove bees in the `E` cages consumed `E` if `E` causes gustatory deterrence/repellency (though the `feeding` score in `data-dictionary.md`, if gravimetrically measured rather than ordinal, helps catch non-feeding).
  * An **ingestion tracer** co-mixed into all arms directly proves consumption in `E` cages, *unless* only bulk cage disappearance (evaporation/spillage) is scored without an evaporation-control cage or gut-tracer check. Requiring gravimetric/volumetric sucrose consumption alongside an evaporation blank is needed to make feeding verification airtight.

## 7. Safety, scope, and records

* **Contained bench scope:** Strictly maintained across `PROTOCOL.md` (Header, Sections 1, 15, 16), `TARGET.md`, `README.md`, and `BRIEF.md`.
* **Remaining overreach:** One residual phrase in `reports/stage1-5-report.md` ("What would falsify this decision", bullet 3): *"Bee mortality or fecundity effects appear at field-relevant exposure."* This conflicts with `PROTOCOL.md` (Section 11), which rightly forbids the term "field-relevant."
* **Biosafety gaps:** `PROTOCOL.md` (Section 15) appropriately covers insectary containment, viral/resistance-allele risk from field mites, autoclaving/chemical inactivation of dosed mites, bees, sucrose, and consumables, and waste logging. Minor gap: if a toxicant positive control is used in `Section 11`, chemical hazardous-waste disposal (distinct from autoclaving biohazards, as autoclaving volatile toxicants is unsafe) is not noted.
* **Custody/hash gaps:** `PROTOCOL.md` (Section 14) requires recording SHA-256 hashes of the key and raw data with the custodian *before* unblinding, and `randomization.py` (line 56) prints SHA-256 digests on creation. However, `Section 7` and `Section 14` do not require recording the `codes.csv` and `key.csv` SHA-256 hashes in a dated, append-only log **at Day −1 before dosing starts**—without a Day −1 timestamped hash, a compromised custodian could regenerate the allocation prior to unblinding.

## 8. Cheapest change that most improves rigor

**In `protocols/stage2-bench-assay/PROTOCOL.md` Section 6 ("Delivery"), replace `esterase dsRNA` with `non-targeting dsRNA (N)` in the pre-study range-finding pilot.**
* **Why it matters:** Costs $0 (since `N` is already synthesized for the main study) and closes an unblinded pre-testing loophole where staff observe `esterase dsRNA` toxicity/uptake before locking the main-study dose, exposure window, primary timepoint (48 h vs 72 h), and sample size.

## 9. Verdict

**WEAK**

Revision v2 fixes most v1 fatal flaws—adding `TARGET.md`, separating destructive RNA cohorts from longitudinal survival/reproduction arenas, placing qPCR primers outside the dsRNA trigger, adopting Pfaffl normalization, adding an untreated arm and bee exposure check, and specifying containment. However, three structural issues block clean execution without guesswork or bias: (1) `PROTOCOL.md` Section 6 runs the unblinded pilot with `esterase dsRNA`, leaking treatment behavior before parameters are locked; (2) `randomization.py` generates a flat 5-arm arena list that cannot allocate separate A/B cohorts, 48/72-h destructive sub-cohorts, bee cages, or unblinded `P`; and (3) `PROTOCOL.md` Sections 12–13 leave undetected-Cq imputation, dead-mite RNA sampling bias, and numeric bee-safety margins undefined. Fix these and lock lab-specific parameters to reach SUPPORT.
