# Gemini 4 Carbon red-team pass v2

**Model:** google/gemini-4-carbon
**Ran:** 2026-12-24 12:04:17 EST
**Usage:** {"completion_tokens": 25062, "completion_tokens_details": {"audio_tokens": 0, "image_tokens": 0, "reasoning_tokens": 21263}, "cost": 0.570224, "cost_details": {"upstream_inference_completions_cost": 0.50124, "upstream_inference_cost": 0.570224, "upstream_inference_prompt_cost": 0.068984}, "is_byok": false, "prompt_tokens": 17246, "prompt_tokens_details": {"audio_tokens": 0, "cache_write_tokens": 0, "cached_tokens": 0, "video_tokens": 0}, "total_tokens": 42308}

**Reasoning:** **Refining Target Prioritization**

I'm currently scrutinizing the latest varroa-v4-stage1 packet, meticulously assessing the computational prioritization of our targets. My focus remains on ensuring a rigorous, unbiased evaluation, maintaining a skeptical yet fair approach as a bioinformatics reviewer.

**Evaluating Varroa Packet Details**

I am now meticulously examining the varroa-v4-stage1 packet, specifically the mapping of accessions to loci, and verifying the computational logic behind gate statuses. My current focus is on scrutinizing the new features introduced, ensuring the mathematical and biological integrity of the analysis.

**Clarifying K-mer Calculation**

I'm re-evaluating the k-mer calculations, particularly the discrepancy between reported strand counts and the actual duplex logic. My current focus is on resolving this ambiguity to ensure accurate representation of the target sequences and their potential interactions.

**Resolving Sequence Comparison Discrepancies**

I'm identifying a critical apples-to-oranges length comparison issue. Vadescana is a designed 372-nt trigger, while candidates are scanned across their entire CDS. I'm re-calculating k-mer counts based on correct CDS lengths and double-checking the `clean_windows` entries.

**Investigating Window Definitions**

I am now focused on understanding the discrepancy in "clean window" counts between different analysis stages, particularly concerning the definition of a "window." My current investigation is centered on whether a window refers to a k-mer or a longer segment, impacting our interpretation of off-target hits and the filtering mechanisms employed.

**Confirming Trigger Length Viability**

I'm confirming that even with one mismatch, significant portions of candidate CDS remain untouched by off-target hits, supporting the feasibility of our 372-nt dsRNA triggers. I'm also verifying strand logic for off-target RNAi effects.

**Revisiting RNAi Mechanism**

I'm re-examining the fundamental RNAi mechanism, specifically how the guide strand interacts with the target bee transcript. My current focus is on understanding the complementarity required and how both strands of our candidate dsRNA contribute to potential silencing, impacting the interpretation of mismatch hits.

**Confirming dsRNA-Transcript Matching Logic**

I've confirmed that scanning both strands of our dsRNA for matches to the bee sense transcript is mathematically equivalent to checking if either dsRNA strand reverse-complements the bee sense transcript. This validates the core logic for identifying potential off-target interactions, even with mismatches.

**Verifying Indexing Conventions**

I've identified a crucial detail regarding the indexing used in mismatch position calculations. It appears the current system employs 0-based indexing, a convention I've now confirmed with specific examples like row 7 and row 1. This clarity is essential for accurately assessing off-target interactions.

**Validating Assessment Logic**

I'm ensuring our assessment logic correctly interprets observed results, particularly differentiating between positive controls for hit detection and benchmarks for specificity. My current focus is on the vadescana assessment, clarifying its role as a specificity benchmark rather than a positive off-target hazard control.

**Clarifying Vadescana Comparison Logic**

I've identified that the vadescana control was assessed using only a 372-nt subset of its CDS, while candidates were scanned across their full CDS. This is a critical methodological difference. I'm now re-evaluating the implications of this discrepancy for target specificity assessments.

**Confirming Vadescana Control Scope**

I'm now refining my understanding of the vadescana control's scope. The report stated a scan of its sense strand, but the exact sequence interrogated, and whether it includes commercial formulation or vector nucleotides beyond the annotated CDS, remains uncertain. This impacts how I interpret its "no off-target" result.

**Defining Seed Match Criteria**

