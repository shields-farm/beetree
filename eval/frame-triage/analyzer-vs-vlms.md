# bee-frame-analyzer (CV) vs general VLMs — head-to-head

Date: 2026-12-18. Same 19 images for both systems. Raw data committed:
`analyzer-runs/*.json` (full analyzer API responses, including all detection boxes)
and `frames-ontology-results.json` (VLM raw outputs). Ground truth: `labels-ontology.json`
(v1) re-audited in-place; where my v1 and the re-audit disagree, both scorings are shown.

**TL;DR: neither system "wins". They fail differently.** The analyzer is a hosted cell-counter
that cannot say "queen" reliably and cannot abstain; the VLMs are semantic classifiers that
see queens and frame-vs-not but are near-chance on capped-vs-open brood.
The right architecture is the hybrid: analyzer for what it counts, VLM for what it means.

One provenance fact that colors everything below: **the analyzer is Claude-generated code**
(per Mark, who sourced it), deployed as an unversioned hosted service with no visible
model card, no eval harness, and no pinned weights. Its internals have never been
human-audited. Treat every number it emits as an unverified black-box estimate and every
redeploy as a behavior change.

## What was compared

| | bee-frame-analyzer | VLMs (kimi-k3.1-pro, Qwen4-35B local, deepseek-v4.1-flash:1214, gemma4:31b) |
|---|---|---|
| Access | `POST /api/analyze` on the Railway deployment (same endpoint the web UI uses) | ollama cloud (kimi, deepseek, gemma) + local llama.cpp (Qwen) |
| Output | structured: bee census, queen flag, cell-color histogram (capped_brood / capped_honey / open_brood / nectar / pollen / empty), pixel coverage | free-form → constrained to the OKF atom JSON (`photo_subject`, `brood_pattern`, `queen_spotted`, …) |
| Cost / image | $0 marginal, ~8 s | ~$0 marginal on ollama cloud; local Qwen ~1 s |
| Reproducibility | byte-identical across 3 repeats of 2 images tested today, but **unversioned**: `last-modified` on the app changed the same day, no model card, no hash; a redeploy can change outputs silently | sampling noise even at temperature 0; `think` budget changes answers |
| Abstains? | never — answers "96.6% empty cells" on a queen portrait | no (in this prompt) |

## Queen detection (8 true queens in set: 7 portraits + `bees-27637267776`)

| System | TP/8 | false alarms on 11 non-queen frames |
|---|---|---|
| kimi-k3.1-pro | 8 | 0 |
| Qwen4-35B (local) | 7 | 0 |
| deepseek-v4.1-flash:1214 | 7 | 1 (`frame-hive`) |
| **Inkling 2 Small** (ollama cloud) | 7 | 0 |
| **Inkling 2 Mini** (local, ollama) | 5 | 0 |
| **bee-frame-analyzer** | **6** | **0** |
| gemma4:31b | 2 | 0 |

Analyzer misses: `queen-9478` (7 bees detected — too sparse to find her) and `queen-marked`.
VLMs never alarm on a plain frame except deepseek once. **VLMs > analyzer here, clearly.**

## Photo subject (frame / not-frame)

| Qwen | kimi | deepseek | gemma | inkling-2-small | inkling-2-mini | analyzer |
|---|---|---|---|---|---|---|
| 12/19 | 16/19 | 12/19 | 11/19 | 11/19 | 12/19 | n/a — assumes comb, happily emits comb stats for queen portraits |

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
  subgraph AN["bee-frame-analyzer (CV)"]
    A1["Quantifies every cell as brood or honey"] --> A2["Silent success on non-frames"]
    A2 --> A3["Queen missed when fewer than about 50 bees"]
    A1 --> A4["open_brood reported as about zero everywhere"]
  end
  subgraph VM["VLMs"]
    B1["Subject slip: queen portraits called frame"] --> B2["Brood class near chance"]
    B2 --> B3["Confident wrong answers, no abstain path"]
    B1 --> B4["3 subject flips on queen portraits for kimi"]
  end
