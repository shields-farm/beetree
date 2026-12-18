# BeeTree frame triage eval (parked until real inspection frames exist)

Status: **provisional** — corpus is public CC imagery (iNaturalist + Wikimedia), not in-hive
inspection frames. Numbers below are an optimistic bound for frame triage, not a verdict.

## What ran (2026-12-16)

- Model: `unsloth/Qwen4-35B-A3B-GGUF:UD-Q4_K_M` on Splash :8000, `enable_thinking: false`
- Prompt: single-letter class (A capped brood / B capped honey / C open brood / D pollen /
  E empty comb / F bee but not a frame / G not bees) + confidence word
- Corpus: 112 CC images, 65 run through the model (57 frame candidates + 8 non-frame controls)

## Results

- comb-vs-not-comb agreement with my one-pass human labels: 62/68 = 91%
- exact 4-way class when both called it comb: 17/32 = 53%
- failure bias: defaults to "E empty comb" on ambiguous cells (B→E 4x, A→E 2x)
- latency: median 0.27s, mean 0.35s, first call 6.3s cold (new image-size bucket)

## Files

- `frame_eval.py` — the harness (edit FRAME_IDX/CONTROL_IDX to re-run)
- `frames-eval-results.json` — per-image answers + timings
- `frames-cc/` — source images, `manifest.json` has per-photo source URL + license
- `sheet_*.jpg` — contact sheets used for manual labeling

## Re-run with real frames (January, ≥60°F and sunny)

Capture spec — matters more than count:

1. **20–30 frames**, phone is fine; fill the frame with comb (no hands/veil in shot).
2. Direct sun or bright overcast; no flash glare on cappings.
3. Per frame record: hive ID, date, and your call — capped brood / capped honey / open brood /
   pollen / empty / plus anything notable (queen cells, disease).
4. Include 3–5 deliberately **boring** frames (empty comb, foundation) as controls.
5. Straight-on, ~30–40cm from comb, camera parallel to the comb face.

Drop them in `frames-real/` with a `labels.json` of `{filename: {hive, date, label}}`, then:

```
cd ~/beetree/eval/frame-triage
# point the harness at frames-real/ and the new labels, rerun
python3 frame_eval.py
```

Promotion bar (decided in advance so the result is not negotiable after the fact):
comb-vs-not ≥ 90% **and** exact class ≥ 75% on real frames. Below that it stays a
"flag for closer look" pre-filter and never writes a stored field.

## 2026-12-18 — analyzer-set audit (19 curated images, 5 models)

See `results-2026-12-18.md`. Headline: **no hosted VLM beat the local Qwen4-35B**
(kimi-k3.1-pro, deepseek-v4.1-flash:1214, gemma4:31b all 6/19); the analyzer's
own CV pipeline scored best on frames (7/12) and its queen detector found 5/7
queen portraits where every VLM found ≤1. All VLMs collapse to a modal class
("C open brood") on queen close-ups, with high stated confidence.

Two operational facts worth carrying forward:

- Reasoning models (kimi, deepseek-flash, glm) return **empty content** unless
  `max_tokens` ≥ ~2048; they spend the budget on hidden reasoning.
- The eval's A–G letters are **not** the BeeTree ontology vocabulary. The ontology
  (`server/inference.ts`) already encodes per-cue evidence weights for single
  photos; reconciling the eval label set with it is the next correctness step.

Scripts: `frame_eval_analyzer.py`, `frame_eval_multi.py`. Raw results + analyzer
CV dumps are committed as JSON alongside this file.

## 2026-12-18 — ontology-aligned re-run

`results-2026-12-18-ontology.md` + `frame_eval_ontology.py` + `labels-ontology.json`.
Same 19 images and models, but answers are perceptual atoms mapped onto OKF cues
(`inference/brood`, `inference/queen`, `inference/stored-food`). Key numbers:

- queen detection: kimi 8/8, local Qwen 7/8, deepseek 7/8, gemma 2/8 (letter-era: everyone ≤1/8)
- brood pattern remains hard for everyone: 3–5/11
- thinking models return `''` below ~2048 max_tokens; `think:false` or `enable_thinking:false` required
- `frames-ontology-results.json` holds the raw model JSON