I'm focusing on the precise definition of a "seed match" for miRNA-like pairing and the acceptable mismatch threshold in RNAi. I need to ensure this aligns with RISC tolerance and clearly defines genuine off-target interactions.

**Revisiting Data Discrepancies**

I'm re-evaluating the rapid status change in `provenance.json`, noting the jump from `ADVANCE: 3` to `ADVANCE: 7`. I've counted four GST kappa and three esterase accessions, and their sums align with the observed counts, yet the initial discrepancy warrants further investigation into the data integrity.

**Auditing Expression Mappings**

I'm scrutinizing the grounding audit's claims about expression mappings. There appears to be a mathematical inconsistency in the stated query coverage for accession XP_086838354.1, which doesn't align with its provided amino acid lengths. I'm re-evaluating this and other isoform calculations.

**Reconciling Sequence Identity Logic**

I am reconciling the apparent contradiction between unique accession IDs and identical sequence features for XP\_022651582.1, XP\_022651583.1, and XP\_022651584.1. My current focus is on understanding how distinct transcript variants, differing only in UTRs, result in identical CDS and protein sequences, yet are assigned separate accessions.

**Auditing Expression Mappings**

I'm currently auditing the expression mapping claims, specifically noting the missing 23 amino acids from the N-terminus of accession XP\_086838354.1. I'm also re-examining the vadescana control, as its stated "0 exact / 0 one-mismatch" hits on the sense strand appears inconsistent with a full transcriptome scan.

**Clarifying Orthology and Specificity Claims**

I'm now scrutinizing the orthology definitions and their implications for specificity claims. The distinction between a reciprocal best hit in *V. jacobsoni* and the absence of a bee reciprocal best hit needs careful consideration, especially in light of the sensitivity settings for bee searches.

**Clarifying Vadescana Control Logic**

I've identified a significant methodological divergence. The candidate triggers were scanned using their full CDS lengths, generating many k-mers, while the vadescana control was assessed using only its 372-nt designed trigger window. This is a critical distinction impacting the interpretation of off-target results.

**Correcting Vadescana Control Assessment**

I've discovered a significant flaw: the vadescana control was assessed using only a 372-nt window, not its full CDS. This fundamentally misrepresents its specificity. Applying the same 372-nt window logic to candidates reveals they also have 0-mismatch regions. The control's assessment is factually misleading.

**Correcting Vadescana Control Assessment**

**Finding Expression Data Mismatches**

I'm encountering discrepancies between the reported phoretic expression percentiles and the available data. The CPM values are present in the grounding audit, but the specific percentiles (93.1 and 97.3) are absent from any table or check, undermining the report's claims of data integrity.

**Discrepancy Found in Expression Data**

I'm finding significant mismatches between claimed expression percentiles and the actual data provided. Specific values are missing from tables, and some aren't even verified in the audit, raising concerns about the integrity of the reported expression mappings for candidate accessions.

**Clarifying Vadescana Control Logic**

**Correcting Vadescana Control Assessment**

I've discovered that the vadescana control was assessed using only a 372-nt window, not its full CDS, which fundamentally misrepresents its specificity. Applying this 372-nt window logic to candidates reveals they also have 0-mismatch regions.

**Correcting Vadescana Control Assessment**

**Re-evaluating Vadescana Specificity**

I've uncovered that the vadescana control's specificity was misrepresented by assessing only a 372-nt window, not its full CDS. When I apply this same window logic to candidate triggers, they also exhibit zero-mismatch regions, revealing a critical flaw in the control's original assessment.

**Confirming Trigger Specificity Flaw**

I've confirmed the vadescana control was assessed with a limited 372-nt window, not its full CDS, misrepresenting its specificity. Applying this same window to candidates shows they also have zero-mismatch regions, revealing a critical flaw in the original assessment.

**Resolving Isoform Redundancy Issues**

I'm identifying multiple redundant isoforms among the candidate targets. These isoforms fail strict reciprocal best hit criteria, lack verified isoform-specific expression, and some even lack crucial UniProt/AlphaFold mappings. This redundancy inflates tracking and risks designing dsRNA into isoform-exclusive sequences.

**Correcting Assessment Logic**

