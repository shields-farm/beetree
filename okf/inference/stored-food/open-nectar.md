---
type: Inference Rule
title: Open Nectar
description: Uncapped nectar in the cells — inflow is in progress; not yet a durable store.
tags:
- beekeeping
- ontology
- inference
- stored-food
method: stored_food_inference
key: open_nectar
observes: /classes/stored-food.md
generated:
  by: agent:sam
  at: '2026-12-18T14:30:00Z'
candidates:
- state: Starving
  confidence: 0.1
  reason: nectar is being processed, not stored yet
---

# Description

Uncapped nectar in the cells — inflow is in progress, not a sealed reserve.

# Candidates

- [Starving](/states/starving.md) (confidence 0.1) — nectar is being processed, not stored yet

# Notes

Heavy nectar inflow + dearth in forage arc forecasts = incoming swarm pressure; watch population. Do not read open nectar as "the colony will not starve" — it evaporates from open cells if flow stops.
