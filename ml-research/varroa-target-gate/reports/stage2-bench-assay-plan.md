# Stage 2 bench-assay plan (draft)

**Status:** planning document, not executed. No claim here has been tested in mites or bees.

This is the minimum credible bench test for the esterase 250-nt lead. It is deliberately small and blinded. The goal is not to prove a product works. The goal is to decide whether this target deserves more money.

## Question

Does the locked esterase dsRNA reduce its intended Varroa transcript and produce a measurable mite phenotype, without an obvious bee safety signal?

## Arms

| Arms | Purpose |
|---|---|
| Untreated / unhandled | Baseline |
| Vehicle | Handling and delivery control |
| Non-targeting dsRNA (e.g. GFP) | Controls for dsRNA itself and delivery stress |
| Esterase dsRNA | The test article |
| Vadescana / Norroa, or a matched positive control | Confirms the assay can detect a known active RNAi trigger |

If vadescana cannot be legally obtained, use a legally sourced, independently characterized positive control and say so. The reconstructed sequence in this repository is not a substitute for the registered product.

## What the lab needs

The lab-facing version with procedure, randomization code, data dictionary, and analysis rules is `protocols/stage2-bench-assay/PROTOCOL.md`. The summary below is the lay version.

- A mite source: lab-reared or field-collected *Varroa destructor*, acclimated and randomized.
- A validated delivery method: artificial membrane feeding, feeding on bee larvae, or another method the lab has already calibrated. Delivery is the main technical failure point.
- dsRNA synthesis and QC: T7 in-vitro transcription or commercial synthesis; gel/nanodrop confirmation; sequence verification of the template.
- RT-qPCR: validated primers for the esterase target and stable reference genes; primer efficiency reported.
- Insectary and bee-cage capability for the safety arm.
- A statistician or pre-written power calculation before the first mite is dosed.
- A blinded randomization key held by someone who does not score the assay.

## Design

- At least **three independent biological replicates**, each with its own mite batch. Use one locked dsRNA lot per arm across all replicates; do not change lot between replicates.
- Within each replicate, mites are randomized to arms; the scorer does not know the arm labels.
- Tubes are coded by a third party. The code is opened only after raw survival and qPCR data are locked.
- U is the explicit unhandled baseline; all dosed arms get identical handling. If delivery requires handling, V/N/E/P are handled the same way.
- Record every deviation; do not silently drop wells.

The exact number of mites per arm should come from a power calculation for the primary phenotype, not from convenience. The calculation and assumed effect size must be committed before the run.

## Endpoints

**Primary:**
- Target transcript knockdown by RT-qPCR at 48–72 h, relative to the non-targeting dsRNA arm.

**Secondary:**
- Mite survival.
- Feeding or body condition.
- Egg-laying / offspring production, if the assay can follow reproduction.
- Behavioral or attachment changes, if observed.

**Bee safety arm:**
- Cage bees exposed to the same dsRNA at a dose justified from measured or nominal exposure; do not call it “field-relevant,” because no field formulation exists for this lead.
- Survival, feeding, and obvious behavioral abnormalities over the observation window.
- This is a sentinel assay, not a full regulatory safety study.

## Pre-registered decision rule

Advance only if all of these are true:

1. The esterase arm shows a pre-specified, statistically credible knockdown versus the non-targeting control.
2. The effect is replicated in at least two of three biological replicates.
3. There is a measurable mite phenotype consistent with the target, not just a qPCR number.
4. The vadescana positive control behaves as expected in the same run.
5. No bee mortality or feeding signal appears at the tested dose.

If the target is knocked down but nothing happens to the mite, the target is probably not useful. If the mite phenotype appears without target knockdown, the result is suspect. Neither outcome justifies field work.

## What this does not answer

- Hive-level efficacy.
- Resistance management.
- Colony-level safety.
- Environmental fate.
- Regulatory acceptability.
- Whether a different trigger in the same gene would work better.

## Deliverables from the lab

- Randomization code and unblinding record.
- Raw Cq values and amplification curves.
- Survival and phenotype data by coded arm.
- dsRNA batch and QC records.
- Negative and positive control results.
- A short report that states the result even if it is negative.

## Division of labour

The computational side can provide the locked sequence, candidate qPCR primer positions outside the dsRNA trigger, analysis code, randomization scheme, and decision rule. The lab must validate primers, provide the mites, delivery method, qPCR, insectary, and bee cages. Neither side should interpret the result alone.