I've identified a critical flaw: the vadescana control was assessed using a limited 372-nt window, not its full CDS, misrepresenting its specificity. Applying this same window logic to candidates reveals they also have zero-mismatch regions, pointing to a fundamental issue in the control's original assessment.

**Confirming Guide Strand Orientation**

I've rigorously confirmed the orientation of the guide strand in relation to the bee transcript. The reverse complement of the candidate's minus strand k-mer perfectly matches the bee's sense strand k-mer, validating the antiparallel base-pairing logic and ensuring accurate prediction of RNAi interactions.

**Checking Guide Strand Orientation**

I am now re-examining specific base pairings, pinpointing the exact mismatch location and the relevant strand. My focus is on confirming the antiparallel hybridization logic and how it applies to both the guide strand and the target transcript.

**Confirming Seed Region Integrity**

I've uncovered that reported mismatches, when viewed through antiparallel RNA duplex geometry, actually fall outside the crucial seed regions. This confirms that the intended guide strand maintains perfect complementarity within the critical 5' seed region of the target mRNA.

**Confirming Seed Region Integrity**

I've verified that reported mismatches, when analyzed considering antiparallel RNA duplex geometry, fall outside the critical seed regions. This confirms the intended guide strand maintains perfect complementarity within the essential 5' seed region of the target mRNA.

**Confirming Seed Region Integrity**

**Addressing Trigger Design Flaw**

I've pinpointed a critical flaw: evaluating entire CDS lengths for RNAi triggers is methodologically unsound. My focus now is on refining the decision rule to assess contiguous 250–300 bp shared-exon windows within constitutive CDS, ensuring adherence to `0` exact and `0` seed+cleavage-intact 1-mismatch hit criteria against the bee transcriptome.

**Refining Trigger Design Logic**

I've identified that assessing full CDS lengths for RNAi triggers is flawed. My current focus is to refine the decision rule for evaluating contiguous 250–300 bp shared-exon windows within constitutive CDS, ensuring strict adherence to off-target hit criteria against the bee transcriptome.

**Confirming Trigger Design Flaw**

**Investigating Domain Description Discrepancies**

I'm currently investigating discrepancies between reported domain descriptions and the comprehensive `results/domains-normalized.tsv` file. Specifically, for esterase and GST kappa accessions, key domain families like Gene3D and CDD appear omitted from the `Domain call` entries, warranting a deeper audit of the reporting logic.

**Defining Seed Match Criteria**

I'm refining my understanding of seed match criteria and permissible mismatches. My focus is on aligning these with RISC tolerance to accurately define genuine off-target interactions, ensuring our dsRNA triggers achieve the desired specificity.

**Confirming Trigger Design Flaw**

**Rejecting Redundant Isoforms**

I'm actively identifying redundant isoforms that fail stringent criteria, lack expression support, and miss essential mappings. This critical step ensures we avoid designing dsRNA for isoform-exclusive sequences and improves tracking efficiency.

**Focusing on Trigger Design Flaw**

I've identified that the previous trigger design logic, which assessed full CDS lengths, is flawed. My current priority is refining the decision rule to evaluate contiguous 250–300 bp shared-exon windows within constitutive CDS, ensuring strict adherence to off-target hit criteria against the bee transcriptome.

**Investigating Trigger Design Flaws**

I've discovered that assessing full CDS lengths for RNAi triggers is fundamentally flawed. My current priority is to refine the decision rule to evaluate contiguous 250–300 bp shared-exon windows within constitutive CDS, ensuring strict adherence to off-target hit criteria against the bee transcriptome.

**Refining Mismatch Criteria**

I'm currently re-evaluating the permissible mismatches and wobble pairings, especially concerning 7-8mer seed matches. My focus is on their statistical likelihood within the bee transcriptome and the implications for assessing off-target effects.

**Confirming Seed Match Significance**

The presence of a 7-mer seed match alone does not invalidate a candidate. I'm now confirming that these matches, and even longer contiguous matches, are benchmarked against vadescana and are expected to pass the `0 exact / 0 1mm` gate when considering 300-nt windows.

**Checking Active Site Conservation**

I'm verifying the conservation of critical active-site residues within the candidate esterase and GST kappa accessions. This computational assessment, costing virtually nothing, is crucial for identifying potential functional invalidations of these targets before moving to more expensive experimental validation.

