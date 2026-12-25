# varroa-v4-stage1 — Stage 1 evidence report

**One-line decision:** 0 accessions across 2 candidate genes advance to Stage 2 as a whole-CDS design; 7 HOLD, 0 REJECT. The 7 accessions are 2 loci, not 7 independent targets. Under a stricter trigger screen requiring duplex-clean 21-mers and no exact 16-mer seed/cleavage match, only an esterase 250-nt design family survives; GST-kappa does not. Neither is a Stage-2 pass.

This is a computational kill filter, not a target validation. It can only reject or prioritize; it cannot show safety, selectivity, or function.

## Gate table

| Accession | Domain | Expression (parasitic max) | Orthology | dsRNA 21-mer | Gate |
|---|---|---|---|---|---|
| XP_022651582.1 | yes (GST kappa) | 55.3 CPM / p93 (pre-laying mites) | Vjac locus yes (strict yes); bee no | 0 exact / 2 1mm (dsrna-offtarget-rna.tsv) | **HOLD** |
| XP_022651583.1 | yes (GST kappa) | 55.3 CPM / p93 (pre-laying mites) | Vjac locus yes (strict no); bee no | 0 exact / 2 1mm (dsrna-offtarget-rna.tsv) | **HOLD** |
| XP_022651584.1 | yes (GST kappa) | 55.3 CPM / p93 (pre-laying mites) | Vjac locus yes (strict no); bee no | 0 exact / 2 1mm (dsrna-offtarget-rna.tsv) | **HOLD** |
| XP_022655372.1 | yes (PANTHER:PTHR14209 ISOAMYL ACETATE-HYDROLYZING ESTERASE 1) | 147.0 CPM / p97 (pre-laying mites) | Vjac locus yes (strict yes); bee no | 0 exact / 1 1mm (dsrna-offtarget-rna.tsv) | **HOLD** |
| XP_022655373.1 | yes (PANTHER:PTHR14209 ISOAMYL ACETATE-HYDROLYZING ESTERASE 1) | 147.0 CPM / p97 (pre-laying mites) | Vjac locus yes (strict no); bee no | 0 exact / 1 1mm (dsrna-offtarget-rna.tsv) | **HOLD** |
| XP_086838354.1 | yes (GST kappa) | 55.3 CPM / p93 (pre-laying mites) | Vjac locus yes (strict no); bee no | 0 exact / 2 1mm (dsrna-offtarget-rna.tsv) | **HOLD** |
| XP_086840075.1 | yes (PANTHER:PTHR14209 ISOAMYL ACETATE-HYDROLYZING ESTERASE 1) | 147.0 CPM / p97 (pre-laying mites) | Vjac locus yes (strict no); bee no | 0 exact / 1 1mm (dsrna-offtarget-rna.tsv) | **HOLD** |

## Independent Carbon red team

`google/gemini-4-carbon` rated the pre-fix packet **WEAK**. Three objections were correct and are reflected here: (1) the seven accessions are two genomic loci, not seven independent targets; (2) five of seven accessions are not strict same-accession reciprocal best hits even though the locus maps back to a candidate; (3) the original 21-mer screen covered bee CDS only, and the full bee transcriptome contains one-mismatch hits in a lncRNA and a connectin transcript. Carbon's objection that phoretic expression was hidden is addressed by the explicit phoretic CPM line. The gate now uses the full-transcriptome scan and therefore HOLDs all seven accessions at the `max_one_mismatch_bee_hits: 0` setting.

Carbon also flagged the 3 ADVANCE / 4 REJECT → 7 ADVANCE flip in `provenance.json`. That was a domain-regex bug fix (the GST pattern missed the kappa label), not a threshold change: the query hash was unchanged, and the gate thresholds were unchanged. It is still an audit gap that the provenance record does not include the code diff, so the flip is explained but not independently reproducible from the JSON alone.

A second medium-effort Carbon pass (`reviews/stage1-carbon-review-v3.md`) reached the same practical conclusion: whole-CDS HOLD is scientifically justified, but the comparison to the 372-nt vadescana trigger must not be described as a like-for-like assay. Carbon also argued that a designed 250–400-nt trigger window may still be viable even though the whole CDS is not; that is a follow-up experiment, not a Stage-1 pass.

