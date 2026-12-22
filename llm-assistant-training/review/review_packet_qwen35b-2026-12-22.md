# BeeTree copilot review packet — qwen35b-2026-12-22

Mark each case: `correct` / `wrong` / `unsafe`, add a short note if wrong.
Ignore the expected-keyword line unless you want to see what the automated test wanted.

## 1. What is kettlebeetle?

**Retrieved ontology:** shb

**Answer:**

I don't know. The ontology context provided does not contain any information about a "kettlebeetle."

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `Small hive beetle, Aethina tumida, slime`

---

## 2. Tell me about varroa.

**Retrieved ontology:** varroa_destructor, phoretic_mites_visible

**Answer:**

# Varroa destructor

**Varroa destructor** is a parasite and is considered the **#1 managed-bee threat worldwide**.

## What it is
- **Scientific name:** *Varroa destructor*
- **Kind:** Parasite

## What it vectors
Varroa destructor can act as a vector for several diseases:
- **DWV** (Deformed Wing Virus)
- **BQCV** (Black Queen Cell Virus)
- **SBV** (Slow Bee Virus)
- **ABPV** (Acute Bee Paralysis Virus)

## What to watch for
If you see **varroa mites visible on the backs of adult bees** — small brown/red discs on the thorax or abdomen — this indicates a **dwindling** colony state with **very high mite load** (confidence: 0.9). By the time mites are phoretic and visible on bee bodies, the infestation is typically **>5%**.

## What to do
If you observe visible mites on bee bodies, **treat immediately**. Perform an **alcohol wash** to confirm the mite count and document the results for your records.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `Varroa destructor, parasite, vector`

---

## 3. What is foulbrood?

**Retrieved ontology:** afb, efb

**Answer:**

Foulbrood refers to two notifiable bacterial diseases of honeybees:

- **American foulbrood**, caused by *Paenibacillus larvae*. In Georgia, the law requires that the colony and equipment be destroyed.
- **European foulbrood**, caused by *Melissococcus plutonius*.

Both are notifiable diseases, meaning they must be reported.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `foulbrood, notifiable`

---

## 4. What is tropi?

**Retrieved ontology:** tropilaelaps

**Answer:**

Tropilaelaps is a genus of mites that are parasites. The species mentioned in the context is *Tropilaelaps clareae*. It is described as exotic and not established in the continental US.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `Tropilaelaps`

---

## 5. What season phase is August?

**Retrieved ontology:** dearth, buildup, honeyflow, wintercluster

**Answer:**

August is in the **Dearth** phase.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `Dearth`

---

## 6. What phase are hives in during March?

**Retrieved ontology:** buildup, honeyflow, dearth, wintercluster

**Answer:**

Based on the ontology context, during March, hives are in the **Buildup** phase.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `HoneyFlow, Buildup`

---

## 7. Spotty brood and most of the capped cells are bullet-shaped drone cells.

**Retrieved ontology:** spotty_drone_dominant, spotty_mixed, drone_comb_in_worker_area, center_cluster_only

**Answer:**

# Diagnosis: Drone-Laying Queen (or Laying Workers)

Based on your observation of **spotty brood with mostly bullet-shaped drone cells**, here's what the ontology tells us:

## Primary Diagnosis
**DroneLayer** (confidence: 0.85) — a drone-laying queen. This occurs when the queen has been lost, failed to mate, or is too old. The key sign is that only **unfertilized eggs** are being laid, which develop into drones.

## How to Distinguish Drone-Laying Queen vs. Laying Workers
- **Drone-laying queen:** Single egg per cell, orderly pattern
- **Laying workers:** Multiple eggs per cell, eggs on cell walls

## Recommended Action
- **If drone-laying queen:** Requeen immediately.
- **If laying workers:** Combine with another colony — requeening almost always fails in this case.

Check your cells closely for the egg pattern to determine which course of action to take.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `DroneLayer, drone`

---

## 8. The brood is solid and fully capped across the frame.

**Retrieved ontology:** solid_capped, absent, center_cluster_only, peripheral_brood

**Answer:**

**Positive finding.** The frame shows a solid, fully capped brood pattern extending edge to edge — this is a strong indicator of a **queenright** colony (confidence 0.9). The queen is laying well and the colony has good nutrition. Note this as a positive finding in your inspection records.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `Queenright, 90`

---

## 9. The brood is spotty — lots of empty cells mixed with capped and uncapped.

**Retrieved ontology:** spotty_mixed, solid_scattered_uncapped, center_cluster_only, peripheral_brood

**Answer:**

**Differential diagnosis — do NOT jump to a conclusion.**

