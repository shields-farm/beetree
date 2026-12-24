# Gemini 4 Carbon methods review — Stage 2 protocol

**Model:** google/gemini-4-carbon
**Ran:** 2026-12-24 12:56:08 EST
**Usage:** {"completion_tokens": 3941, "completion_tokens_details": {"audio_tokens": 0, "image_tokens": 0, "reasoning_tokens": 0}, "cost": 0.171056, "cost_details": {"upstream_inference_completions_cost": 0.07882, "upstream_inference_cost": 0.171056, "upstream_inference_prompt_cost": 0.092236}, "is_byok": false, "prompt_tokens": 23059, "prompt_tokens_details": {"audio_tokens": 0, "cache_write_tokens": 0, "cached_tokens": 0, "video_tokens": 0}, "total_tokens": 27000}

## 1. Executability

A competent lab cannot execute this protocol without guessing or halting to write sub-protocols.

**Must fix before funding (blocking gaps/ambiguities):**
* **Missing sequence hash source:** `protocols/stage2-bench-assay/PROTOCOL.md` (Section 4) instructs the lab to verify the exact sequence and SHA-256 in `TARGET.md`, which is missing from the package and absent from `protocols/stage2-bench-assay/README.md`.
* **Primer location trap:** `protocols/stage2-bench-assay/PROTOCOL.md` (Section 10) leaves primer design to the lab without forbidding primers inside the 250-nt dsRNA trigger window (`start 12..262`). Primers overlapping the dsRNA will amplify residual delivered dsRNA via reverse transcription (which a no-RT control will not catch if T7 DNA is digested), faking high expression/failed knockdown. Furthermore, `reports/stage2-bench-assay-plan.md` ("Division of labour") contradicts `PROTOCOL.md` (Section 10) by claiming the computational side provides the primers.
* **Undefined dosing parameters:** Neither concentration, volume, nor exposure duration for dsRNA feeding is specified in `protocols/stage2-bench-assay/PROTOCOL.md` (Section 6) or `data-dictionary.md` (`dose_ng`, `dose_volume_uL`). 
* **Destructive sampling collision:** `protocols/stage2-bench-assay/PROTOCOL.md` (Section 9) mandates sacrificing "pre-specified mites" at 48 h and 72 h for RNA while simultaneously tracking survival, eggs, and motile offspring to "End of assay" (`PROTOCOL.md` Section 9, Section 12). It does not specify separate cohorts or arena-level splitting rules.
* **Mite life-stage underspecification:** `protocols/stage2-bench-assay/PROTOCOL.md` (Section 5) specifies only "Adult *V. destructor*." Phoretic, pre-laying, and male mites have different expression profiles (`results/expression-replicates-summary.tsv`: male mean CPM 69.4 vs pre-laying 147.0) and reproductive capacities (phoretic mites on membranes will not lay eggs).

**Lab can fill in:**
* Specific T7 synthesis/purification kits, RNA extraction kits, DNase reagents (`PROTOCOL.md` Sections 4, 10).
* Standard insectary temperature/humidity and validated membrane or larval feeding mechanics (`PROTOCOL.md` Sections 5, 6, 9).
* Validated *Varroa* reference genes (`PROTOCOL.md` Section 10).

## 2. Blinding and randomization

Blinding will likely fail in practice due to physical and procedural leaks.

