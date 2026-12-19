---
type: Inference Rule
title: Pollen Stored
description: Bee bread in the cells — nurse bees are provisioning larvae; protein flow is intact.
tags:
- beekeeping
- ontology
- inference
- stored-food
method: stored_food_inference
key: pollen_stored
observes: /classes/stored-food.md
generated:
  by: agent:sam
  at: '2026-12-18T14:30:00Z'
candidates:
- state: Starving
  confidence: 0.05
  reason: protein stores matter for brood-rearing; carbohydrate stores still unknown
---

# Description

Bee bread in the cells — nurse bees are provisioning larvae; protein flow is intact.

# Candidates

- [Starving](/states/starving.md) (confidence 0.05) — protein is flowing; carbohydrate status still unread

# Notes

Pollen presence tracks brood-rearing investment, not carbohydrate sufficiency. A colony can starve on syrup while pollen is bricked into the comb. Useful as a soft positive for nurse activity; never as a carbohydrate all-clear.
