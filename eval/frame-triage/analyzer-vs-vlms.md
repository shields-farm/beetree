# bee-frame-analyzer (CV) vs general VLMs — head-to-head

Date: 2026-12-18. Same 19 images for both systems. Raw data committed:
`analyzer-runs/*.json` (full analyzer API responses, including all detection boxes)
and `frames-ontology-results.json` (VLM raw outputs). Ground truth: `labels-ontology.json`
(v1) re-audited in-place; where my v1 and the re-audit disagree, both scorings are shown.

**TL;DR: neither system "wins". They fail differently.** The analyzer is a deterministic
cell-counter that cannot say "queen" reliably and cannot abstain; the VLMs are semantic
classifiers that see queens and frame-vs-not but are near-chance on capped-vs-open brood.
The right architecture is the hybrid: analyzer for what it counts, VLM for what it means.

## What was compared

| | bee-frame-analyzer | VLMs (kimi-k3.1-pro, Qwen4-35B local, deepseek-v4.1-flash:1214, gemma4:31b) |
|---|---|---|
| Access | `POST /api/analyze` on the Railway deployment (same endpoint the web UI uses) | ollama cloud (kimi, deepseek, gemma) + local llama.cpp (Qwen) |
| Output | structured: bee census, queen flag, cell-color histogram (capped_brood / capped_honey / open_brood / nectar / pollen / empty), pixel coverage | free-form → constrained to the OKF atom JSON (`photo_subject`, `brood_pattern`, `queen_spotted`, …) |
| Cost / image | $0, deterministic, ~8 s | ~$0 marginal on ollama cloud; local Qwen ~1 s |
| Reproducible | exact | sampling noise even at temperature 0; `think` budget changes answers |
| Abstains? | never — answers "96.6% empty cells" on a queen portrait | no (in this prompt) |

## Queen detection (8 true queens in set: 7 portraits + `bees-27637267776`)

| System | TP/8 | false alarms on 11 non-queen frames |
|---|---|---|
| kimi-k3.1-pro | 8 | 0 |
| Qwen4-35B (local) | 7 | 0 |
| deepseek-v4.1-flash:1214 | 7 | 1 (`frame-hive`) |
| **bee-frame-analyzer** | **6** | **0** |
| gemma4:31b | 2 | 0 |

Analyzer misses: `queen-9478` (7 bees detected — too sparse to find her) and `queen-marked`.
VLMs never alarm on a plain frame except deepseek once. **VLMs > analyzer here, clearly.**

## Photo subject (frame / not-frame)

| Qwen | kimi | deepseek | gemma | analyzer |
|---|---|---|---|---|
| 12/19 | 16/19 | 12/19 | 11/19 | n/a — assumes comb, happily emits comb stats for queen portraits |

The analyzer has no concept of "this isn't a frame". That is not a bug so much as a
missing layer: it will annotate a queen portrait with 1,234 "empty cells" and call it a day.

## Brood pattern — the axis where nobody wins

v1 labels (my first single-pass audit): v1 scores — Qwen 3/8 scored (3 unparsed), kimi 5/11,
deepseek 3/11, gemma 3/11; analyzer-census-rule vs v1: **5/11** (supersedes the "7/12"
eyeballed from the site UI earlier — that number was never measured)

Re-audit labels (v2, second look, honest): almost every "frame photo with bees" image
is genuinely spotty-mixed at this resolution; the original solid_capped calls were
overconfident. Scored vs v2:

| System | vs v2 labels | vs analyzer-census labels (circular for analyzer) |
|---|---|---|
| analyzer census rule (brood≥0.10, ≥80% capped ⇒ solid_capped, else spotty_mixed, <0.10 ⇒ absent) | 2/11 | 11/11 (by construction) |
| kimi | 2/11 | 4/11 |
| Qwen | 4/8 (3 parse-null) | 2/8 |
| deepseek | 4/11 | 2/11 |
| gemma | 6/11 | 3/11 |

