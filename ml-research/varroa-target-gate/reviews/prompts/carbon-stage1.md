# Carbon review prompts (Stage 1)

These are the review instructions used for the Gemini 4 Carbon passes. The payload for each run was these instructions plus the listed packet files. File contents are not duplicated here; `MANIFEST.sha256` and `RUN_MANIFEST.md` identify them.

## Common system message

```text
You are a concise, skeptical reviewer. Ground every claim in the supplied packet. Do not browse.
```

Temperature: 0.1

## v1 — first red-team pass

Goal: find false positives in the Stage 1 packet. Sections: most likely false statement; missing evidence; internal inconsistencies; hidden assumptions; cheapest falsification; SUPPORT/WEAK/REJECT verdict.

Result: WEAK. Caught CDS-only vs full-transcriptome gap, isoforms not independent, strict RBH vs locus RBH distinction.

## v2/v3 — retry with larger budget

Same packet goal, expanded to include full transcriptome scan, mismatch hits, and vadescana positive control.

- v2: exhausted completion budget on reasoning; no final verdict.
- v3 medium: completed; WEAK; found length comparability of vadescana trigger vs whole-CDS candidates, packet completeness issues, and framing errors.

## v4 — after packet revision

Sections asked:

```text
1. Are the v3 objections actually fixed?
2. Does the positive control validate the screen?
3. Is HOLD the right decision, and is Stage 1.5 trigger design the right next step?
4. Internal inconsistencies
5. Missing evidence that would change the decision
6. Cheapest falsification test
7. Verdict
```

Result: REJECT. Critical valid finding: trigger-window generator scanned one strand only, so proposed trigger windows were not duplex-safe. Also flagged seed/cleavage interpretation, provenance metadata, and report wording.

## v5 — after duplex fix

Sections asked: same as v4, but asking whether the packet was decision-grade for Stage 1.5.

Result: SUPPORT, limited strictly to Stage 1.5 computational trigger design. It still required dedup/canonicalization of reverse-complement windows, ≥14–16 nt seed/cleavage screening, and clearer separation of computational feasibility from wet-lab readiness.

## v6 — after seed/cleavage screen and canonicalization

Sections asked:

```text
1. Is the v5 packet now honest and decision-grade?
   For each material v5 objection, say fixed / partially fixed / not fixed, with file and line/row.
2. Does the positive control validate the screen?
3. What is the decision now?
   Given whole-CDS HOLD and the strict 16-mer seed/cleavage result, should GST-kappa be retired, esterase advance to Stage 1.5, and what exact rule governs that choice?
4. Internal inconsistencies
5. Missing evidence that would change the decision
6. Cheapest falsification test
7. Verdict
```

Result: no clean verdict; it did not produce Sections 4–7. It did expose that the strict 16-mer screen used wrong guide coordinates, was uncalibrated against vadescana, and retained a top-five truncation. Those findings were incorporated by correcting the coordinates, reporting seed hits as a non-gate metric, removing zero-hit rejection, and disclosing the control failure (`14` 16-mer hits over the 372-nt trigger; no zero-hit 250-nt subwindow).