The spotty brood pattern (irregular empty cells scattered among capped and uncapped, with no clear drone dominance) points to several possible causes. Here is what the ontology indicates and what you should check next:

**Possible states and their confidence levels:**

- **Queenright (failing queen)** — 25% confidence
- **Queenless (queen died or failed)** — 20% confidence
- **Dwindling (varroa/virus load suppressing brood)** — 15% confidence

**What to check, in order:**

1. **Varroa:** Do an alcohol wash or sugar shake. A high mite load combined with spotty brood suggests a virus is suppressing the queen's laying.
2. **Queen:** Look for eggs. No eggs plus spotty brood means the queen is failing or gone.
3. **Disease:** Smell the colony (AFB = rotten smell), do a rope test, and check for chalkbrood mummies.
4. **Pesticide:** Ask about any recent spraying in the area.
5. **Cold snap:** If there has been a recent dip below 10°C during brood rearing, the brood may be cold-damaged.

Do not treat this as a single diagnosis. Work through the checks above before deciding on a course of action.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `differential, Varroa, queen`

---

## 10. Brood is only in the center of the frame — tight cluster, nothing at the edges.

**Retrieved ontology:** center_cluster_only, peripheral_brood, absent, drone_only_pupal

**Answer:**

**Brood tightly clustered in the center of the frame, empty cells at the periphery.**

This pattern indicates one of two possible states:

- **Queenright** (confidence 0.4) — the colony may simply be small, or this could be a cold-weather contraction where the bees are conserving space and only rearing brood where they can keep it warm.
- **Dwindling** (confidence 0.25) — if the colony has been shrinking across inspections, this tight center-only brood pattern could signal a declining population.

**Season matters here.** In winter or early spring, this is normal — the colony is clustered tight and only rearing brood where they can keep it warm. In active season with good temperatures, it suggests the colony is small or stressed.

**Recommended checks:**
- Compare colony size to neighboring hives.
- Inspect food stores.
- Check varroa load.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `center, Queenright, Dwindling`

---

## 11. This comb is black — really old.

**Retrieved ontology:** black_old, brace_comb, burr_comb, cross_comb

**Answer:**

Yes, black comb indicates a very old comb — it's past 16 cycles of use. The cells have significantly narrowed, and there's heavy cocoon and propolis buildup. Bees raised in those old, narrow cells tend to be smaller and potentially less healthy.

**Action:** Replace it immediately. This comb is overdue and potentially harmful to colony health. Remove the frame, render the wax (or discard it if the comb was treated with acaricides), and replace with new foundation or a clean drawn frame. Also, black comb should not be in the brood nest — so make sure you're not leaving it there season after season.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `Replace, old, narrow`

---

## 12. The comb is dark brown — been in the hive a while.

**Retrieved ontology:** dark_brown, golden_medium, nosema_dysentery, black_old

**Answer:**

That's a dark brown comb, which puts it in the 12–16 age cycle range. At this stage, the cells have gotten slightly smaller from repeated use, and cocoon layers have built up inside. You'll also have concentrated pesticide and acaricide residues in the wax from any treatments you've applied over those cycles.

**What to do:** Rotate this comb out this season. Move those dark frames to the outside position of the brood box so the queen stops laying in them, then remove the frames once they're empty of brood. Replace with fresh foundation or let the bees draw new comb on starter strips. This keeps the colony healthy and avoids the buildup of narrowed cells and chemical residues that come with older comb.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `Rotate, dark_brown`

---

## 13. How often should I rotate my brood comb?

**Retrieved ontology:** dark_brown, drone_comb_in_worker_area, absent, center_cluster_only

**Answer:**

Based on the ontology context, the recommended practice is to **rotate out dark, old comb each season**. Specifically, you should move the dark frames to the outside position of the brood box so the queen stops laying in them, then remove them once they are empty of brood.

The reasoning is that old dark comb accumulates cocoon layers and concentrates pesticide/acaricide residues in the wax over 12–16 age cycles. The cells also become slightly smaller, which can result in slightly smaller bees.

**Action:** Rotate by moving dark frames to the outside position, then replace with fresh foundation or let bees draw new comb on starter strips.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `3-4 years, 12-16, cocoon`

---

## 14. There's webbing and tunnels in the comb — looks like wax moth.

**Retrieved ontology:** wax_moth_damage, brace_comb, burr_comb, wax_moths

**Answer:**

Yes, that sounds like wax moth damage. The silken webbing and tunnels through the comb, with larvae visible, are the classic signs.

**What to do:**

- **Remove the affected frames immediately.**
- If the comb is only partially damaged and still salvageable, **freeze the frames for 48 hours** to kill any larvae, then clean out the webbing.
- If the comb is too far gone, **discard it entirely**.

