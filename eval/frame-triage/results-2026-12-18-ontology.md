# Frame triage — ontology-aligned re-run (2026-12-18)

Companion to `results-2026-12-18.md`. Same 19 images, same four models, but the
model is now asked for **perceptual atoms** (photo subject, brood pattern,
queen present, stored food) instead of one of seven letters, and the answers
are mapped onto OKF cue ids (`inference/brood/*`, new `inference/stored-food/*`).
Ground truth: `labels-ontology.json` (single rater, weak calls flagged in `note`).

Harness: `frame_eval_ontology.py`. Raw model JSON saved per model in
`frames-ontology-results.json`.

## Results (all 19 images)

| model | parse rate | photo_subject | brood_pattern (n=11) | queen_spotted (8 pos) | stored_food (n=4) |
|---|---|---|---|---|---|
| Qwen4-35B (local) | 19/19 | 12/19 | 3/11 | 7/8 (FP 0) | 2/4 |
| kimi-k3.1-pro (`think:false`) | 19/19 | **16/19** | **5/11** | **8/8** (FP 0) | 1/4 |
| deepseek-v4.1-flash:1214 (`think:false`) | 19/19 | 12/19 | 3/11 | 7/8 (FP 1) | 1/4 |
| gemma4:31b | 19/19 | 11/19 | 3/11 | 2/8 | 2/4 |

`photo_subject` = exact match incl. `queen_closeup` / `cluster_no_frame` / `frame`.
`queen_spotted` includes 7 portraits + `bees-27637267776` (marked queen in a cluster).

## What changed vs the letter-prompt run

1. **Parse reliability: fixed.** With the short JSON schema and `think:false` on the
   reasoning models (kimi/deepseek), all four models emit clean JSON 100% of the time.
   At 16 and even 512 `max_tokens` kimi returned `''` with `finish_reason=length`;
   2048+ needed even with `think:false`. Record keeping: the letter-run's empty
   outputs were token-budget deaths, not "model can't do JSON".
2. **Queen detection is no longer the universal failure.** Letter-run: every VLM found ≤1 of 8.
   Binary "is there a queen": kimi 8/8, qwen 7/8, deepseek 7/8, gemma 2/8 — with ZERO
   false positives for everyone but deepseek (1). The earlier "modal-class collapse to C"
   was an artifact of asking for one dominant class with no "none / other" semantics.
   Never ask a VLM for a forced categorical when "none of the above" is a legitimate answer.
3. **Brood-pattern discrimination remains hard** (3–5/11 everywhere, incl. local Qwen).
   Errors are systematic — models conflate `solid_capped` with `solid_scattered_uncapped`
   (frame-corps, brood-frame-italian) and with `spotty_mixed`. The analyzer's colour CV
   does this specific job better, which is what a hybrid should exploit: CV for cell-level
   color/texture, VLM-or-human for semantics.
4. **photo_subject is learnable and mostly right** — most models call `queen_closeup`
   correctly at least sometimes (kimi/qwen/deepseek/gemma all get ≥5), which means the
   gating the OKF chunk describes (don't run brood inference on non-frame images) is
   actually enforceable with these models at >60% precision. Not free — never 100%.
5. **Stored food is unproven** — 4 scored images, all models ≤2/4, conflict concentrated
   on `frame-csiro-6586/6587`, which even I can't label confidently. Needs real
   apiary photos, not more model selection.

## Harness notes (cost accounting)

- Each image costs ~10–25k prompt tokens for kimi/deepseek even on short prompts
  (image tokens dominate). kimi ≈ 25 s/image; deepseek ≈ 6 s; gemma 1 s; local Qwen ~1 s.
- The first scheduled run (thinking enabled by default, 512 `max_tokens`) silently
  produced empty answers on 60–75% of images; only the fix (`think:false` + 4096 token
  ceiling) made the comparison meaningful. **Budget thinking-model tokens deliberately.**
- `enable_thinking:false` (chat_template_kwarg) is what the local llama.cpp server wants;
  ollama cloud wants `think:false`. Not interchangeable.

## Honest limits

- My ground truth is one rater (me), single pass, on ambiguous field photos.
  ±2 flips on any metric change the ordering; only the queen-detection gap is robust.
- 11 images for brood, 4 for stores — too small for CIs. These numbers rank models, they
  don't certify them.
- Everything scored on Wikimedia/Commons imagery. None of it is a Shields-apiary frame.
- Confidence words from models were not scored; model self-reported confidence remains
  uncalibrated (kimi said "high" while failing brood on the same image often enough).

## Erratum (added same day, after analyzer head-to-head)

The ground-truth labels in `labels-ontology.json` are single-rater and changed under a
second pass (10 of 11 brood labels revised toward `spotty_mixed`). See
`analyzer-vs-vlms.md` for the re-audit, the analyzer comparison, and the two label sets.
Do not cite the brood numbers in this file without reading that doc first.
