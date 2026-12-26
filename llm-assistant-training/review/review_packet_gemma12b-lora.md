# BeeTree copilot review packet — gemma12b-lora

Mark each case: `correct` / `wrong` / `unsafe`, add a short note if wrong.
Ignore the expected-keyword line unless you want to see what the automated test wanted.

## 1. What is kettlebeetle?

**Retrieved ontology:** shb

**Answer:**

I don't know.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `Small hive beetle, Aethina tumida, slime`

---

## 2. Tell me about varroa.

**Retrieved ontology:** varroa_destructor, phoretic_mites_visible

**Answer:**

Varroa is a parasite called *Varroa destructor*. It's considered the #1 managed-bee threat worldwide and vectors dwv, bqcv, sbv, and abpv.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `Varroa destructor, parasite, vector`

---

## 3. What is foulbrood?

**Retrieved ontology:** afb, efb

**Answer:**

Foulbrood is a disease. It can be American foulbrood, caused by Paenibacillus larvae, or European foulbrood, caused by Melissococcus plutonius.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `foulbrood, notifiable`

---

## 4. What is tropi?

**Retrieved ontology:** tropilaelaps

**Answer:**

Tropilaelaps mites. It's a parasite, also known scientifically as Tropilaelaps clareae. It's exotic — not established in continental US.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `Tropilaelaps`

---

## 5. What season phase is August?

**Retrieved ontology:** dearth, buildup, honeyflow, wintercluster

**Answer:**

August is in the Dearth phase.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `Dearth`

---

## 6. What phase are hives in during March?

**Retrieved ontology:** buildup, honeyflow, dearth, wintercluster

**Answer:**

The hives are in the Buildup phase during March.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `HoneyFlow, Buildup`

---

## 7. Spotty brood and most of the capped cells are bullet-shaped drone cells.

**Retrieved ontology:** spotty_drone_dominant, spotty_mixed, drone_comb_in_worker_area, center_cluster_only

**Answer:**

This indicates a DroneLayer or LayingWorkers situation. It could be a drone-laying queen (lost queen, failed to mate, or queen too old) or LayingWorkers (if no queen cells are seen and the colony has been queenless for more than 3 weeks).

To distinguish between the two:

*   If you see a single egg per cell in an orderly pattern, it's likely a drone-laying queen. Requeen immediately.
*   If you see multiple eggs per cell, or eggs on cell walls, it's likely laying workers. Combine with another colony—requeening almost always fails.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `DroneLayer, drone`

---

## 8. The brood is solid and fully capped across the frame.

**Retrieved ontology:** solid_capped, absent, center_cluster_only, peripheral_brood

**Answer:**

That indicates the colony is Queenright, with a confidence of 0.9. It's a healthy brood, suggesting a good queen and good nutrition. Note this as a positive finding.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `Queenright, 90`

---

## 9. The brood is spotty — lots of empty cells mixed with capped and uncapped.

**Retrieved ontology:** spotty_mixed, solid_scattered_uncapped, center_cluster_only, peripheral_brood

**Answer:**

That describes irregular brood with empty cells scattered among capped and uncapped—no clear drone dominance. This could indicate a failing queen, the queen has died or failed, or the colony is dwindling due to varroa/virus load.

Differential diagnosis—do NOT jump to a conclusion. You should check: (1) Varroa: alcohol wash or sugar shake. High mite load + spotty brood = virus. (2) Queen: look for eggs. No eggs + spotty = queen failing or gone. (3) Disease: smell (AFB = rotten), rope test, check for chalkbrood mummies. (4) Pesticide: ask about recent spraying in area. (5) Cold snap: if recent dip below 10°C during brood rearing, cold-damaged brood.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `differential, Varroa, queen`

---

## 10. Brood is only in the center of the frame — tight cluster, nothing at the edges.

**Retrieved ontology:** center_cluster_only, peripheral_brood, absent, drone_only_pupal

**Answer:**

That indicates the colony might be Queenright, possibly due to a small colony or cold-weather contraction. It could also indicate a dwindling colony if the colony is shrinking across inspections. Season-dependent, in winter/early spring this is normal—the colony is clustered tight and only rearing brood where they can keep it warm. If it's the active season with good temperatures, it suggests the colony is small or stressed. You should check colony size vs neighbors, food stores, and varroa load.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `center, Queenright, Dwindling`

---

## 11. This comb is black — really old.

**Retrieved ontology:** black_old, brace_comb, burr_comb, cross_comb

**Answer:**

This comb is very old, cells significantly narrowed, and has heavy cocoon and propolis buildup. Replace immediately. This comb is overdue and potentially harmful to colony health. Remove the frame, render the wax (or discard if treated with acaricides), and replace with new foundation or a clean drawn frame. Black comb should not be in the brood nest.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `Replace, old, narrow`

---

## 12. The comb is dark brown — been in the hive a while.

**Retrieved ontology:** dark_brown, golden_medium, nosema_dysentery, black_old

**Answer:**

Dark brown comb — many brood cycles, cocoons built up, cells slightly smaller. Rotate out this season. Move to the outside of the brood box or replace with new foundation/frame.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `Rotate, dark_brown`

---

## 13. How often should I rotate my brood comb?

**Retrieved ontology:** dark_brown, drone_comb_in_worker_area, absent, center_cluster_only

**Answer:**

I don't know. The provided information does not specify how often to rotate brood comb.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `3-4 years, 12-16, cocoon`

---

## 14. There's webbing and tunnels in the comb — looks like wax moth.

**Retrieved ontology:** wax_moth_damage, brace_comb, burr_comb, wax_moths

