---
type: Ontology Class
title: StoredFood
tags:
- beekeeping
- ontology
- vision
key: StoredFood
description: What is stored in the open cells of the frame — capped honey, open nectar, or stored pollen — versus empty storage comb. The storage-side counterpart to BroodPattern; straight off a photo as a first-class observation, without having to first squint through the brood lens.
kind_enum:
- capped_honey
- open_nectar
- pollen_stored
- empty_cells
---

# Definition

Frame-face observation of stored resources. The vision front-end (e.g. the comb-colour map in bee-frame-analyzer) classifies each visible cell into one of these; the `stored_food_inference` block turns that into Starving-risk signal.

# Values

- `capped_honey` — sealed honey cells (raised, wax-coloured caps).
- `open_nectar` — uncapped nectar, glossy, low viscosity dome.
- `pollen_stored` — bee bread cells, typically multicoloured and slightly sunken.
- `empty_cells` — open, unfilled cells dominating the frame.

# Notes

Capped honey and capped brood are routinely confused by both humans and models; check against the brood cues and cell cap geometry before labelling on a photo. A frame of `capped_honey` with no queen read is not evidence of a queenless/laying-worker colony — stores say nothing about reproduction.
