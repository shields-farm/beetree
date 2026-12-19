---
type: Inference Rule
title: Empty Cells
description: Open, empty cells dominate the frame — no brood, no stores worth counting.
tags:
- beekeeping
- ontology
- inference
- stored-food
method: stored_food_inference
key: empty_cells
observes: /classes/stored-food.md
generated:
  by: agent:sam
  at: '2026-12-18T14:30:00Z'
candidates:
- state: Starving
  confidence: 0.4
  reason: no reserves visible on this frame
  reason_if_winter: out-of-season emptiness on brood frames is a starvation alarm
---

# Description

Open, empty cells dominate the frame — no brood, no stores worth counting.

# Candidates

- [Starving](/states/starving.md) (confidence 0.4) — no reserves visible on this frame; deep-winter emptiness is the loud version of this cue

# Notes

Ambiguous by itself: a drawn frame awaiting nectar during a flow is also "empty". Read it with the calendar and with adjacent frames before acting — feed if dearth, pass if a flow is on. Feed weighting: 0.4 here is a prompt to look, not to feed yet.
