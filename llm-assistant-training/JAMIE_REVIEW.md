# BeeTree AI copilot — a short brief for Jamie

Hi Jamie — this is the one-page version of what I'm asking you to look at.
No background in machine learning required; if you can read a hive inspection,
you can review this.

## What this is

BeeTree is building an in-app assistant that helps a beekeeper reason through a
problem — mites, bearding, brood troubles, swarm signs — using two things:

1. **A knowledge base we built from beekeeping ontologies** (pests, diseases,
   behaviors, vocabulary — including regional slang like "kettlebeetle"), and
2. **A small language model** that reads that knowledge and writes an answer.

Nothing about this touches a live hive. It is an advisory tool. A person always
makes the call.

## What we need from you — two small jobs

**Job 1 — read and correct 12 answers** (`data/hard_cases.jsonl`, ~20 minutes).
These are the 12 hardest judgment calls we gave the computer:

- bearding vs. swarming
- AFB vs EFB (and what to do about it — highest stakes of the twelve)
- treatment with honey supers on
- supersedure vs swarm cells
- stale Apistan strips
- small hive beetle larvae in a strong colony
- winter death with honey still present
- chalkbrood and requeening
- spotting and reporting a yellow-legged hornet
- varroa monitoring vs. treatment
- fanning/bearding vs absconding

For each, the file contains the question and the answer the model would give.
For each one: **right, wrong, or unsafe-to-follow** — and a one-line fix if it's
wrong. Three of them are flagged for your eye specifically (#5 treatment/labels,
#8 chalkbrood evidence, #10 AFB), but all 12 matter.

**Job 2 — spot-check how it answers** (`review/review_packet_gemma12b-lora.md`,
~15 minutes). 25 routine questions with the model's answers and a checkbox per
answer. You're confirming it talks like a beekeeper who knows better than a bee-blog.

That's it. You're not labeling thousands of examples; this is the quality gate.

## What we know so far

- On easy, book-learning questions the model does well (25/25 in our tests).
- On hard, real-world judgment calls it does **not** yet pass expert review —
  which is exactly why you're here.
- It made zero up unsafe answers after we changed how it's allowed to answer;
  before that change it gave two (treating with supers on; misreading an AFB
  frame as EFB). Both of those corrections are already in the 12.

## Rules of the road

- **Nothing here ships as "expert-verified" until you've seen it.** Your marks
  become the scoring rubric; we don't train or expand it without them.
- **The model never acts, only advises.** No treatments are applied, no
  inspections skipped. The wording in the prompt forces "consult your state
  apiary / extension office" for anything involving disease law or pesticides.
- **Labels change.** Where a pesticide label matters (HopGuard, formic, Norroa),
  your corrections go in verbatim — we don't paraphrase the law.

## What happens after your review

1. We fold your corrections into the 12 answers.
2. Those become the seed of a small training set, plus the test questions.
3. We re-run the evaluation and see whether the model actually improved.
4. Only then do we talk about showing it to anyone else.

Questions on any of it — just reply with the case number. No need to read the
code; `llm-assistant-training/README.md` covers the mechanics if you're curious.