* **Formulation leak:** `protocols/stage2-bench-assay/PROTOCOL.md` (Section 3) uses "Vadescana/Norroa, legally sourced." If sourced as a commercial formulated product (typically a sucrose/syrup hive formulation — UNCERTAIN exact commercial viscosity/color) while `V`, `N`, and `E` are aqueous buffer/T7 preps (`PROTOCOL.md` Section 4), `P` will unblind dosing staff immediately by viscosity, color, or foaming.
* **Master-stock vs. arena-tube ambiguity:** `protocols/stage2-bench-assay/randomization.py` (lines 42–48) generates 80 unique `arena_code` labels per replicate (`--per-arm 20` × 4 arms). `PROTOCOL.md` (Section 7, item 2) says "Tubes are labelled with random codes." Either the third party must aliquot 240 separate micro-tubes (unrealistic and unstated), or 4 master tubes are coded, which breaks `randomization.py` because it provides no master-tube mapping.
* **qPCR positive-control target leak:** To verify that vadescana (`P`) "performs as expected" (`PROTOCOL.md` Section 13, item 4) at the transcript level, the lab would have to run calmodulin primers (vadescana's target — UNCERTAIN if lab measures vadescana mRNA or only phenotype, as `PROTOCOL.md` Section 10 omits vadescana primers). If qPCR is run on vadescana's target, `P` unblinds the analyst before key opening (`PROTOCOL.md` Section 7, item 6).
* **`randomization.py` design flaws:**
  * Does not randomize qPCR plate positions (`PROTOCOL.md` Section 7, item 6), inviting plate-edge/row effects if loaded sequentially (`R1-0001` to `R1-0080`).
  * Generates no `cage_code` list for the bee sentinel arm (`data-dictionary.md`, "bee sentinel"), leaving bee blinding unimplemented.
  * Calling `randomization.py` once per replicate (`PROTOCOL.md` Section 7: "Do not reuse a list across replicates") with default `--reps 3` resets `counter` and produces colliding `R1-0001` codes unless run once for all replicates or edited.
* **Custodian & key rules:** Yes, `PROTOCOL.md` (Section 7, items 1, 3, 7) specifies an independent custodian/non-scoring generator and permits opening only after raw data are locked/hashed (`Section 9`) and the analysis script has run once on coded data.

## 3. Controls

* **Adequacy of V, N, P:** `V` (handling/vehicle) and `N` (exogenous dsRNA process/pathway saturation) are appropriate negative controls (`PROTOCOL.md` Section 3). `P` (vadescana) is only adequate if matched in physical vehicle, concentration, and delivery route to `E`. If `P` is a formulated commercial syrup and `E` is naked dsRNA in water, `P` is confounded by formulation excipients.
* **Missing Controls:**
  1. **Untreated / handling-only control:** Note that `reports/stage2-bench-assay-plan.md` ("Arms") lists "Untreated / vehicle" together, whereas `PROTOCOL.md` (Section 3) has only `V` (Vehicle). Without an un-dosed/un-fed handling baseline, high mortality in `V` cannot distinguish delivery-apparatus toxicity from mite batch failure.
  2. **Bee sentinel positive toxicant control** (e.g., dimethoate) in `PROTOCOL.md` (Section 11): Without a toxic standard, 0% bee mortality cannot distinguish "dsRNA is safe" from "bees did not ingest the dose" (especially if sucrose evaporation or feeder clogging occurs).
* **Vadescana fallback interpretability:** `PROTOCOL.md` (Section 13, item 4) hard-codes vadescana performance into the advance rule with no fallback, contradicting `reports/stage2-bench-assay-plan.md` ("Arms"), which allows "a legally sourced, independently characterized positive control." If an alternative dsRNA positive control (matched in naked T7 synthesis and buffer) is used, the assay remains interpretable—and arguably cleaner than commercial formulated Norroa—provided its expected phenotype timeframe matches 72 h.

## 4. Sample size and power

* **Honesty & unsupported assumptions:** `protocols/stage2-bench-assay/PROTOCOL.md` (Section 8) honestly labels its numbers as planning examples, not results. However, assuming a baseline 72-h control mortality of 20% and an acute shift to 50% for an uncharacterized esterase/Iah1-like enzyme (`PROTOCOL.md` Section 8) is biologically unsupported; RNAi phenotypes in mites can be sublethal or delayed past 72 h. Moreover, `randomization.py` defaults to `--per-arm 20` (line 26), which underpowers the survival example (`36–40 mites per arm`, `PROTOCOL.md` Section 8) if used naively.
* **What the lab must compute before dosing:** Pilot within-replicate and between-replicate variance ($\sigma^2$) for ΔCq in their specific delivery system, baseline 72-h arena mortality, uptake failure rate, and cluster/intraclass correlation (ICC) if multiple mites share an arena (`PROTOCOL.md` Section 8).
* **Unit of analysis:** Unclear and internally inconsistent. `PROTOCOL.md` (Section 6) allows dosing "per mite or per arena"; `Section 10` allows extracting RNA from "individual mites or pre-specified pools"; `Section 8` switches between "16–18 biological units" (knockdown) and "36–40 mites" (survival). If an arena houses 5 mites and RNA is pooled per arena, 40 mites = 8 arenas, leaving the assay underpowered after destructive sampling at 48 h and 72 h.

## 5. Endpoints and analysis

* **Primary/secondary endpoints & timing:** Knockdown at 48–72 h (`PROTOCOL.md` Sections 9, 12) is standard, but `PROTOCOL.md` fails to designate whether 48 h, 72 h, or pooled timepoints is the primary test—creating a hidden researcher degree of freedom. Measuring `offspring` ("motile offspring", `data-dictionary.md`) within a 72-h window (`PROTOCOL.md` Section 9) is biologically impossible if starting from newly introduced mites, or requires an undefined extended "End of assay" duration.
* **qPCR normalization flaws:** `data-dictionary.md` ("qPCR" and "Analysis fields") specifies "one row per reference" gene, defines `delta_cq` as `target Cq − reference Cq` (singular, ignoring how the "at least two stable reference genes" in `PROTOCOL.md` Section 10 are combined, e.g., geometric mean), and uses `2^−ΔΔCq`, which assumes 100% primer efficiency despite accepting `90–110%` (`PROTOCOL.md` Section 10) instead of efficiency-corrected Pfaffl quantities.
* **Pseudoreplication risk:** High. In `PROTOCOL.md` (Section 12), the primary LMM includes only `replicate` as a random effect (`target ΔCq ~ arm + (1|replicate)`). If multiple mites share a feeding `arena_code` (`data-dictionary.md` has both `arena_code` and `mite_id`) or originate from multiple host colonies (`PROTOCOL.md` Section 5), omitting `(1|arena_code)` and `(1|colony)` treats subsamples as independent biological units. Also, with only 3 levels (`replicate` = 1..3), random-intercept variance estimation in an LMM frequently hits singular-fit boundaries.
* **Multiple comparisons & missing data:** `PROTOCOL.md` (Section 12) says "Correct for multiple secondary endpoints" without naming the method (e.g., Holm, Benjamini–Hochberg) or defining the family of tests (48 h vs 72 h, survival vs feeding vs eggs vs offspring). Missing/escaped mites are recorded (`PROTOCOL.md` Section 9), and `excluded` is flagged (`data-dictionary.md`), but censor rules for Cox/logistic models and handling of non-amplifying Cq values (undetected vs failed extraction) are omitted.
* **Falsifiability of decision rule:** Partially compromised by vagueness. `PROTOCOL.md` (Section 13) requires:
  * Item 1: "pre-specified, statistically credible knockdown" — no numeric threshold is locked in `PROTOCOL.md` (unlike `reports/stage1-5-report.md` Section "Stage 1.5 decision", which suggests `≥70%` as an example).
  * Item 2: "replicates in at least two of three biological replicates" — undefined whether this means $p<0.05$ within each replicate (severely underpowered) or directional/point-estimate threshold.
  * Item 3: "mite phenotype is measurable" — contradicted by rule `Section 12` ("label them exploratory"). Advancing on any "exploratory" secondary phenotype invites post-hoc cherry-picking unless a hurdle is locked.
  * Item 4: "vadescana positive control performs as expected" — "expected" is never quantitatively defined (mRNA knockdown of vadescana's own target vs survival drop at 72 h).

## 6. Bee sentinel arm

* **Credibility for stated purpose:** Weak, even as a coarse acute toxicity screen (`PROTOCOL.md` Section 11). Three cages per arm (`n=3` per replicate, or `n=3` total—`PROTOCOL.md` Section 11 is ambiguous whether the 3 cages are repeated across the 3 biological replicates or run once) has negligible statistical power to detect moderate mortality (e.g., 10–20% excess death).
* **What it cannot claim:** As `PROTOCOL.md` (Sections 11, 15) rightly bounds, it cannot claim colony-level safety, larval/brood safety, queen fecundity safety, sublethal foraging/navigation safety, or chronic (>96 h) RNAi toxicity (protein turnover lag often exceeds 96 h).
* **Design gaps making "no bee effect" misleading:**
  1. **Unlinked dose:** `reports/stage2-bench-assay-plan.md` ("Endpoints") specifies a "field-relevant dose," which does not exist yet for an unformulated Stage 2 lead, while `PROTOCOL.md` (Section 11) specifies no dose at all. Testing an arbitrarily low μg/mL sucrose concentration guarantees a clean result.
  2. **Group-feeding variance & degradation:** Oral group feeding in cages (`PROTOCOL.md` Section 11) does not guarantee uniform per-bee ingestion via trophallaxis, nor does it check dsRNA stability in sucrose solution over 96 h.
  3. **No toxicant positive control:** Cannot prove exposure occurred.
  4. **Undefined "no mortality or feeding signal":** `PROTOCOL.md` (Section 13, item 5) gives no statistical or numeric threshold; using $p > 0.05$ with `n=3` cages converts high Type II error into a false "pass."

## 7. Safety and scope boundaries

* **Contained bench work:** Yes. `protocols/stage2-bench-assay/PROTOCOL.md` (Header, Sections 1, 11, 15), `README.md`, `reports/stage2-bench-assay-plan.md`, and `BRIEF.md` consistently restrict work to contained lab assays and forbid hive/field release.
* **Statements readable as field/regulatory claims:** Minor wording slip in `reports/stage2-bench-assay-plan.md` ("Endpoints — Bee safety arm") and `reports/stage1-5-report.md` ("What would falsify this decision") referring to "field-relevant dose" / "field-relevant exposure." In a Stage 2 bench target screen with no hive formulation or application rate, claiming a dose is "field-relevant" overstates translational calibration.
* **Biosafety & data-integrity gaps:**
  * **Biosafety:** `PROTOCOL.md` omits containment and waste-disposal procedures—specifically autoclaving/bleaching dsRNA-dosed mites, dead/surviving cage bees, and sucrose/membrane waste, and preventing escape of field-sourced mites carrying bee viruses (e.g., DWV) or acaricide-resistant alleles (`PROTOCOL.md` Section 5).
  * **Data integrity:** `PROTOCOL.md` (Section 9) requires computing file hashes before unblinding, and `randomization.py` (line 59) prints SHA-256 to stdout, but neither `PROTOCOL.md` nor `README.md` specifies an immutable timestamped custody log (e.g., committing the `key.csv` SHA-256 hash and raw-data SHA-256 hash to the repo or custodian ledger *before* `key.csv` is transmitted).

## 8. Cheapest change that most improves rigor

**Edit `protocols/stage2-bench-assay/PROTOCOL.md` Section 10 ("qPCR") and Section 9 ("Procedure")** to require that: (a) qPCR primers for the esterase transcript must bind strictly **outside** the 250-nt dsRNA trigger window (`0-based CDS coordinates 12..262`), and (b) separate, pre-designated arena cohorts are randomized at Day 0 for destructive 48/72-h RNA extraction versus undisturbed survival/reproduction tracking.
* **Why it matters:** Costs $0 in extra reagents if planned before ordering primers and tubes, eliminates false-negative knockdown caused by reverse-transcribing residual delivered dsRNA, and prevents destructive RNA sampling from censoring and biasing the survival/phenotype cohort.

## 9. Verdict

**WEAK**

The package demonstrates strong epistemic restraint and honest scope boundaries, refusing field or regulatory overreach. However, `protocols/stage2-bench-assay/PROTOCOL.md` is a framework, not an executable SOP. Before dosing, it requires critical fixes: supplying the missing `TARGET.md` hash file, restricting qPCR primers outside the 250-nt dsRNA window to avoid amplifying input trigger, separating destructive RNA-sampling cohorts from longitudinal survival/reproduction arenas, resolving how commercial vadescana can be blinded against aqueous T7 dsRNA, fixing arena-vs-mite pseudoreplication in the linear mixed model, and locking quantitative thresholds in the Section 13 go/no-go rule (including what positive-control check applies to vadescana). Once these structural gaps and lab-specific dosing/power parameters are locked, the protocol will be ready to execute.