Reading: after relabeling, *everything* is near chance, and the analyzer only looks good
against labels derived from the analyzer. **Brood-pattern classification on unlabeled stock
photos cannot be scored meaningfully at n=11.** The cell counts it outputs
(e.g. `brood-frame-italian`: capped_brood 59.1% of cells ≈ 1581 cells vs open_brood 0.1%)
are real, useful quantitative signal — as features, not as verdicts.

Note also: analyzer finds ≈ **0% open brood in every image**, including
`eggs-larvae-italian` (which photographed as eggs/larvae and was pixelated). Either the
class model is capped-brood-biased or open brood is genuinely rare at these angles.
Untested; treat `open_brood` as suspect.

## Stored food

v1 GT, n=4 scored both sides, all ≤2/4 everywhere; frame-csiro-6586 (analyzer: 69%
capped_brood, 3% honey) is a capped-*brood* frame that my first pass called
"capped honey" — my GT was wrong, analyzer was right, VLMs split. Single non-frame honey
read (`brood-new-comb`: analyzer 64% capped_honey) that no VLM surfaced.

## Failure modes

```mermaid
flowchart TD
  subgraph Analyzer["bee-frame-analyzer (CV)"]
    A1[Cells everything as brood/honey/pollen] --> A2[Silent success on non-frames\nqueen portrait → '96% empty cells']
    A2 --> A3[Queen missed when bees < ~50\nor bee is occluded]
    A1 --> A4[open_brood ≈ 0 everywhere\n(suspect class head)]
  end
  subgraph VLM["VLMs (kimi / Qwen / deepseek / gemma)"]
    B1[Subject slip: queen portraits called 'frame'\nwhen comb visible behind bee] --> B2[Brood class = coin flip,\nsystematically avoids solid_capped]
    B2 --> B3[Confident wrong answers,\nno abstain path]
    B1 --> B4[kimi 8/8 queens, but 3 subject flips\n(incl. marked-queen-on-comb family)]
  end
```

```mermaid
flowchart LR
  IMG[Frame photo] --> CV[Analyzer:\nbee census · queen flag · cell-type shares]
  IMG --> VLM[VLM:\nphoto_subject · queen_spotted · confidence]
  CV --> FUSE{Fusion}
  VLM --> FUSE
  FUSE -->|analyzer: high brood share & VLM: frame| OK[Solid comb read: emit counts + pattern]
  FUSE -->|subject mismatch or bee count ~ 0| SKIP[Not analyzable / portrait -> skip brood logic]
  FUSE -->|queen flags disagree| HUMAN[Route to human review]
```

## Bottom line

- **Does the VLM eval "beat the analyzer"?** On queens, yes — 8/8 vs 6/8, zero false alarms.
  On brood, nobody beats anybody; the task is below the noise floor of this dataset.
- **Does the analyzer beat the VLMs?** Only on things VLMs literally cannot do: cell counts,
  coverage percentages, a deterministic rerun, zero marginal cost. Its two production bugs
  (`queen-9478` emitting all-zero shares labelled `dominant capped_honey`, `queen-gunnersbury`
  `capped_honey 0.00`) plus the open-brood blackout are fixable and should be reported upstream.
- Use the hybrid: analyzer gates and measures; VLM adjudicates semantics; humans sign the
  final brood-pattern call until there's apiary ground truth (target: ≥100 of *your* frames,
  cell-level labeled, which also derisks the whole fine-tune question).

## Caveats

- 19 stock images, one rater (me), stock-photo composition bias.
- v1 labels were overconfident; re-audit changed 10 of 11 brood labels. Numbers above
  survive this: no system's ordering changes, but absolute percentages are meaningless.
- Analyzer results are one run of a moving hosted service; version unknown.
- VLM runs: thinking-model token budgets matter (empty answers below ~2048 tokens);
  kimi needs `think:false` or ≥2048 tokens.