**Testing Enzyme Target Viability**

I'm currently evaluating the feasibility of targeting divergent SGNH hydrolases and thioredoxin-fold enzymes. My focus is on confirming the program's primary goal: RNAi for acaricide-sensitization, as this dictates whether sequence identity or functional catalytic pocket conservation is paramount for target selection.

**Prioritizing Invalidation Tests**

I'm re-evaluating the cost-effectiveness of our validation tests. The current bioassay is expensive and might not be the *cheapest* method to invalidate candidates, even if it's the most likely to reveal functional issues like redundancy. I'm considering if a targeted computational approach could be more cost-efficient for initial invalidation.

**Prioritizing Invalidation Tests**

No remaining $0 computational check is likely to invalidate the two loci, as active-site checks, trigger design, and expression variance are all expected to pass. A small-scale T7-dsRNA phoretic-mite soaking bioassay, possibly with a sublethal acaricide challenge, using vadescana as a positive control, is therefore the most efficient single test for invalidation.

**Prioritizing Bioassay Testing**

The expensive bioassay may not be the cheapest route to invalidate candidates. I'm considering if computational methods could be more cost-effective for initial invalidation, especially since remaining computational checks are unlikely to falsify loci.

**Evaluating Support Strength**

I'm currently weighing whether the existing evidence leans towards "Support" or "Weak." While the current packet details strict criteria, transcriptome scans, and a vadescana benchmark, crucial files remain omitted, preventing verification of key claims regarding expression percentiles, replicate variance, and provenance changes.

**Finding Expression Data Mismatches**

I'm encountering discrepancies between the reported phoretic expression percentiles and the available data. The CPM values are present, but specific percentiles are absent from tables, undermining the report's claims of data integrity. This necessitates further investigation into the grounding audit's claims.

**Invalidating Redundant Isoforms**

I'm actively identifying and rejecting redundant isoforms that fail strict reciprocal best hit criteria, lack expression support, and miss essential mappings. This critical step is crucial to avoid designing dsRNA for isoform-exclusive sequences and to improve tracking efficiency.

**Verifying All Citations**

I am meticulously re-examining every citation, file name, row number, and word count to ensure absolute accuracy. My current focus is on verifying each file path and specific reference within the packet, ensuring that every objection is precisely located to guarantee data integrity.

**Clarifying Base Pairing Logic**

I'm meticulously re-verifying the base-pairing mathematics for potential off-target interactions. My current focus is on ensuring absolute precision in how the guide strand's reverse complement aligns with the bee transcript's sense strand, especially around identified mismatches.

**Confirming Guide Strand Orientation**

**Correcting Mismatch Position Reporting**

I've identified a critical error in how mismatch positions are reported. The string-index reporting in the `dsrna-rna-mismatch-hits.tsv` file inverts the antiparallel orientation of the duplex, inaccurately indicating that mismatches fall within the seed region. I'm correcting this to reflect the actual location of mismatches relative to the 5' seed.

**Correcting Mismatch Position Reporting**

**Proving Test Invalidation Viability**

The single cheapest, high-probability falsification test involves benchtop T7-dsRNA soaking and acaricide sensitization. Remaining $0 computational checks won't invalidate clean >450-nt windows because the vadescana control's assessment is fundamentally flawed, using only a 372-nt window, not its full CDS.

**Correcting Mismatch Position Reporting**

**Correcting Mismatch Position Reporting**

I've identified a critical error: mismatch positions are reported with an inverted antiparallel orientation, masking a significant 5' seed match. Furthermore, the vadescana control's assessment is flawed, using a limited window instead of its full CDS, and essential data files for verifying expression percentiles and provenance remain absent.



## 1. Does the positive control validate the screen?

