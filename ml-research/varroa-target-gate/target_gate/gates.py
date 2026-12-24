"""Gate evaluation for Stage 1."""
from __future__ import annotations

import csv
import re
from collections import defaultdict
from pathlib import Path

from .core import expand, read_fasta


def _read_tsv(path: Path, key: str = "query") -> dict[str, list[dict]]:
    out: dict[str, list[dict]] = defaultdict(list)
    if not path.exists():
        return out
    with open(path, newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f, delimiter="\t"):
            out[row.get(key, "")].append(row)
    return out


def _domain_ok(expected: str, rows: list[dict]) -> tuple[bool, list[str]]:
    pat = re.compile(expected, re.I)
    hits = []
    for r in rows:
        text = " | ".join([r.get("description", ""), r.get("interpro_description", "")])
        if pat.search(text):
            hits.append(f"{r.get('analysis','?')}:{r.get('signature','?')} {r.get('description','')}".strip())
    if "kappa" in expected.lower():
        hits.sort(key=lambda s: "kappa" not in s.lower())
    return bool(hits), hits[:6]


def evaluate(cfg: dict) -> list[dict]:
    outdir = expand(cfg["outdir"])
    results = outdir / "results"
    queries = [h.split()[0] for h, _ in read_fasta(cfg["queries"])]
    domains = _read_tsv(results / "domains-normalized.tsv", "query")
    expression = _read_tsv(results / "expression.tsv", "query")
    orthologs = _read_tsv(results / "orthologs.tsv", "query")
    offtarget_path = results / "dsrna-offtarget-rna.tsv"
    if not offtarget_path.exists():
        offtarget_path = results / "dsrna-offtarget.tsv"
    offtarget = _read_tsv(offtarget_path, "protein_id")

    expected_map = cfg.get("domain", {}).get("expected", {})
    parasitic_strings = [s.lower() for s in cfg["target"]["expression"].get("parasitic_stage_contains", [])]
    min_cpm = float(cfg["target"]["expression"].get("min_cpm", 10))
    min_pct = float(cfg["target"]["expression"].get("min_percentile", 75))
    bee_comparators = {c["name"] for c in cfg.get("comparators", []) if c.get("bee")}

    out = []
    for q in queries:
        expected = expected_map.get(q, "")
        d_ok, d_hits = _domain_ok(expected, domains.get(q, [])) if expected else (False, [])
        expr_rows = expression.get(q, [])
        parasite = [r for r in expr_rows if any(s in r.get("stage", "").lower() for s in parasitic_strings)]
        top_expr = max(parasite, key=lambda r: float(r["mean_cpm"] or 0), default=None)
        phoretic = next(
            (
                r
                for r in expr_rows
                if "phoretic mites" in r.get("stage", "").lower()
                and "artificially" not in r.get("stage", "").lower()
            ),
            None,
        )
        e_ok = bool(top_expr and float(top_expr["mean_cpm"]) >= min_cpm and float(top_expr["percentile"]) >= min_pct)

        orth_rows = orthologs.get(q, [])
        jac = [r for r in orth_rows if "jacobsoni" in r.get("comparator", "").lower()]
        bee = [r for r in orth_rows if r.get("comparator") in bee_comparators]
        jac_ok = any(r.get("reciprocal_best") == "yes" for r in jac)
        jac_strict = any(r.get("strict_reciprocal") == "yes" for r in jac)
        bee_hit = any(r.get("reciprocal_best") == "yes" for r in bee)
        o_ok = jac_ok and not bee_hit

        off_rows = offtarget.get(q, [])
        exact = sum(int(r.get("exact_bee_hits", 0)) for r in off_rows)
        one_mm = sum(int(r.get("one_mismatch_bee_hits", 0)) for r in off_rows)
        max_exact = int(cfg["offtarget"].get("max_exact_bee_hits", 0))
        max_one = int(cfg["offtarget"].get("max_one_mismatch_bee_hits", 0))
        s_ok = bool(off_rows) and exact <= max_exact and one_mm <= max_one

        core = d_ok and e_ok
        all_gates = core and o_ok and s_ok
        if not core:
            decision = "REJECT"
        elif all_gates:
            decision = "ADVANCE"
        else:
            decision = "HOLD"

        out.append(
            {
                "query": q,
                "expected_domain": expected,
                "domain_ok": d_ok,
                "domain_hits": d_hits,
                "expression_ok": e_ok,
                "expression_stage": top_expr["stage"] if top_expr else "",
                "expression_cpm": top_expr["mean_cpm"] if top_expr else "",
                "expression_percentile": top_expr["percentile"] if top_expr else "",
                "phoretic_cpm": phoretic["mean_cpm"] if phoretic else "",
                "phoretic_percentile": phoretic["percentile"] if phoretic else "",
                "phoretic_stage": phoretic["stage"] if phoretic else "",
                "orthology_ok": o_ok,
                "jacobsoni_rbh": jac_ok,
                "jacobsoni_strict_rbh": jac_strict,
                "bee_rbh": bee_hit,
                "offtarget_ok": s_ok,
                "offtarget_source": offtarget_path.name,
                "exact_bee_hits": exact,
                "one_mismatch_bee_hits": one_mm,
                "decision": decision,
            }
        )
    return out