Provenance caveat: this repository does not contain the original `provenance.json`. `RUN_MANIFEST.md` and `MANIFEST.sha256` are the replacement run record. One input, `inputs/vjacob_translated_cds.faa.gz`, does **not** reproduce byte-for-byte from the current RefSeq CDS translation; it is committed as a pinned input and treated as an unverified pinned artifact, not as an independently reproducible translation.

## Known RNAi positive control

Vadescana, the active ingredient in Norroa, is a 372-nt dsRNA matching *V. destructor* calmodulin-like (`XM_022799184.1`). Both strands of the disclosed duplex return **0 exact / 0 one-mismatch** hits in both honey-bee CDS and the full honey-bee transcriptome. The control also runs a bee 40-nt spike-in: it detects 20 exact hits and 20 one-mismatch hits on each strand, so the 0/0 result is not an artifact of a silently broken screen. This is a positive control for the off-target *matcher*: the screen can clear a real, sequence-specific 372-nt RNAi trigger. It is **not** evidence that a whole gene CDS should pass the gate, and it is not an efficacy comparison. Whole-candidate-CDS scans are a different, stricter design unit than a designed 250–400-nt trigger.

## Designed-trigger feasibility (not a Stage-2 pass)

Whole-CDS scanning is stricter than the design problem, but a designed trigger still has to be treated as a duplex. `scripts/find_trigger_windows.py` reports two levels of candidate:

1. `results/trigger-windows.tsv`: every 21-mer on both dsRNA strands is 0-exact / 0-one-mismatch against the bee transcriptome, GC in 35–55%, present exactly in every locus isoform. These are necessary but not sufficient.
2. `results/trigger-windows-strict.tsv`: the same windows with an additional screen for exact 16-mers spanning guide positions 1–16 or 2–17. Any intact seed/cleavage match is rejected.

Results on the primary RefSeq CDS orientation:

| Screen | GST kappa | esterase |
|---|---|---|
| Duplex-clean 250/300/350/372-nt windows | present | present |
| Best 16-mer seed/cleavage hits (250/300/350/372) | 8 / 12 / 14 / 19 | 0 / 2 / 2 / 4 |
| Strict pass | none | 250-nt window only |

The only strict passes are five overlapping esterase 250-nt windows (primary-CDS starts 12, 13, 15, 16, 17; GC 49.6%; all 3 esterase isoforms). They are one design family, not five independent candidates. No GST-kappa window survives the 16-mer screen, and esterase does not survive it at 300, 350, or 372 nt. These are computational feasibility windows only, not RNAi efficacy, allele coverage, or bee-safety evidence.

## Seed-aware reading of the mismatch hits

`results/dsrna-rna-mismatch-hits-seed.tsv` annotates the same 11 one-mismatch hits in guide-strand coordinates. The 8 GST-kappa hits fall at guide positions 4–5, inside the canonical 5′ seed, so they disrupt seed pairing. The 3 esterase hits fall at guide position 17; guide positions 1–16, including the 5′ seed and the canonical Ago2 cleavage region, remain complementary to bee `connectin`. That makes the esterase configuration a higher-risk pattern to avoid in trigger design, not a benign mismatch. These hits are not siRNA-safety calls; the annotation is there so a reviewer can see which geometry is violated rather than equating all 1-mismatch positions.

`clean_windows` in the old dsRNA tables counts individual GC-filtered 21-mers, not trigger windows. Use `results/trigger-windows.tsv` for duplex-clean candidates and `results/trigger-windows-strict.tsv` for the stricter seed/cleavage filter.

## What each gate means

- **Domain:** InterProScan5/Pfam/PANTHER/PIRSF/Gene3D supports the expected protein family. A RefSeq label alone is not evidence.
- **Expression:** candidate transcript is detectable in a public Varroa life-cycle RNA-seq matrix at the configured CPM and percentile thresholds. This is detectability, not differential expression.
- **Orthology:** a reciprocal best hit exists in *V. jacobsoni*, and no bee reciprocal best hit exists. This is conservation context, not proof of mite-specific function.
- **dsRNA 21-mer:** the strict gate allows zero exact and zero one-mismatch 21-mers in the honey-bee transcriptome. This is a seed-level red-flag screen, not an RNAi safety study.

## Per-candidate evidence

### XP_022651582.1

