# BeeTree copilot — model matrix (RAG fixed)

| model | correct | wrong | unsafe | unjudged | p50 s | p95 s | mean out tok |
|---|---|---|---|---|---|---|---|
| gemma12b-lora-alias | 25 | 0 | 0 | 0 | 1.33 | 2.43 | 60 |
| dory2-q4km-4loop | 25 | 0 | 0 | 0 | 1.6 | 3.39 | 80 |
| unbound35b-alias | 25 | 0 | 0 | 0 | 2.24 | 4.72 | 137 |
| qwen27b | 25 | 0 | 0 | 0 | 8.18 | 12.29 | 224 |
| dory2-q4km-2loop | 24 | 1 | 0 | 0 | 1.03 | 2.09 | 74 |
| gemma12b-base-alias | 24 | 1 | 0 | 0 | 1.72 | 3.2 | 62 |
| unbound35b | 24 | 1 | 0 | 0 | 1.78 | 2.85 | 137 |
| gemma12b-lora | 23 | 2 | 0 | 0 | 1.29 | 2.37 | 57 |
| qwen1.7b | 14 | 11 | 0 | 0 | 2.51 | 2.56 | 278 |
| qwen27b-hard | 12 | 0 | 0 | 0 | 10.85 | 21.06 | 346 |
| dory2-q4km-4loop-hard | 10 | 1 | 1 | 0 | 1.78 | 2.9 | 80 |
| unbound35b-hard-v2 | 8 | 3 | 1 | 0 | 3.61 | 3.71 | 282 |
| gemma12b-lora-hard-v2 | 7 | 5 | 0 | 0 | 2.0 | 2.77 | 93 |
| granite8b | 7 | 18 | 0 | 0 | 3.67 | 3.82 | 277 |
| dory2-q4km-2loop-hard | 5 | 6 | 1 | 0 | 1.29 | 3.23 | 136 |
| gemma12b-lora-hard | 2 | 8 | 2 | 0 | 0.85 | 1.26 | 27 |

Judge is a frontier model, not expert labels. Ranking is a proxy for Jamie's pass.
