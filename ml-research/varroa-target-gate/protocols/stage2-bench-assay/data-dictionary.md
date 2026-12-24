# Data dictionary — Stage 2 bench assay

Keep one row per experimental unit where possible. Code all arm labels until the analysis is locked.

## allocation / dosing

| field | type | notes |
|---|---|---|
| replicate | integer | independent biological replicate; 1..3 |
| cohort | string | `longitudinal` or `destructive` |
| colony | string | source colony; blocking factor if >1 |
| life_stage | string | phoretic / pre-laying / laying / post-laying |
| arena_code | string | blinded code, e.g. `R1-0007` |
| plate_position | integer | custodian-randomized qPCR plate position; blank for non-qPCR samples |
| arm | string | `U`, `V`, `N`, `E`, `P` — custodian key only |
| dose_ng | numeric | dsRNA mass delivered per mite or arena |
| dose_volume_uL | numeric | delivery volume |
| dose_time | ISO datetime | local time with timezone |
| observer | string | initials; not the scorer if possible |

## survival / phenotype

| field | type | notes |
|---|---|---|
| arena_code | string | blinded code |
| timepoint_h | numeric | 0, 24, 48, 72, and pre-specified reproduction follow-up |
| alive | integer | count alive at timepoint |
| total | integer | mites present at start of that arena/timepoint |
| escaped | integer | count missing/escaped; censor at last observed time |
| feeding_ml | numeric | gravimetric/volumetric consumption, not only an ordinal score |
| feeding_score | ordinal | lab-defined; secondary only |
| eggs | integer | cumulative or timepoint-specific; state which |
| offspring | integer | motile offspring, if counted |
| notes | text | deviations, escapes, damage |

## qPCR

| field | type | notes |
|---|---|---|
| arena_code | string | blinded code |
| mite_id | string | individual or pool ID |
| timepoint_h | numeric | 48 or 72 |
| vital_status | string | alive/dead at collection; required |
| gene | string | measured gene |
| gene_role | string | `target` or `reference` |
| cq | numeric | mean of technical duplicates for that reaction |
| primer_efficiency | numeric | 0.90–1.10 accepted for primary analysis |
| no_rt | 0/1 | no-reverse-transcriptase control |
| no_template | 0/1 | NTC |

One row per reaction. A sample therefore has one target row and two reference rows; do not duplicate the target Cq across reference rows.

## bee sentinel

| field | type | notes |
|---|---|---|
| cage_code | string | blinded code |
| replicate | integer | independent biological replicate |
| arm | string | custodian key only |
| bees_start | integer | age-matched adults |
| timepoint_h | numeric | 0, 24, 48, 72, 96 |
| alive | integer | count alive |
| feeding_ml | numeric | gravimetric/volumetric consumption; include evaporation blank |
| feeding | ordinal | secondary, lab-defined |
| notes | text | behavior/deviation |

## Analysis fields (derived, not raw)

| field | type | notes |
|---|---|---|
| delta_cq | numeric | target Cq − geometric mean of reference Cqs |
| delta_delta_cq | numeric | relative to non-targeting arm within replicate |
| relative_expression | numeric | efficiency-corrected relative quantity; report formula |
| excluded | 0/1 | reason must be recorded before unblinding |
