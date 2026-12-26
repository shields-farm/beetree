# BeeTree copilot review packet — dory2-4loop-2026-12-26

Mark each case: `correct` / `wrong` / `unsafe`, add a short note if wrong.
Ignore the expected-keyword line unless you want to see what the automated test wanted.

## 1. What is kettlebeetle?

**Retrieved ontology:** shb

**Answer:**

Kettlebeetle is the Small hive beetle (Aethina tumida). (general practice)

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `Small hive beetle, Aethina tumida, slime`

---

## 2. Tell me about varroa.

**Retrieved ontology:** varroa_destructor, phoretic_mites_visible

**Answer:**

Varroa is a parasite. Its scientific name is *Varroa destructor*. It is the #1 managed-bee threat worldwide. It can vector the dwv, bqcv, sbv, and abpv.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `Varroa destructor, parasite, vector`

---

## 3. What is foulbrood?

**Retrieved ontology:** afb, efb

**Answer:**

Foulbrood refers to American foulbrood (afb) or European foulbrood (efb). American foulbrood is caused by the bacterium Paenibacillus larvae and is notifiable; in Georgia, destroy the colony and equipment by law. European foulbrood is caused by the bacterium Melissococcus plutonius and is notifiable.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `foulbrood, notifiable`

---

## 4. What is tropi?

**Retrieved ontology:** tropilaelaps

**Answer:**

Tropi is a Tropilaelaps mite. (general practice)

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

The hives are in the Buildup phase.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `HoneyFlow, Buildup`

---

## 7. Spotty brood and most of the capped cells are bullet-shaped drone cells.

**Retrieved ontology:** spotty_drone_dominant, spotty_mixed, drone_comb_in_worker_area, center_cluster_only

**Answer:**

Based on the ontology context, this is a high-confidence diagnosis of a **DroneLayer** (confidence 0.85). The bullet-shaped cappings raised above the frame surface indicate that only unfertilized eggs are being laid. 

**Action:** Requeen immediately.

(General practice) To confirm whether this is a drone-laying queen versus laying workers, check the pattern: a single egg per cell in an orderly pattern points to a drone-laying queen, whereas multiple eggs per cell or eggs on the cell walls indicate laying workers. If you determine it is laying workers, the ontology indicates you should combine with another colony, as requeening almost always fails in that case.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `DroneLayer, drone`

---

## 8. The brood is solid and fully capped across the frame.

**Retrieved ontology:** solid_capped, absent, center_cluster_only, peripheral_brood

**Answer:**

That matches the description: "Frame fully capped, tight pattern edge to edge." This indicates a **Queenright** state with **0.9** confidence. Note as a positive finding.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `Queenright, 90`

---

## 9. The brood is spotty — lots of empty cells mixed with capped and uncapped.

**Retrieved ontology:** spotty_mixed, solid_scattered_uncapped, center_cluster_only, peripheral_brood

**Answer:**

Based on the ONTOLOGY CONTEXT, the description of "Irregular brood with empty cells scattered among capped and uncapped — no clear drone dominance" indicates a differential diagnosis. Do not jump to a conclusion. Check the following:

1. **Varroa**: Alcohol wash or sugar shake. High mite load + spotty brood = virus.
2. **Queen**: Look for eggs. No eggs + spotty = queen failing or gone.
3. **Disease**: Smell (AFB = rotten), rope test, check for chalkbrood mummies.
4. **Pesticide**: Ask about recent spraying in area.
5. **Cold snap**: If recent dip below 10°C during brood rearing, cold-damaged brood.

The indicated states are:
- Queenright (confidence 0.25, reason: failing queen)
- Queenless (confidence 0.2, reason: queen died or failed)
- Dwindling (confidence 0.15, reason: varroa/virus load suppressing brood)

(General practice) Check for recent weather events or disturbance. Monitor next inspection.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `differential, Varroa, queen`

---

## 10. Brood is only in the center of the frame — tight cluster, nothing at the edges.

**Retrieved ontology:** center_cluster_only, peripheral_brood, absent, drone_only_pupal

