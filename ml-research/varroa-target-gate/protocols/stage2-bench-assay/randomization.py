#!/usr/bin/env python3
"""Generate a blocked, coded allocation for the Stage 2 bench assay.

The codes files can go to the bench. The key files must go to the independent
custodian and must not be visible to the person dosing or scoring.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import random
import sys
from pathlib import Path

ARMS = ("U", "V", "N", "E", "P")
ARM_NAMES = {
    "U": "untreated unhandled",
    "V": "vehicle",
    "N": "non-targeting dsRNA",
    "E": "esterase dsRNA",
    "P": "vadescana / matched positive control",
}
BEE_ARMS = ("U", "V", "N", "E")


def write_csv(path: Path, fields: list[str], rows: list[dict]) -> None:
    with path.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields, lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--reps", type=int, default=3)
    ap.add_argument("--longitudinal-per-arm", type=int, required=True, help="Cohort A arenas per arm (survival/reproduction)")
    ap.add_argument("--destructive-per-timepoint", type=int, required=True, help="Cohort B arenas per arm at each of 48 and 72 h")
    ap.add_argument("--bee-cages-per-arm", type=int, default=3, help="bee cages per arm per replicate; 0 disables")
    ap.add_argument("--outdir", required=True, help="directory for codes/key files; keep key files separate from bench")
    args = ap.parse_args()
    if min(args.reps, args.longitudinal_per_arm, args.destructive_per_timepoint) < 1:
        raise SystemExit("reps, longitudinal-per-arm, and destructive-per-timepoint must be positive")
    if args.bee_cages_per_arm < 0:
        raise SystemExit("bee-cages-per-arm cannot be negative")

    rng = random.SystemRandom()
    outdir = Path(args.outdir)
    outdir.mkdir(parents=True, exist_ok=True)
    codes_path = outdir / "codes.csv"
    key_path = outdir / "key.csv"
    cage_codes_path = outdir / "cage_codes.csv"
    cage_key_path = outdir / "cage_key.csv"

    code_rows: list[dict] = []
    key_rows: list[dict] = []
    counter = 0

    def add_block(rep: int, cohort: str, timepoint: str, n_per_arm: int) -> None:
        nonlocal counter
        labels = [arm for arm in ARMS for _ in range(n_per_arm)]
        rng.shuffle(labels)
        for arm in labels:
            counter += 1
            prefix = "A" if cohort == "longitudinal" else f"B{timepoint}"
            code = f"{prefix}-R{rep}-{counter:04d}"
            code_rows.append({
                "replicate": rep,
                "cohort": cohort,
                "timepoint_h": timepoint,
                "arena_code": code,
            })
            key_rows.append({"arena_code": code, "arm": arm, "arm_name": ARM_NAMES[arm]})

    for rep in range(1, args.reps + 1):
        add_block(rep, "longitudinal", "", args.longitudinal_per_arm)
        add_block(rep, "destructive", "48", args.destructive_per_timepoint)
        add_block(rep, "destructive", "72", args.destructive_per_timepoint)

    # Randomize qPCR plate positions across destructive samples only; the custodian
    # may map these to one or more plates.
    destructive = [r for r in code_rows if r["cohort"] == "destructive"]
    positions = list(range(1, len(destructive) + 1))
    rng.shuffle(positions)
    pos_by_code = {r["arena_code"]: p for r, p in zip(destructive, positions)}
    for row in code_rows:
        row["plate_position"] = pos_by_code.get(row["arena_code"], "")

    write_csv(codes_path, ["replicate", "cohort", "timepoint_h", "arena_code", "plate_position"], code_rows)
    write_csv(key_path, ["arena_code", "arm", "arm_name"], key_rows)

    cage_code_rows: list[dict] = []
    cage_key_rows: list[dict] = []
    if args.bee_cages_per_arm:
        cage_counter = 0
        for rep in range(1, args.reps + 1):
            labels = [arm for arm in BEE_ARMS for _ in range(args.bee_cages_per_arm)]
            rng.shuffle(labels)
            for arm in labels:
                cage_counter += 1
                code = f"C-R{rep}-{cage_counter:04d}"
                cage_code_rows.append({"replicate": rep, "cage_code": code})
                cage_key_rows.append({"cage_code": code, "arm": arm, "arm_name": ARM_NAMES[arm]})
        write_csv(cage_codes_path, ["replicate", "cage_code"], cage_code_rows)
        write_csv(cage_key_path, ["cage_code", "arm", "arm_name"], cage_key_rows)

    for path, n in [
        (codes_path, len(code_rows)),
        (key_path, len(key_rows)),
        (cage_codes_path, len(cage_code_rows)),
        (cage_key_path, len(cage_key_rows)),
    ]:
        if path.exists():
            digest = hashlib.sha256(path.read_bytes()).hexdigest()
            print(f"{path}\t{n} rows\tsha256={digest}")
    print("Keep key.csv and cage_key.csv away from the bench and from anyone scoring the assay.", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
