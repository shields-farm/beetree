---
type: Ontology Class
title: PhotoSubject
tags:
- beekeeping
- ontology
- vision
key: PhotoSubject
description: What the photo actually shows, before any inference is attempted. Guards the inference layer from reasoning over frames that are not frames (queen macro shots, bee clusters without comb, unrelated images). A photo-subject of anything other than `frame` invalidates brood/queen/comb/stored-food inference for that photo; treat those cue outputs as noise.
kind_enum:
- frame
- cluster_no_frame
- queen_closeup
- not_bees
---

# Definition

What the photo actually shows. Every frame inference cue in this bundle assumes `photo_subject = frame`; this class exists so a vision pipeline can say "there is no frame here" instead of hallucinating comb readings from a macro portrait.

# Values

- `frame` — a hive frame (or comb held outside the hive) dominates the image: comb cells legible, frame edges visible or strongly implied.
- `cluster_no_frame` — honeybees covering comb or a surface, but no usable frame geometry; useful for "how dense is the cluster", useless for brood pattern.
- `queen_closeup` — a queen in close-up, comb/context not the subject. Record as a `queen-spotted-*` cue if the queen is visible at sufficient resolution; do **not** run brood/comb cues on this frame.
- `not_bees` — the image is not bees (or too degraded to tell). No cue may fire.

# Notes

This class is produced by the vision front-end, not by an inspection. It is the one attribute every downstream consumer may rely on before reading anything else: no `photo_subject` → no inference. It deliberately has no `queen_closeup_if_counted` sub-variants and no "mixed" bucket; if a frame both shows a queen and readable comb, label it `frame` and let the queen cue fire — the close-up case is only for images where comb is unreadable.
