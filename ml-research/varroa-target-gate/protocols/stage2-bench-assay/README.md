# Stage 2 bench-assay protocol package

This directory holds a **draft** protocol for a contained, blinded bench test of the esterase 250-nt dsRNA lead. It is not an executed study and does not authorize field work.

Files:

- `PROTOCOL.md` — design, controls, blinding, endpoints, analysis, stop rules.
- `PROTOCOL.pdf` — rendered copy for lab circulation.
- `TARGET.md` — exact locked sequence, coordinates, and SHA-256.
- `randomization.py` — generates blocked cohort allocations, qPCR plate positions, bee cage codes, and separate custodian keys.
- `data-dictionary.md` — expected data columns and units.

Before use:

1. Have the receiving lab review and sign the protocol.
2. Replace planning assumptions with the lab’s own power calculation and delivery validation.
3. Lock the dsRNA sequence and lot.
4. Run `randomization.py` with an out-of-repo `--outdir`; give `codes.csv` to the bench and keep `key.csv` with an independent custodian.
5. Do not commit the allocation key or any unblinded interim result.