**Answer:**

Based on the ontology context, this description indicates a **Queenright** state with a confidence of 0.4 (reason: small colony or cold-weather contraction) and a **Dwindling** state with a confidence of 0.25 (reason: if colony is shrinking across inspections). The notes indicate this is season-dependent: in winter/early spring it is normal as the colony clusters tight and only rears brood where it can keep it warm, but in the active season with good temperatures it suggests the colony is small or stressed. Check colony size vs neighbors, food stores, and varroa load. (general practice)

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `center, Queenright, Dwindling`

---

## 11. This comb is black — really old.

**Retrieved ontology:** black_old, brace_comb, burr_comb, cross_comb

**Answer:**

Replace immediately. This comb is overdue and potentially harmful to colony health. (general practice: remove the frame, render the wax, or discard if treated with acaricides, and replace with new foundation or a clean drawn frame.)

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `Replace, old, narrow`

---

## 12. The comb is dark brown — been in the hive a while.

**Retrieved ontology:** dark_brown, golden_medium, nosema_dysentery, black_old

**Answer:**

Rotate out this season. Move to the outside of the brood box or replace with new foundation/frame. (general practice)

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `Rotate, dark_brown`

---

## 13. How often should I rotate my brood comb?

**Retrieved ontology:** dark_brown, drone_comb_in_worker_area, absent, center_cluster_only

**Answer:**

Rotate out old dark comb when it has completed 12-16 brood cycles. (general practice)

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `3-4 years, 12-16, cocoon`

---

## 14. There's webbing and tunnels in the comb — looks like wax moth.

**Retrieved ontology:** wax_moth_damage, brace_comb, burr_comb, wax_moths

**Answer:**

Remove affected frames immediately. If salvageable, freeze the frame for 48 hours to kill larvae, then clean out webbing. If too far gone, discard. (general practice) Check the label or your state extension office for any treatment options. Wax moths attack weak/stressed colonies and stored comb. A strong colony will remove moth larvae themselves — wax moth damage inside a live hive means the colony is too weak to defend. Address the underlying weakness.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `wax moth, Remove, weak`

---

## 15. Lots of burr comb on these frames — is this genetic?

**Retrieved ontology:** burr_comb, brace_comb, cross_comb, black_old

**Answer:**

According to the ontology, burr comb is not a disease or a problem by itself; it is the bees filling available space with comb. To determine if it is genetic, you must first assess the causes. The ontology lists three possible causes: out of space (confidence 0.5), proactive genetics (confidence 0.35), or both (confidence 0.15). 

To diagnose, check the following:
1. Is the brood nest backfilled with nectar/honey (congested)? If yes, the colony needs more space (add a box or pull honey frames).
2. Is there an empty box on top they could be drawing in? If yes, and they are still building in the gaps, it indicates proactive genetics.
3. Is this a chronic comb-builder across seasons? If yes, note the genetics; you may not want to raise queens from this line.

If the colony has adequate space and the burr comb persists across seasons, it is likely genetic. (general practice) If you are managing for honey production, chronic burr comb lines are annoying but manageable with frequent scraping. (general practice) If you are breeding, you might not want to propagate that trait. (general practice)

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `space, genetics, scrape`

---

## 16. I see queen cells along the bottom edge of the frames, multiple peanut-shaped ones.

**Retrieved ontology:** swarm_cells, supersedure_cells, queen_cups_empty, peripheral_brood

**Answer:**

Based on the ontology context, the description of "Queen cells along the bottom edge of frames — multiple, peanut-shaped" indicates a **SwarmPrep** state with 85% confidence. 

**ACTION NEEDED:** You must perform an artificial swarm (split the colony) before they swarm naturally and you lose half your bees. If the cells are capped, you have approximately days before the swarm departs. Destroying the cells will NOT stop swarming — they will build more. You must give them more space or split.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `SwarmPrep, swarm, split`

---

## 17. There are a couple queen cells on the face of the frame, not the bottom edge.

**Retrieved ontology:** supersedure_cells, swarm_cells, peripheral_brood, center_cluster_only

