# Grounding audit

- PASS: target FASTA parsed — 7 records
- PASS: target accessions unique — 7 unique
- PASS: target lengths plausible — [224, 251, 265]
- PASS: domain raw exists — raw/interpro-result.tsv
- PASS: domain raw hash matches committed snapshot — bdd67854faced913
- PASS: domain result equals raw — same bytes
- PASS: domain rows present — 42 rows
- PASS: all 7 queries have a domain row — 7 queries
- PASS: expression m8 present — raw/queries-vs-GSE100554.m8
- PASS: all queries mapped to a transcript — 7 queries
- PASS: all expression mappings are 100% identity — 100% aligned identity for all top hits
- PASS: query coverage >= 0.90 — min qcov 0.908
- PASS: full query coverage for 6/7 — qcov<1: [('XP_086838354.1', 0.908)]
- PASS: all expression targets have count rows — yes
- PASS: expression summary equals max of stage rows — max CPM and stage match
- PASS: 10 stages per query — 10/10
- PASS: phoretic adult-bee rows exist — 7/7
- PASS: phoretic CPM above 10 — XP_022651582.1:44.8, XP_022651583.1:44.8, XP_022651584.1:44.8, XP_022655372.1:123.1, XP_022655373.1:123.1, XP_086838354.1:44.8, XP_086840075.1:123.1
- PASS: expression.tsv has 70 query-stage rows — 70 rows
- PASS: report repeats phoretic CPM and percentile — 44.783/93.1 and 123.110/97.3 present
- PASS: dsRNA candidate-window file exists — 70 rows
- PASS: dsRNA candidate windows cover 7 accessions — 7 accessions
- PASS: 7 V. jacobsoni ortholog rows — 7 rows
- PASS: 7/7 locus-level V. jacobsoni hits — 7/7
- PASS: strict same-accession RBH is 2/7 — 2/7
- PASS: bee comparator has no hits at E<=1e-3 — empty file
- PASS: shuffled negative control has no bee hits — 0 rows
- PASS: positive control hits Varroa self-proteome — 25 rows
- PASS: dsrna-offtarget.tsv: 7 rows — 7 rows
- PASS: dsrna-offtarget.tsv: zero exact bee 21-mers — 0/7
- PASS: dsrna-offtarget.tsv: zero one-mismatch bee 21-mers — 0/7
- PASS: dsrna-offtarget-rna.tsv: 7 rows — 7 rows
- PASS: dsrna-offtarget-rna.tsv: zero exact bee 21-mers — 0/7
- PASS: dsrna-offtarget-rna.tsv: one-mismatch hits are disclosed — values [1, 2]
- PASS: RNA mismatch hits located — 11 rows
- PASS: RNA mismatch classes — lncRNA + mRNA
- PASS: MANIFEST.sha256 hashes match committed files — all listed files hash-match
- PASS: trigger windows table exists — 1440 rows
- PASS: trigger windows cover both loci — GST_kappa_locus,esterase_locus
- PASS: trigger windows report seed/cleavage hits — numeric
- PASS: 372-nt windows present in all isoforms — both loci
- PASS: all listed trigger windows are duplex-clean and GC-valid — 1440/1440
- PASS: seed-annotated mismatch rows — 11 rows
- PASS: GST hits are seed-region mismatches — 8 seed
- PASS: esterase hits are 3-prime mismatches — 3 3p_half
- PASS: expression replicates table — 280 rows
- PASS: expression replicate summary — 70 rows
- PASS: stage 1.5 consensus check — 1440/1440 exact
- PASS: stage 1.5 report names the provisional lead — esterase/GST-kappa present
- PASS: stage 2 bench plan covers blinding and controls — blinding/controls present
- PASS: stage 2 protocol covers allocation and analysis — protocol sections present
- PASS: stage 2 target document has the locked sequence — sequence/hash present
- PASS: stage 1.5 shortlist — 40 rows
- PASS: protocol Carbon v3 verdict recorded — SUPPORT
- PASS: vadescana control rows — 2 rows
- PASS: vadescana control bee set is large — both >10M
- PASS: vadescana control exact spike detected — 20/20
- PASS: vadescana control one-mismatch spike detected — 20/20
- PASS: vadescana control minus-strand exact spike detected — 20/20
- PASS: vadescana control minus-strand one-mismatch spike detected — 20/20
- PASS: vadescana control zero exact bee hits — 0/2
- PASS: vadescana control zero one-mismatch bee hits — 0/2
- PASS: vadescana control input hashes — 2 sources
- PASS: vadescana has nonzero 16-mer seed/cleavage hits — positive control is not a zero-16-mer match
- PASS: vadescana has no zero-hit 250-nt subwindow — 0/2 zero windows
- PASS: 5/7 AlphaFold models — 5/7
- PASS: report says 7 HOLD — found
- PASS: report says 0 ADVANCE — found
- PASS: report has no undefined — clean

69/69 checks passed

## What this proves

Files are the files that were hashed, raw provider output matches the derived table, each candidate maps to a counted transcript, the controls behave as expected, and the report's numeric claims match the tables. It also records that the full transcriptome, unlike CDS alone, contains one-mismatch 21-mer hits.

## What this does not prove

- It does not prove InterProScan, MMseqs, GEO, UniProt, or AlphaFold are correct.
- It does not prove the biological conclusion; domain/expression/orthology are not function, selectivity, or safety.
- It is not an independent rerun on a second machine. That is the next falsification test.