- **Does it test what it claims?** Only partially. In `results/vadescana-control.tsv` (data rows 1–2), the **40-nt bee spike-in** (`bee_spike_exact = 20`, `bee_spike_one_mm = 20`, `bee_spike_minus_exact = 20`, `bee_spike_minus_one_mm = 20`) is the true positive control proving the k-mer matcher is not silently broken. Vadescana itself (`exact_hits = 0`, `one_mismatch_hits = 0`) is a specificity benchmark, and it is **confounded by sequence length**: `results/vadescana-control.tsv` scans a designed 372-nt trigger (`unique_21mers = 704`), whereas `results/dsrna-offtarget-rna.tsv` (data rows 1–7) scans entire unoptimized candidate CDSs (`total_unique_kmers = 1310`, `1472`, and `1556`—1.86× to 2.21× larger search space). The full calmodulin-like mRNA (`XM_022799184.1.fna`, listed in `controls/vadescana/README.md` under "What is included") was not subjected to the whole-transcript scan applied to the candidates.
- **Is the 372-nt sense strand a fair surrogate for the commercial active ingredient?** Computationally, `results/vadescana-control.tsv` (`unique_21mers = 704`) generates 21-mers from both strands of `controls/vadescana/vadescana.fa` (`>vadescana sense strand; XM_022799184.1 nt 807-1178 (372 nt)`), which fairly represents the core 372-bp duplex. Whether manufactured commercial Norroa includes terminal transcription leader/overhang nucleotides outside `XM_022799184.1` positions `807–1178` is **UNCERTAIN** from `controls/vadescana/README.md`, and a FASTA surrogate omits formulation, dosing, and hive exposure.
- **What `0 exact / 0 one-mismatch` proves and does not prove:**
  - **Proves:** None of the 704 duplex 21-mers in `controls/vadescana/vadescana.fa` match within ≤1 substitution across the `33,422,089` k-mers in `GCF_003254395.2_Amel_HAv3.1_rna_from_genomic.fna.gz` (`results/vadescana-control.tsv`, data row 2).
  - **Does not prove:** (1) absence of RNAi off-targets mediated by canonical 5' seed pairing (guide nt 2–8), ≥2 mismatches, or G:U wobble pairing; (2) absence of hits in unannotated bee transcripts, non-reference field *Apis mellifera* alleles, or essential bee gut/brood microbiome species; or (3) that `max_one_mismatch_bee_hits: 0` (`reports/stage1-report.md`, "Independent Carbon red team") has a calibrated false-positive/false-negative rate beyond *n* = 1 active ingredient.

## 2. Most likely false or overclaimed statement

- **File:** `controls/vadescana/README.md` ("Result", paragraph 2; echoed in `reports/stage1-report.md`, "Known RNAi positive control")
- **Quote:** `"The known active sequence passes the same strict screen that holds the two candidates."`
- **Why unsupported:** The assay unit was changed between vadescana and the candidates. Vadescana was screened only over its pre-selected 372-nt trigger window (`unique_21mers = 704` in `results/vadescana-control.tsv`), whereas the candidates were held on whole-CDS scans of 675–798 nt (`total_unique_kmers = 1310`, `1472`, and `1556` in `results/dsrna-offtarget-rna.tsv`, data rows 1–7). Had the candidates been evaluated on a 372-nt trigger window like vadescana, **both candidate loci also pass `0 exact / 0 one-mismatch`**: `results/dsrna-rna-mismatch-hits.tsv` shows all GST-kappa hits occur at `+` `candidate_pos` `466–467` (data rows 1–6) or `547–548` (data rows 9–10), leaving ≥465 nt continuously clean, and the esterase has a single hit at `-` `candidate_pos` `324` (data rows 7, 8, 11) in a 798-nt CDS, leaving ≥453 nt continuously clean.

## 3. Is HOLD the right decision?

