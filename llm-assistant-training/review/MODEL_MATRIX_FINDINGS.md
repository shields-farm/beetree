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
