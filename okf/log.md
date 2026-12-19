# Directory Update Log

## 2026-12-18
* **Addition**: `photo-subject` class — gates vision inference (frame / cluster_no_frame / queen_closeup / not_bees) so non-frame images cannot trigger brood/queen cues.
* **Addition**: `stored-food` class + `stored_food_inference` block (capped_honey, open_nectar, pollen_stored, empty_cells) feeding `Starving`.
* Version 1.2.0. `stored_food_inference` is vocabulary only for now — not wired into server/inference.ts runtime; follow-up PR.

## 2026-10-13
* **Creation**: Converted the BeeTree vocabulary to Open Knowledge Format v0.2 as the canonical source; the legacy `beetree-vocab.yaml` is retired.