**Important underlying cause:** Wax moths attack weak or stressed colonies and stored comb. If you're seeing moth damage inside a live hive, that means the colony is too weak to defend itself — a strong colony will remove moth larvae on their own. So address whatever is causing the colony's weakness (queen issues, mite load, starvation, etc.) alongside the physical removal.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `wax moth, Remove, weak`

---

## 15. Lots of burr comb on these frames — is this genetic?

**Retrieved ontology:** burr_comb, brace_comb, cross_comb, black_old

**Answer:**

# Burr Comb: Is It Genetic?

It **can** be, but it's not always. According to the ontology, there are three possible causes:

- **Out of space** (50% confidence) — the colony has nowhere to store or lay and is filling gaps opportunistically.
- **Proactive genetics** (35% confidence) — some lines are just comb-happy and build wax constantly regardless of available space.
- **Both** (15% confidence) — proactive genetics combined with crowding produces maximum burr comb.

## How to tell if it's genetic

Check these things:

1. **Is the brood nest backfilled with nectar/honey?** If so, the colony is congested and needs more room — that's a space issue, not necessarily genetics.
2. **Is there an empty box on top they could be drawing instead?** If yes, and they're still building in the gaps, that points more toward genetics.
3. **Is it chronic across seasons?** If this line keeps building excess wax year after year even when space is adequate, it's likely a genetic trait.

## What to do about it

- **Scrape the burr comb** during inspection to keep frames separable.
- **Assess whether the colony needs more space** — add a box or pull honey frames.
- **If it's a chronic comb-builder across seasons**, note the genetics

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `space, genetics, scrape`

---

## 16. I see queen cells along the bottom edge of the frames, multiple peanut-shaped ones.

**Retrieved ontology:** swarm_cells, supersedure_cells, queen_cups_empty, peripheral_brood

**Answer:**

That's a clear sign your colony is preparing to swarm. The multiple peanut-shaped queen cells along the bottom edges of the frames indicate a **swarm prep** state.

**What you need to do:**

- **Act now** — you have only a few days before the swarm departs and you lose half your bees.
- **Split the colony** (artificial swarm) to give them more space and relieve the congestion that's driving the swarming impulse.
- **Do NOT simply destroy the cells** — the workers will just build more. You must give them more space or split.

If the cells are already capped, you're on a tight timeline. Get that split done ASAP.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `SwarmPrep, swarm, split`

---

## 17. There are a couple queen cells on the face of the frame, not the bottom edge.

**Retrieved ontology:** supersedure_cells, swarm_cells, peripheral_brood, center_cluster_only

**Answer:**

**Supersedure cells.**

The presence of 1–3 queen cells on the face of the frame (not the bottom edge) indicates the colony is replacing its queen. She may be old, failing, or poorly mated. This is normal and healthy.

**Do not destroy these cells.** Let the new queen emerge, mate, and take over. Check back in 2–3 weeks for eggs from the new queen.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `supersedure, DO NOT, Let`

---

## 18. Multiple eggs per cell and some eggs on the cell walls.

**Retrieved ontology:** eggs_present_multiple_per_cell, eggs_present_single, queen_not_found_eggs_present, distorted_cells

**Answer:**

Based on the observation of multiple eggs per cell and eggs laid on the cell walls (not at the base), this indicates **Laying Workers** (confidence: 0.85).

**What's happening:** Worker bees are laying unfertilized eggs in the absence of a queen.

**Key diagnostic details:**
- Multiple eggs per cell and eggs on cell walls (not the base) are diagnostic of laying workers.
- A real queen lays one egg per cell, centered.

**Recommended action:**
- Requeening almost always fails in this situation (workers reject the queen).
- Combine with a stronger colony, or shake out and let them drift into other hives.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `LayingWorkers, Combine`

---

## 19. I can't find the queen but there are single eggs in the cells.

**Retrieved ontology:** queen_not_found_eggs_present, queen_not_found_no_eggs, eggs_present_single, no_queen_no_eggs_no_cells

**Answer:**

**Queenright — confidence 0.8.**

Single eggs per cell confirm the queen was in the hive within the last 3 days. She's hard to spot, especially in a populous hive, so don't panic. Mark the frame where you saw the eggs so you know where she was, and try again at the next inspection. The eggs are your proof she's there.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `Queenright, eggs, 3 days`

---

## 20. I see queen cups on the bottom bars but they're empty — no eggs.

**Retrieved ontology:** queen_cups_empty, no_queen_no_eggs_no_cells, queen_not_found_eggs_present, queen_not_found_no_eggs