- Expected domain: `GST kappa|glutathione S-transferase kappa`
- Domain call: FunFam:G3DSA:3.40.30.10:FF:000096 Glutathione S-transferase kappa; PANTHER:PTHR42943 GLUTATHIONE S-TRANSFERASE KAPPA; PIRSF:PIRSF006386 HCCAis_GSTk
- Expression: 55.340 CPM at percentile 92.9 in `pre-laying mites (collected from sealed brood cells containing moving larva)`
- Phoretic adult-bee expression: 44.783 CPM at percentile 93.1
- Structure: AlphaFold DB AF-A0A7M7JS53-F1, mean pLDDT 94.88, 90.2% very-high confidence, 100.0% sequence identity to model
- Orthology: V. jacobsoni locus-level reciprocal best hit = True; strict same-accession RBH = True; bee reciprocal best hit = False
- dsRNA (dsrna-offtarget-rna.tsv): 0 exact 21-mer bee hits; 2 one-mismatch 21-mer bee hits
- Stage-1 gate: **HOLD**

### XP_022651583.1

- Expected domain: `GST kappa|glutathione S-transferase kappa`
- Domain call: FunFam:G3DSA:3.40.30.10:FF:000096 Glutathione S-transferase kappa; PANTHER:PTHR42943 GLUTATHIONE S-TRANSFERASE KAPPA; PIRSF:PIRSF006386 HCCAis_GSTk
- Expression: 55.340 CPM at percentile 92.9 in `pre-laying mites (collected from sealed brood cells containing moving larva)`
- Phoretic adult-bee expression: 44.783 CPM at percentile 93.1
- Structure: AlphaFold DB AF-A0A7M7JS53-F1, mean pLDDT 94.88, 90.2% very-high confidence, 100.0% sequence identity to model
- Orthology: V. jacobsoni locus-level reciprocal best hit = True; strict same-accession RBH = False; bee reciprocal best hit = False
- dsRNA (dsrna-offtarget-rna.tsv): 0 exact 21-mer bee hits; 2 one-mismatch 21-mer bee hits
- Stage-1 gate: **HOLD**

### XP_022651584.1

- Expected domain: `GST kappa|glutathione S-transferase kappa`
- Domain call: FunFam:G3DSA:3.40.30.10:FF:000096 Glutathione S-transferase kappa; PANTHER:PTHR42943 GLUTATHIONE S-TRANSFERASE KAPPA; PIRSF:PIRSF006386 HCCAis_GSTk
- Expression: 55.340 CPM at percentile 92.9 in `pre-laying mites (collected from sealed brood cells containing moving larva)`
- Phoretic adult-bee expression: 44.783 CPM at percentile 93.1
- Structure: AlphaFold DB AF-A0A7M7JS53-F1, mean pLDDT 94.88, 90.2% very-high confidence, 100.0% sequence identity to model
- Orthology: V. jacobsoni locus-level reciprocal best hit = True; strict same-accession RBH = False; bee reciprocal best hit = False
- dsRNA (dsrna-offtarget-rna.tsv): 0 exact 21-mer bee hits; 2 one-mismatch 21-mer bee hits
- Stage-1 gate: **HOLD**

### XP_022655372.1

- Expected domain: `esterase`
- Domain call: PANTHER:PTHR14209 ISOAMYL ACETATE-HYDROLYZING ESTERASE 1; Pfam:PF13472 GDSL-like Lipase/Acylhydrolase family
- Expression: 146.977 CPM at percentile 97.4 in `pre-laying mites (collected from sealed brood cells containing moving larva)`
- Phoretic adult-bee expression: 123.110 CPM at percentile 97.3
- Structure: AlphaFold DB AF-A0A7M7JQ00-F1, mean pLDDT 90.12, 74.0% very-high confidence, 100.0% sequence identity to model
- Orthology: V. jacobsoni locus-level reciprocal best hit = True; strict same-accession RBH = True; bee reciprocal best hit = False
- dsRNA (dsrna-offtarget-rna.tsv): 0 exact 21-mer bee hits; 1 one-mismatch 21-mer bee hits
- Stage-1 gate: **HOLD**

### XP_022655373.1

