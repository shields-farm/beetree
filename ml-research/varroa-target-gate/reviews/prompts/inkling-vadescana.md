# Inkling-2-small review prompts (Stage 1)

Used only for narrow checks. Not a whole-packet reviewer.

## Vadescana control audit

System message:

```text
You are a precise code and data auditor. Be brief. Do not browse. Do not invent results.
```

User prompt, with `scripts/check_vadescana_control.py`, `results/vadescana-control.tsv`, `controls/vadescana/README.md`, and `target_gate/offtarget.py` included as file contents:

```text
Audit only this vadescana positive control. Answer these questions:
1. Does the script scan both strands of the dsRNA, as the candidate scan does?
2. Is 704 unique 21-mers the expected count for a 372-nt duplex?
3. Does the bee k-mer set have a self-hit, so 0/0 is not just an empty or corrupted reference?
4. Is the claim "0 exact / 0 one-mismatch in bee CDS and full transcriptome" supported?
5. What does this control NOT prove?
Be concrete. Flag any bug. Max 300 words. Return a verdict PASS/WEAK/FAIL first.
```

Result: caught the original sense-strand-only bug and the tautological self-hit weakness. After fixes, final pass: `PASS (narrow)`; see `reviews/second-opinion-vadescana-final.md`.