- **Assessment:**
  - **For the 5 non-primary isoforms** (`XP_022651583.1`, `XP_022651584.1`, `XP_086838354.1`, `XP_022655373.1`, `XP_086840075.1`): `HOLD` is **too weak (poor target hygiene)**. All five fail strict reciprocal best hit (`strict_reciprocal = no` in `results/orthologs.tsv`, data rows 2, 3, 5, 6, 7), two lack structure mappings (`no_uniprot_mapping` in `results/structure.tsv`, data rows 6–7), and `XP_086838354.1` lacks full RNA-seq alignment coverage (`qcov<1: [('XP_086838354.1', 0.908)]` in `reports/grounding-audit.md`, line 14). They should be retired/collapsed into the two genomic loci rather than carried separately.
  - **For the 2 primary locus representatives** (`XP_022651582.1` and `XP_022655372.1`): `HOLD` is **scientifically justified** right now—advancing without a designed dsRNA trigger would be **too weak**, while permanently rejecting whole CDSs for 1–2 localized 1-mismatch k-mers would be **too strict**. Critically, `results/dsrna-rna-mismatch-hits.tsv` (data row 7, `XP_022655372.1`) reports `candidate_strand = -`, `candidate_kmer = TGGAACGCCCTCCGTTCCTTT`, `bee_kmer = TGGATCGCCCTCCGTTCCTTT`, `mismatch_pos = 4` on `connectin` mRNA (`XM_001120061.5`). Because siRNA binds antiparallel, the hybridizing **candidate `+` guide strand** (`5'-AAAGGAACGGAGGGCGTTCCA-3'`) pairs perfectly across **guide positions 1–16** (entire 5' seed nt 2–8 plus Ago2 cleavage site nt 10–11), with the mismatch at guide position 17. Whole-CDS synthesis would needlessly include that high-risk off-target sequence, whereas window design avoids it completely.
- **Decision rule to use:**
  1. Collapse RefSeq isoforms to genomic loci; `REJECT`/archive non-strict-RBH or partial-coverage isoforms, retaining only constitutive exons shared by all expressed transcripts of the locus.
  2. Require active-site residue conservation (`REJECT` if catalytic residues are mutated).
  3. Require a designed **250–400 bp trigger** within shared exons; `ADVANCE` the specific trigger (never a whole CDS) only if it yields `0` exact 21-mers, `0` 1-mismatch 21-mers, and `0` intact-seed+cleavage (guide nt 2–16) matches against `Amel_HAv3.1_rna_from_genomic.fna.gz`; `REJECT` the locus only if no ≥250 bp shared-exon window clears this filter.

## 4. Internal inconsistencies

1. **Sense-strand vs duplex vadescana scan:** `reports/stage1-report.md` ("Known RNAi positive control") states the `0 exact / 0 one-mismatch` scan is `"for the disclosed vadescana sense strand"`, contradicting `controls/vadescana/README.md` ("Result": `"The scan counts both strands of the dsRNA... 704 unique 21-mers"`) and `results/vadescana-control.tsv` (`unique_21mers = 704`, which is `2 × 352`).
2. **Unverified phoretic percentiles vs audit claim:** `reports/grounding-audit.md` ("What this proves") claims `"the report's numeric claims match the tables"`, yet `reports/stage1-report.md` ("Per-candidate evidence") reports phoretic `44.783 CPM at percentile 93.1` and `123.110 CPM at percentile 97.3`. Neither `93.1` nor `97.3` appears in `results/expression-summary.tsv` or `reports/grounding-audit.md` (line 18 only checks rounded CPMs `44.8` and `123.1`), and `results/expression.tsv` is omitted.
3. **Undocumented `clean_windows` filtering and missing file:** `results/dsrna-offtarget.tsv` and `results/dsrna-offtarget-rna.tsv` (data rows 4, 5, 7) both report `clean_windows = 952` for the esterase despite `one_mismatch_bee_hits` increasing from `0` to `1` (`TGGAACGCCCTCCGTTCCTTT`, 61.9% GC), indicating an undocumented GC/sequence pre-filter. Additionally, `best_window` entries are 21-nt siRNAs rather than dsRNA triggers, and `results/dsrna-candidate-windows-rna.tsv` (`reports/stage1-report.md`, "Files") is missing.
4. **Incomplete domain reporting:** `reports/stage1-report.md` ("What each gate means") cites `InterProScan5/Pfam/PANTHER/PIRSF/Gene3D`, but "Per-candidate evidence" for `XP_022655372.1`/`73.1`/`075.1` omits `Gene3D` (`G3DSA:3.40.50.1110`), `CDD` (`cd01838`), and `SUPERFAMILY` (`SSF52266`) present in `results/domains-normalized.tsv` (data rows 1–18), and omits `Pfam:PF01323` and `Gene3D:G3DSA:3.40.30.10` for GST-kappa accessions (`results/domains-normalized.tsv`, data rows 19–42).
5. **Isoform overhang expression attribution:** `reports/stage1-report.md` ("XP_086838354.1") assigns `55.340 CPM` and `44.783 CPM` from `VARROA_LOC100907064` (`results/expression-summary.tsv`, data row 6), even though `reports/grounding-audit.md` (line 14: `qcov<1: [('XP_086838354.1', 0.908)]`) and `results/domains-normalized.tsv` (data rows 19–24, +27 aa shift) show `VARROA_LOC100907064` does not cover the isoform-defining N-terminus.
6. **Future timestamp:** `reports/stage1-report.md` (`Generated: 2026-12-24T16:50:26+00:00`) carries a future December 2026 clock timestamp.

## 5. Missing evidence that would change the decision

1. **Designed 250–400 bp dsRNA trigger sequences per locus (restricted to constitutive shared exons) + full-transcriptome/seed off-target scan** (supplying `results/dsrna-candidate-windows-rna.tsv`): clean shared trigger moves the 2 primary loci toward `ADVANCE`; inability to place a clean ≥250 bp shared-exon trigger moves to `REJECT`.
2. **Catalytic-residue verification** via sequence alignment and inspection of `./raw/structures/A0A7M7JS53.pdb` and `./raw/structures/A0A7M7JQ00.pdb` (`results/structure.tsv`, data rows 1, 4): mutated SGNH catalytic residues or GST-kappa active site triggers immediate `REJECT` per `reports/stage1-report.md` ("What would change the decision"); intact active sites are required for `ADVANCE`.
3. **Full stage- and replicate-level `results/expression.tsv` plus exon-coverage check for `XP_086838354.1`:** verifies phoretic percentiles (`93.1`, `97.3`) and replicate consistency (`REJECT` unexpressed isoforms or replicate-artifact loci; required to `ADVANCE` primary loci).
4. **`provenance.json` and threshold/regex diff:** verifies exact gate parameters and confirms the `3 ADVANCE / 4 REJECT → 7 ADVANCE` flip (`reports/stage1-report.md`, "Independent Carbon red team") hid no disqualifying gate failure.

## 6. Cheapest falsification test

Because `results/dsrna-rna-mismatch-hits.tsv` already shows >450-nt 0-exact/0-1mm CDS segments exist in both loci and `reports/grounding-audit.md` (line 18) shows high mean phoretic CPM (`44.8`, `123.1`), remaining $0 computational checks are unlikely to kill either locus. The single cheapest test **most likely to invalidate** both candidates before costly protein-biochemistry or hive trials is a **benchtop T7-dsRNA phoretic-mite soaking bioassay (+/- sublethal acaricide challenge) paired with RT-qPCR knockdown readout** (~$300–$500 total in T7 primers, IVT reagents, and pooled mites collected from adult bees), testing one ~350-bp clean shared-exon trigger per locus alongside `controls/vadescana/vadescana.fa` and a non-targeting dsRNA control. High-CPM metabolic enzymes (`GST kappa`, `Iah1-like` esterase) most frequently fail Stage 2 (`reports/stage1-report.md`, "What would change the decision": `"no RNAi knockdown, no acaricide-sensitization phenotype"`) due to paralogous detoxification redundancy.

## 7. Verdict

WEAK

Even with `7 HOLD / 0 ADVANCE` (`reports/stage1-report.md`), the packet's evidentiary audit and off-target framing remain defective. First, `controls/vadescana/README.md` falsely claims the 372-nt vadescana trigger (`704` 21-mers, `results/vadescana-control.tsv`) passes the same screen holding full-CDS candidates (`1310–1556` 21-mers, `results/dsrna-offtarget-rna.tsv`), while `reports/stage1-report.md` misstates that only the vadescana sense strand was scanned. Second, `reports/grounding-audit.md` claims all report numbers match tables, yet `results/expression.tsv`, `results/dsrna-candidate-windows-rna.tsv`, and `provenance.json` are omitted, leaving phoretic percentiles (`93.1`, `97.3`) and the prior `REJECT`-to-`ADVANCE` code diff unverified. Third, `results/dsrna-rna-mismatch-hits.tsv` reports sense-indexed `mismatch_pos = 4` without antiparallel orientation, masking a 16-nt 5'-seed-plus-cleavage match to bee `connectin`, and retains five non-strict-RBH isoforms.
