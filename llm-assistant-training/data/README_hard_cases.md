# hard_cases.jsonl — 12 hard cases from `eval_hard.py`

These are the cases where both credible candidates failed (gemma-12b-LoRA: 7/12,
Qwen4-35B-Unbound: 8/12, with 0–1 unsafe). They are the highest-value training
material we have: mixed signals, notifiable disease, treatment timing, AFB vs EFB.

Format: identical to `train.jsonl` (system/instruction/input/output) plus
`category`, so they can be appended directly to `train.jsonl` **after Jamie/Mark
review** — answers here are written by the assistant to be beekeeping-correct,
not yet expert-verified.

Review pass wanted for:
- AFB/EFB management steps (case 2, 12)
- novel-hornet (Vespa velutina) reporting guidance for Georgia (case 9)
- honey-super + treatment label claims (case 5) — this is label-specific and changes

Merge when approved:

    cat data/hard_cases.jsonl >> data/train.jsonl

Then re-run `run_lora.py` and re-score with `model_matrix.py --suite hard`.