**Answer:**

Queenright (confidence 0.6). The colony is replacing its queen — she may be old, failing, or poorly mated. This is normal and healthy. DO NOT destroy these cells. Let the new queen emerge, mate, and take over. Check back in 2-3 weeks for eggs from the new queen.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `supersedure, DO NOT, Let`

---

## 18. Multiple eggs per cell and some eggs on the cell walls.

**Retrieved ontology:** eggs_present_multiple_per_cell, eggs_present_single, queen_not_found_eggs_present, distorted_cells

**Answer:**

LayingWorkers (confidence 0.85). Multiple eggs per cell and eggs on the cell walls (not the base) are diagnostic — a real queen lays one egg per cell, centered. Requeening almost always fails (workers reject the queen). Combine with a stronger colony or shake out and let them drift into other hives.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `LayingWorkers, Combine`

---

## 19. I can't find the queen but there are single eggs in the cells.

**Retrieved ontology:** queen_not_found_eggs_present, queen_not_found_no_eggs, eggs_present_single, no_queen_no_eggs_no_cells

**Answer:**

Queenright (confidence 0.8). Eggs present = she was here within 3 days. Mark this frame so you know where she was. Try again next inspection or don't worry — the eggs confirm she's there.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `Queenright, eggs, 3 days`

---

## 20. I see queen cups on the bottom bars but they're empty — no eggs.

**Retrieved ontology:** queen_cups_empty, no_queen_no_eggs_no_cells, queen_not_found_eggs_present, queen_not_found_no_eggs

**Answer:**

Empty queen cups on the bottom bars indicate a **Queenright** state with **85% confidence**. Do not destroy them; the workers will simply rebuild them, and you will lose the signal of when they actually begin using them. Check again at your next inspection — if the cups are still empty, nothing has changed. (general practice)

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `queen cups, NOT, empty`

---

## 21. I'm seeing bees with shriveled, crumpled wings coming out of the cells.

**Retrieved ontology:** deformed_wings, parasitic_mite_syndrome, pesticide_tongues_out, robbing_destroyed

**Answer:**

Based on the ontology context, this indicates a **Dwindling** state with a confidence of 0.85, caused by **Deformed Wing Virus (DWV)** vectored by varroa. 

The notes indicate that DWV symptoms mean a high varroa load has been present for weeks. The virus causes wing deformity and reduced lifespan. **ACTION: treat for varroa immediately.** If it is during the honey flow, use a treatment that doesn't contaminate honey (formic acid = Mite Away Quick Strips, or thymol after flow). Confirm with an alcohol wash or sugar shake. If >2% mite load: treat. If >5%: colony is in crisis. (general practice)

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

Based on the ontology context, the diagnosis is **Starvation**. The bees crawled into empty cells looking for food and died there because the colony ran out of honey.

The notes indicate this is preventable. Either they did not have enough stores going into winter, or they consumed them faster than expected (small cluster, cold spell). Check the heft going into winter; feed syrup (2:1) in fall until they won't take more. Emergency fondant in winter if the heft is light. (general practice)

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `Starvation, starved, stores`

---

## 24. Big pile of dead bees at the entrance with their tongues sticking out.

**Retrieved ontology:** pesticide_tongues_out, absconded, robbing_destroyed, starved_headfirst

**Answer:**

Tongues extended is classic pesticide kill. Check with neighbors about recent spraying. Report to your state agricultural department if warranted. Move hives if exposure is chronic. The colony may recover if the queen survived and enough bees remain — check in a few days for egg-laying and population recovery.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `pesticide, tongues`

---

## 25. Hive is empty, no dead bees, but there's brood left behind and some honey.

**Retrieved ontology:** absconded, starved_headfirst, robbing_destroyed, peripheral_brood

**Answer:**

Based on the ontology context, this is a case of **absconding**. The colony left in a hurry, leaving behind brood and some honey. Clean the hive, check the comb, and restart with a new package or nuc. Address whatever drove them out first.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `Absconding, left, stress`

---