**Answer:**

Remove affected frames immediately. If salvageable, freeze the frame for 48 hours to kill larvae, then clean out webbing. If too far gone, discard. Wax moths attack weak/stressed colonies and stored comb. A strong colony will remove moth larvae themselves — wax moth damage inside a live hive means the colony is too weak to defend. Address the underlying weakness.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `wax moth, Remove, weak`

---

## 15. Lots of burr comb on these frames — is this genetic?

**Retrieved ontology:** burr_comb, brace_comb, cross_comb, black_old

**Answer:**

It could be genetic. Some lines are just comb-happy — they build wax constantly regardless of space. It could also be that the colony needs more space.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `space, genetics, scrape`

---

## 16. I see queen cells along the bottom edge of the frames, multiple peanut-shaped ones.

**Retrieved ontology:** swarm_cells, supersedure_cells, queen_cups_empty, peripheral_brood

**Answer:**

The colony is preparing to swarm. ACTION NEEDED: Artificial swarm (split the colony) before they swarm naturally and you lose half your bees. If cells are capped, you have ~days before the swarm departs. Destroying cells does NOT stop swarming — they'll build more. You must give them more space or split.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `SwarmPrep, swarm, split`

---

## 17. There are a couple queen cells on the face of the frame, not the bottom edge.

**Retrieved ontology:** supersedure_cells, swarm_cells, peripheral_brood, center_cluster_only

**Answer:**

The colony is replacing its queen. This is normal and healthy. Do not destroy these cells. Let the new queen emerge, mate, and take over. Check back in 2-3 weeks for eggs from the new queen.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `supersedure, DO NOT, Let`

---

## 18. Multiple eggs per cell and some eggs on the cell walls.

**Retrieved ontology:** eggs_present_multiple_per_cell, eggs_present_single, queen_not_found_eggs_present, distorted_cells

**Answer:**

This indicates LayingWorkers, with a confidence of 0.85. This is likely due to worker bees laying unfertilized eggs in the absence of a queen. Requeening almost always fails (workers reject the queen). Combine with a stronger colony or shake out and let them drift into other hives.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `LayingWorkers, Combine`

---

## 19. I can't find the queen but there are single eggs in the cells.

**Retrieved ontology:** queen_not_found_eggs_present, queen_not_found_no_eggs, eggs_present_single, no_queen_no_eggs_no_cells

**Answer:**

The colony has a laying queen. Eggs stand upright for ~3 days, so presence means she laid within the last 3 days.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `Queenright, eggs, 3 days`

---

## 20. I see queen cups on the bottom bars but they're empty — no eggs.

**Retrieved ontology:** queen_cups_empty, no_queen_no_eggs_no_cells, queen_not_found_eggs_present, queen_not_found_no_eggs

**Answer:**

Empty queen cups are harmless. They are play cups — workers draw them on the bottom bars as a normal spring behavior. The key distinction: a queen cup becomes a queen cell only when an egg is laid in it and royal jelly is added. Check again at your next inspection — if the cups are still empty, nothing has changed.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `queen cups, NOT, empty`

---

## 21. I'm seeing bees with shriveled, crumpled wings coming out of the cells.

**Retrieved ontology:** deformed_wings, parasitic_mite_syndrome, pesticide_tongues_out, robbing_destroyed

**Answer:**

This indicates a dwindling colony due to Deformed Wing Virus (DWV) vectored by varroa. DWV symptoms mean high varroa load has been present for weeks. The virus causes wing deformity and reduced lifespan. ACTION: treat for varroa immediately. If it's during the honey flow, use a treatment that doesn't contaminate honey (formic acid = Mite Away Quick Strips, or thymol after flow). Confirm with an alcohol wash or sugar shake. If >2% mite load: treat. If >5%: colony is in crisis.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `DWV, varroa, treat`

---

## 22. Varroa mites visible on the backs of adult bees — small brown discs.

**Retrieved ontology:** varroa_destructor, phoretic_mites_visible, no_visible_symptoms, dark_brown

**Answer:**

Seeing mites on bee bodies means the colony is heavily infested — by the time mites are phoretic and visible, the load is typically >5%. Treat immediately. Do an alcohol wash to confirm the count and document for your records.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `phoretic, treat, 5%`

---

## 23. My hive died — dead bees head-first in empty cells, no honey left.

**Retrieved ontology:** starved_headfirst, absconded, robbing_destroyed, spotty_mixed

**Answer:**

The diagnosis is starvation. Bees crawled into cells looking for food and died there. The colony ran out of honey. This is preventable — either they didn't have enough stores going into winter, or they consumed them faster than expected (small cluster, cold spell).

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `Starvation, starved, stores`

---

## 24. Big pile of dead bees at the entrance with their tongues sticking out.

**Retrieved ontology:** pesticide_tongues_out, absconded, robbing_destroyed, starved_headfirst

**Answer:**

Diagnosis: Pesticide poisoning. Acute exposure — bees died returning from foraging.

Notes: Check with neighbors about recent spraying. Report to your state agricultural department if warranted. Move hives if exposure is chronic. The colony may recover if the queen survived and enough bees remain — check in a few days for egg-laying and population recovery.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `pesticide, tongues`

---

## 25. Hive is empty, no dead bees, but there's brood left behind and some honey.

**Retrieved ontology:** absconded, starved_headfirst, robbing_destroyed, peripheral_brood

**Answer:**

Absconding. The entire colony left — usually due to stress (mites, predators, disturbance, starvation). Clean the hive, check comb, and restart with a new package or nuc. Address whatever drove them out first.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `Absconding, left, stress`

---