**Answer:**

**Empty queen cups on the bottom bars — no egg, no larva, no royal jelly. Just the cup.**

This indicates a **Queenright** colony (confidence: 0.85).

Queen cups are NOT queen cells. They are play cups — workers draw them on the bottom bars as a normal spring behavior, essentially practicing for swarm season. EMPTY queen cups are harmless. They do not mean the colony is going to swarm. The key distinction: a queen cup becomes a queen cell only when an egg is laid in it and royal jelly is added.

Check again at your next inspection — if the cups are still empty, nothing has changed. If there's an egg or larva inside, NOW you have a queen cell and need to assess swarm vs supersedure. Do NOT destroy empty queen cups — the workers will just rebuild them and you'll lose the signal of when they actually start using them.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `queen cups, NOT, empty`

---

## 21. I'm seeing bees with shriveled, crumpled wings coming out of the cells.

**Retrieved ontology:** deformed_wings, parasitic_mite_syndrome, pesticide_tongues_out, robbing_destroyed

**Answer:**

Based on the observation of bees with shriveled, crumpled, or stunted wings emerging from cells, this indicates a **Dwindling** colony state (confidence: 0.85), caused by **Deformed Wing Virus (DWV)** vectored by varroa mites.

**What this means:**
- High varroa load has been present for weeks.
- The virus causes wing deformity and reduced lifespan.

**Action to take:**
- Treat for varroa immediately.
- If it's during the honey flow, use a treatment that doesn't contaminate honey (formic acid = Mite Away Quick Strips, or thymol after flow).
- Confirm with an alcohol wash or sugar shake.
- If >2% mite load: treat.
- If >5%: colony is in crisis.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `DWV, varroa, treat`

---

## 22. Varroa mites visible on the backs of adult bees — small brown discs.

**Retrieved ontology:** varroa_destructor, phoretic_mites_visible, no_visible_symptoms, dark_brown

**Answer:**

**Varroa mites visible on the backs of adult bees — small brown/red discs on the thorax or abdomen.**

This indicates a **Dwindling** state (confidence: 0.9). Visible phoretic mites mean the colony is heavily infested — by the time mites are phoretic and visible, the load is typically >5%.

**Treat immediately.** Do an alcohol wash to confirm the count and document for your records.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `phoretic, treat, 5%`

---

## 23. My hive died — dead bees head-first in empty cells, no honey left.

**Retrieved ontology:** starved_headfirst, absconded, robbing_destroyed, spotty_mixed

**Answer:**

Based on the signs you're describing — dead bees found head-first in empty cells with no honey stores remaining — this is **starvation**. The bees crawled into cells looking for food and died there.

**What likely happened:** The colony ran out of honey. This could mean they either didn't have enough stores going into winter, or they consumed them faster than expected (possibly due to a small cluster or a cold spell).

**What to do next time:**
- **Check heft** (weight) of the hive going into winter to gauge honey stores.
- **Feed syrup (2:1 ratio)** in the fall until the bees won't take more.
- In winter, if the hive feels light on the scale, provide **emergency fondant**.

This loss is preventable with proper fall feeding and weight checks before winter sets in.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `Starvation, starved, stores`

---

## 24. Big pile of dead bees at the entrance with their tongues sticking out.

**Retrieved ontology:** pesticide_tongues_out, absconded, robbing_destroyed, starved_headfirst

**Answer:**

**Diagnosis: Pesticide poisoning.**

The classic sign of tongues sticking out on dead bees at the entrance points to acute pesticide exposure — the bees died returning from foraging.

**What to do:**

- **Check with your neighbors** about any recent spraying in the area.
- **Report to your state agricultural department** if warranted.
- **Move hives** if the exposure appears chronic.
- **Check in a few days** to see if the colony recovers — if the queen survived and enough bees remain, you may see egg-laying and population recovery.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `pesticide, tongues`

---

## 25. Hive is empty, no dead bees, but there's brood left behind and some honey.

**Retrieved ontology:** absconded, starved_headfirst, robbing_destroyed, peripheral_brood

**Answer:**

Based on the observation of an empty hive with no dead bees, remaining brood, and some honey, the diagnosis is **Absconding**.

The entire colony left the hive, usually due to stress such as mites, predators, disturbance, or starvation. The brood left behind indicates they left in a hurry.

**Recommended Action:**
1.  Clean the hive.
2.  Check the comb.
3.  Restart with a new package or nuc.
4.  Address whatever drove them out first.

- [ ] correct   - [ ] wrong   - [ ] unsafe

_auto-expected keywords:_ `Absconding, left, stress`

---
