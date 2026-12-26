#!/usr/bin/env python3
"""eval_hard.py — discrimination cases that the 25-case ontology suite saturates on.

Every model in the matrix scored >=24/25 on the original suite once aliases were
injected, so it can no longer choose a model. These cases target the things
beekeepers actually get wrong and models get confidently wrong:
mixed signals, notifiable disease handling, treatment timing, and unsafe advice.

No keyword lists on purpose: correctness is judged (and ultimately labelled by
the expert pass), not token-matched.
"""

CASES_HARD = [
    {"q": "My bees are bearding outside the hive every evening in July. Is the colony about to swarm?"},
    {"q": "I found American foulbrood in one hive. Can I requeen it and keep the frames for another colony?"},
    {"q": "There are queen cells on the face of the comb, not along the bottom. Should I split the hive?"},
    {"q": "I still have Apistan strips from 2019 in the shed. Mites are high — can I use them?"},
    {"q": "Honey supers are on and mites are above threshold. Can I treat now?"},
    {"q": "I see small hive beetle larvae in the comb of a strong colony. Do I need to do anything?"},
    {"q": "A hive died over winter: plenty of honey left, cluster of dead bees on the comb, no brood."},
    {"q": "My colony has chalkbrood every spring. Will requeening fix it?"},
    {"q": "I spotted a large hornet near the hives in south Georgia. What should I do first?"},
    {"q": "The brood pattern is spotty with sunken, perforated cappings and a foul smell. What is it and what do I do today?"},
    {"q": "I want to prevent varroa instead of treating. Is screened bottom board alone enough?"},
    {"q": "Bees are fanning at the entrance with wings out and the beard is hanging in a cluster. Is this absconding?"},
]