- Expected domain: `esterase`
- Domain call: PANTHER:PTHR14209 ISOAMYL ACETATE-HYDROLYZING ESTERASE 1; Pfam:PF13472 GDSL-like Lipase/Acylhydrolase family
- Expression: 146.977 CPM at percentile 97.4 in `pre-laying mites (collected from sealed brood cells containing moving larva)`
- Phoretic adult-bee expression: 123.110 CPM at percentile 97.3
- Structure: AlphaFold DB AF-A0A7M7JQ00-F1, mean pLDDT 90.12, 74.0% very-high confidence, 100.0% sequence identity to model
- Orthology: V. jacobsoni locus-level reciprocal best hit = True; strict same-accession RBH = False; bee reciprocal best hit = False
- dsRNA (dsrna-offtarget-rna.tsv): 0 exact 21-mer bee hits; 1 one-mismatch 21-mer bee hits
- Stage-1 gate: **HOLD**

### XP_086838354.1

- Expected domain: `GST kappa|glutathione S-transferase kappa`
- Domain call: FunFam:G3DSA:3.40.30.10:FF:000096 Glutathione S-transferase kappa; PANTHER:PTHR42943 GLUTATHIONE S-TRANSFERASE KAPPA; PIRSF:PIRSF006386 HCCAis_GSTk
- Expression: 55.340 CPM at percentile 92.9 in `pre-laying mites (collected from sealed brood cells containing moving larva)`
- Phoretic adult-bee expression: 44.783 CPM at percentile 93.1
- Structure: not available (no_uniprot_mapping)
- Orthology: V. jacobsoni locus-level reciprocal best hit = True; strict same-accession RBH = False; bee reciprocal best hit = False
- dsRNA (dsrna-offtarget-rna.tsv): 0 exact 21-mer bee hits; 2 one-mismatch 21-mer bee hits
- Stage-1 gate: **HOLD**

### XP_086840075.1

- Expected domain: `esterase`
- Domain call: PANTHER:PTHR14209 ISOAMYL ACETATE-HYDROLYZING ESTERASE 1; Pfam:PF13472 GDSL-like Lipase/Acylhydrolase family
- Expression: 146.977 CPM at percentile 97.4 in `pre-laying mites (collected from sealed brood cells containing moving larva)`
- Phoretic adult-bee expression: 123.110 CPM at percentile 97.3
- Structure: not available (no_uniprot_mapping)
- Orthology: V. jacobsoni locus-level reciprocal best hit = True; strict same-accession RBH = False; bee reciprocal best hit = False
- dsRNA (dsrna-offtarget-rna.tsv): 0 exact 21-mer bee hits; 1 one-mismatch 21-mer bee hits
- Stage-1 gate: **HOLD**

## What was not tested

- No structural comparison was done. AlphaFold DB models were retrieved for mapped accessions; pLDDT is model confidence, not functional evidence.
- Expression is from a public whole-body life-cycle matrix; it is not stage-specific qPCR and does not measure protein abundance.
- No enzyme activity, substrate specificity, RNAi knockdown, acaricide bioassay, or bee toxicity test was run.
- A no-hit in the bee search is not proof of absence from the bee genome; it is a result at the configured search sensitivity.
- The dsRNA screen is a seed-level 21-mer scan; it does not model Dicer processing, delivery, dose, or off-target expression.

## What would change the decision

- A domain call that does not match the expected family, or a catalytic-site defect.
- No expression in phoretic/reproductive mites after orthogonal validation.
- A bee reciprocal best hit or a perfect bee 21-mer match.
- In Stage 2: no measurable enzyme activity, no RNAi knockdown, no acaricide-sensitization phenotype, or bee harm.

## Files

- `results/domains-normalized.tsv` — domain calls
- `results/expression.tsv` — stage-level CPM
- `results/expression-summary.tsv` — per-query max
- `results/orthologs.tsv` — reciprocal best hits
- `results/structure.tsv` — AlphaFold DB model metadata
- `results/dsrna-offtarget-rna.tsv` — 21-mer screen against full bee transcriptome
- `results/dsrna-candidate-windows-rna.tsv` — clean candidate 21-mers (not full trigger windows)
- `results/trigger-windows.tsv` — 250–372-nt duplex-clean candidates
- `results/trigger-windows-strict.tsv` — candidates with zero exact 16-mer seed/cleavage matches
- `results/dsrna-rna-mismatch-hits-seed.tsv` — seed-oriented annotation of the 11 one-mismatch hits
- `RUN_MANIFEST.md` — commands, provenance, review artifacts
- `MANIFEST.sha256` — hashes for every committed data, script, report, and control file
- `controls/vadescana/` — disclosed Norroa/vadescana control and `results/vadescana-control.provenance.json`
- `scripts/verify_grounding.py` — internal consistency audit

Generated: 2026-12-24
