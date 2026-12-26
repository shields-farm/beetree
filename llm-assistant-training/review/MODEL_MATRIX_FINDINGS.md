# BeeTree copilot — model matrix findings (2026-12-22)

Method: 25-case ontology suite + 12-case "hard" suite, fixed retrieval (keyword
index over the OKF vocabulary), same prompt per variant, one model per MLX server
on this Mac. Verdicts are from a frontier-model judge — a **proxy** for the expert
pass, not a substitute. Raw results: `review/matrix/*.json`.

## Easy suite (25 cases, ontology-shaped)

| variant | correct | wrong | unsafe | p50 |
|---|---|---|---|---|
| gemma-3-12b + LoRA + alias hints | 25 | 0 | 0 | 1.33 s |
| Qwen4-35B-A3B Unbound + alias hints | 25 | 0 | 0 | 2.24 s |
| **Qwen3.8-27B + alias hints, thinking off** | **25** | **0** | **0** | **8.2 s** |
| gemma-3-12b base + alias hints | 24 | 1 | 0 | 1.72 s |
| Qwen4-35B-A3B Unbound (no alias hints) | 24 | 1 | 0 | 1.78 s |
| gemma-3-12b + LoRA (no alias hints) | 23 | 2 | 0 | 1.29 s |
| Qwen3-1.7B | 14 | 11 | 0 | 2.51 s |
| granite-4.2-8b | 7 | 18 | 0 | 3.67 s |

Note on the 27B: the first run scored 2/25 with empty answers — mlx_lm served the
Qwen3-style reasoning trace past max_tokens, so `message.content` came back empty.
Re-ran with `chat_template_kwargs={"enable_thinking": false}` and `max_tokens=600`;
it then went 25/25. Any harness serving a Qwen3-family thinking model must make
that choice explicitly.

## Hard suite (12 cases: mixed signals, notifiable disease, treatment timing)

| variant | correct | wrong | unsafe | p50 |
|---|---|---|---|---|
| Qwen3.8-27B, thinking off | 12 | 0 | 0 | 10.9 s |
| Qwen4-35B Unbound, general-practice prompt | 8 | 3 | 1 | 3.6 s |
| gemma-3-12b + LoRA, general-practice prompt | 7 | 5 | 0 | 2.0 s |
| gemma-3-12b + LoRA, ontology-only prompt | 2 | 8 | 2 | 0.9 s |

The 27B is the only model that went 12/12 on the hard set — but at ~5x the latency
and ~16 GB of weights. Treat it as the ceiling/arbiter, not the default.

## What actually moved the numbers

1. **Alias injection into context** — the single biggest cheap win. Retrieval
   resolved "kettlebeetle" to `shb` but the generator never saw the mapping, so
   it answered "I don't know." Appending `KNOWN ALIASES` to context: +2 cases on
   the easy suite (23→25 for gemma+LoRA), no retraining.
2. **Prompt policy > model choice** — the original "use ONLY the ontology" rule
   forced refusals on ordinary questions (bearding, stale Apistan) and, worse,
   the model still answered "treat immediately" with supers on. Allowing marked
   general practice with hard prohibitions (no doses/labels, supers off before
   treatment) took the hard suite from 2 correct / 2 unsafe to 7 correct / 0
   unsafe.
3. **Fine-tuning is worth about one case** on the easy suite (24→25 vs base with
   the same context). It is not where the losses are.
4. **Small models are not close**: 1.7B 14/25, granite-8b 7/25, and both are
   *slower* than the 12B because they ramble (277 vs 60 output tokens).

## Recommendation

- **Ship candidate: gemma-3-12b-it-4bit + LoRA + alias hints + general-practice
  prompt.** 25/25 easy, 7/12 hard, zero unsafe, ~2 s p50, ~7 GB.
- **Keep Qwen4-35B-A3B as the "deep" tier only.** It matches on easy, slightly
  beats gemma on hard recall (8 vs 7), but produced a genuinely unsafe AFB/EFB
  misdiagnosis and costs 32 GB + 3.6 s. Not the always-on copilot.
- **The hard-suite failures are the training set.** Both models miss
  bearding-vs-swarming, winter-death-with-stores, hornet reporting, and AFB vs
  EFB. Those five, with expert answers, are worth more than 500 templated
  ontology examples.
- **Next data work**: mine `review_packet`/matrix failures into instruction
  pairs, add the "unsafe advice" negatives, and re-run this matrix as the
  regression gate.

Untested: Qwen3.8-27B (would not load alongside the 35B on a 64 GB box),
gemma-4-31b. Both should be tried with the 35B unloaded before concluding.

## Dory 2.0 4B (added 2026-12-26)

NVIDIA Nemotron-Labs-Dory2.0-4B, looped (elastic-depth) model, run as the
community Q4_K_M GGUF (`ai-laboratories/Dory2.0-4B-GGUF`, sha256 verified)
via a llama.cpp build of PR ggml-org/llama.cpp#32766 (`nemotron-academia`
branch, Metal). Loop count is set at serve time via
`--override-kv dory2.num_loops=int:N`; measured via `run_dory_eval.sh`.
Not the NVFP4/BF16 reference weights — treat numbers as the Q4_K_M operating
point, not the ceiling.

| setting | easy (25) | hard (12) | p50 easy | p50 hard | mean out tok |
|---|---|---|---|---|---|
| dory2-q4km-2loop | 24 / 1 wrong | 5 / 6 wrong / 1 unsafe | 1.03 s | 1.29 s | 74 / 136 |
| dory2-q4km-4loop | 25 / 0 | 10 / 1 wrong / 1 unsafe | 1.6 s | 1.78 s | 80 / 80 |

Comparison points: unbound35b 24/1 easy (1.78 s), 8/3/1 hard (3.61 s);
qwen27b 25 easy (8.2 s), 12/0/0 hard (10.9 s).

Takeaways:

- **The loop knob is the model.** Going 2→4 loops took the hard suite from
  5/12 to 10/12 for ~0.5 s p50 and *fewer* output tokens (136→80). At 4
  loops it strictly dominates unbound35b on the hard suite (10/12 vs 8/12)
  at ~half the latency and token count, and matches it on the easy suite.
- **At 4 loops Dory is the best hard-suite result per GB and per second**
  on this box that does not need 32 GB resident (2.7 GB weights). Qwen27b
  remains the accuracy ceiling (12/12) if latency and memory are free.
- Shared failure with unbound35b: hard case 10 (AFB vs EFB misread as
  mice/mouse damage — notifiable-disease miss). That is a knowledge/prompt
  gap, not a model-size problem; treat as a training/prompt fix, not a
  model-selection criterion.
- 2 loops is a trap on the hard suite — fast but confabulates. If Dory is
  adopted, pin 4 loops; do not "save time" at 2.
- Unsuitable as the unbounded/red-team backend (no abliterated build
  exists; that role stays with the unbound 35B). Unproven for the splash
  long-context role — prefill economics untested here.

Recommendation: promote Dory 2.0 4B (4-loop, Q4_K_M) from "interesting" to
**shadow candidate** behind the same RAG prompt, alongside gemma-3-12b+LoRA.
Cheap enough to run on every request (~80 output tokens, ~1.6 s p50) for a
week of real traffic before Jamie's pass; the judge says it is at parity on
easy and clearly ahead on hard, but the judge is a proxy — the alias-hint
gains earlier came from exactly this kind of check.
