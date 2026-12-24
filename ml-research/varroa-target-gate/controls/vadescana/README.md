# Vadescana / Norroa positive control

Vadescana is the active ingredient in Norroa, a registered RNAi-based Varroa treatment. It is a 372-nt dsRNA matching a region of the *Varroa destructor* calmodulin-like gene (`LOC111247793`, `XM_022799184.1`).

This directory is a **positive control for the off-target screen**, not an efficacy study and not a claim that Norroa is interchangeable with either candidate.

## What is included

- `vadescana.fa` — the 372-nt sense strand, extracted from `XM_022799184.1` positions 807–1178. Public sequence described by the BCPC Compendium and the published Norroa work.
- `XM_022799184.1.fna` — the RefSeq mRNA used to locate the exact 372-nt segment.
- `../../results/vadescana-control.tsv` — 21-mer scan result against honey-bee CDS and the full honey-bee transcriptome.

## Result

```text
source                                                     bee 21-mers  + exact  + 1mm  - exact  - 1mm  vadescana exact  vadescana 1mm
GCF_003254395.2_Amel_HAv3.1_cds_from_genomic.fna.gz          18,110,000       20     20       20     20                0              0
GCF_003254395.2_Amel_HAv3.1_rna_from_genomic.fna.gz          33,422,089       20     20       20     20                0              0
```

The scan counts both strands of the dsRNA, matching the candidate scan (a 372-nt duplex yields 704 unique 21-mers). The `spike` columns are sensitivity checks: a 40-nt bee sequence must produce 20 exact 21-mer hits on the plus strand and, when queried as its reverse complement, 20 exact hits on the minus-strand path; a one-base mutant of that sequence must produce 20 one-mismatch hits on each path. Without those, `0/0` would also be consistent with a silently broken screen. Input SHA-256 values are in `../../results/vadescana-control.provenance.json`.

The known active trigger clears the same 21-mer matcher and bee references used for candidates, but over a designed 372-nt trigger—not over an entire candidate CDS. It also fails a naive "zero exact 16-mer seed/cleavage" rule (14 hits over 372 nt; 8–16 per 250-nt subwindow). That is useful calibration: the 16-mer screen is a relative burden metric, not a stand-alone safety gate. It does **not** show that a whole CDS should pass, nor that the candidate loci are equivalent to calmodulin.

## What it does not show

- It does not show that Norroa is safe or effective in a particular apiary. Those are field and regulatory questions.
- It does not show that the two candidate genes are worse than calmodulin. They have not been through dsRNA design or window optimization; the current screen scans the whole candidate CDS, not a designed trigger.
- It does not establish that the one-mismatch bee hits are functional off-targets. They are flags that require design changes or experimental follow-up.

## Sources

- BCPC Compendium data sheet for vadescana: https://bcpcpesticidecompendium.org/vadescana.html
- Norroa transcriptomic/mechanism paper: https://doi.org/10.1002/ps.70406
- Norroa mini-hive/field work: https://doi.org/10.1002/ps.8193
