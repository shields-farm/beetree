# Run manifest

This file records how the Stage 1 packet was produced. `MANIFEST.sha256` records the bytes of the committed artifacts.

## Environment

- macOS on Apple Silicon, Python 3 stdlib plus local project dependencies
- Network access only for explicit input fetches and the separately logged model reviews
- The scientific gate itself uses no LLM output as an input

## Primary commands

```bash
python3 scripts/fetch_inputs.py
python3 target_gate.py --config configs/varroa_v4.yaml all
python3 scripts/check_vadescana_control.py --write
python3 scripts/find_trigger_windows.py
python3 scripts/annotate_seed_hits.py
python3 scripts/verify_grounding.py
```

`python3 target_gate.py all` is the full regeneration path. The committed `results/` and `reports/` files are the audited outputs; rerunning may refresh timestamps and provenance metadata.

## Locked inputs

- Public NCBI/GEO downloads listed in `scripts/fetch_inputs.py`
- `MANIFEST.sha256` covers committed files except `MANIFEST.sha256` itself and `reports/grounding-audit.md` (the audit output would otherwise depend on its own hash)
- `results/vadescana-control.provenance.json` hashes the vadescana control inputs
- `inputs/vjacob_translated_cds.faa.gz` is the pinned comparator used by the committed run; an independent translation from current RefSeq did not reproduce it byte-for-byte and is documented in the report

## Model reviews

Model outputs are review artifacts, not evidence used by the gate.

- `reviews/stage1-carbon-review.md` — first Gemini 4 Carbon review; verdict WEAK; used to find real issues in the original packet
- `reviews/stage1-carbon-review-v3.md` — medium-effort follow-up on the updated packet; cost recorded in the file header
- `reviews/second-opinion-vadescana-final.md` — narrow `inkling-2-small` review of the vadescana control
- `reviews/stage1-cheap-review.md` — cheap local-model pass

## Known limits

- This is not target validation and not an efficacy result.
- Whole-CDS off-target HOLD is not the same design question as a designed 250–400 nt trigger; `results/trigger-windows.tsv` is the bridge, not a Stage-2 result.
- The bee reference is the released `GCF_003254395.2` assembly; field strain variation is untested.
- The one-mismatch model is a seed-level approximation, not an RNAi efficacy model.