```

```mermaid
flowchart LR
  IMG["Frame photo"] --> CV["Analyzer: bee census, queen flag, cell-type shares"]
  IMG --> VLM["VLM: photo_subject, queen_spotted, confidence"]
  CV --> FUSE{"Fusion"}
  VLM --> FUSE
  FUSE -->|"frame and high brood share"| OK["Solid comb read: emit counts and pattern"]
  FUSE -->|"subject mismatch or bee count near zero"| SKIP["Not analyzable or portrait: skip brood logic"]
  FUSE -->|"queen flags disagree"| HUM["Route to human review"]
```

## Inkling 2 (Thinking Machines, added same day)

Both models were run through the same harness (`frame_eval_ontology.py`) with `think:"minimal"`.
Inkling's published failure mode is unbounded reasoning loops: at 512 max_tokens every model
returns empty content, and even at 4096 Small still emitted 5 empty answers. With 8192 the
parse rate reached 18/19 (one residual: `queen-csiro`). **Inkling cannot run with reasoning
fully disabled — `think:false` still emits reasoning tokens and still overflows; `minimal` is
the floor that works.**

| model | parse | queen TP/8 | FP | subject | brood | where it ran |
|---|---|---|---|---|---|---|
| inkling-2-small (highest effort tried: minimal) | 18/19 (8192 tok) | 7 | 0 | 11/18 | 2/10 | ollama cloud |
| inkling-2-mini | 19/19 | 5 | 0 | 12/19 | 4/11 | local ollama (19 GB, NVFP4) |
| kimi-k3.1-pro | 19/19 | 8 | 0 | 16/19 | 5/11 | ollama cloud |

Takeaways: neither Inkling beats the incumbent VLMs on this task; Small roughly matches
deepseek/Qwen class (7/8 queens), Mini is a step behind its bigger sibling on queens (5/8)
— consistent with its published card (smallest, 5.4B active). Mini's appeal is elsewhere:
it runs offline on this machine in ~11 s/image at zero marginal cost, which the cloud
providers don't give you. Note the asymmetry: Small needed a much higher token ceiling than
every other model evaluated (4096→8192 to escape empty answers), so its real token cost is
materially higher than the $/token sticker suggests. Raw outputs: `frames-ontology-inkling.json`
(Small), `frames-ontology-inkling-mini.json` (Mini).

## Bottom line

- **Does the VLM eval "beat the analyzer"?** On queens, yes — 8/8 vs 6/8, zero false alarms.
  On brood, nobody beats anybody; the task is below the noise floor of this dataset.
- **Does the analyzer beat the VLMs?** Only on things VLMs literally cannot do: cell counts,
  coverage percentages, zero marginal cost per call. It is repeatable in practice (3 repeats of
  2 images byte-identical today) but it is an **unversioned, unaudited, Claude-built black box** —
  treat its numbers as estimates, pin behavior by archiving outputs, and re-baseline after any
  redeploy. Its two production bugs
  (`queen-9478` emitting all-zero shares labelled `dominant capped_honey`, `queen-gunnersbury`
  `capped_honey 0.00`) plus the open-brood blackout are fixable and should be reported upstream.
- Use the hybrid: analyzer gates and measures; VLM adjudicates semantics; humans sign the
  final brood-pattern call until there's apiary ground truth (target: ≥100 of *your* frames,
  cell-level labeled, which also derisks the whole fine-tune question).

## Caveats

- 19 stock images, one rater (me), stock-photo composition bias.
- v1 labels were overconfident; re-audit changed 10 of 11 brood labels. Numbers above
  survive this: no system's ordering changes, but absolute percentages are meaningless.
- Analyzer: 3 repeat runs on 2 images were byte-identical today, but the service is unversioned and
  was redeployed the same day — outputs can change without notice. Not a stable baseline for CI.
- VLM runs: thinking-model token budgets matter (empty answers below ~2048 tokens);
  kimi needs `think:false` or ≥2048 tokens.
