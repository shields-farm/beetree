"""Render the Stage-1 markdown dossier."""
from __future__ import annotations

import csv
from pathlib import Path

from .core import add_provenance, ensure_dir, expand, now_iso, sha256_file
from .gates import evaluate


def _structure_map(path: Path) -> dict[str, dict]:
    out: dict[str, dict] = {}
    if not path.exists():
        return out
    with open(path, newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f, delimiter="\t"):
            out[row["query"]] = row
    return out


def _md_table(rows: list[dict]) -> str:
    lines = [
        "| Accession | Domain | Expression (parasitic max) | Orthology | dsRNA 21-mer | Gate |",
        "|---|---|---|---|---|---|",
    ]
    for r in rows:
        d = "yes" if r["domain_ok"] else "**NO**"
        if r["domain_hits"]:
            label = "GST kappa" if "kappa" in r["expected_domain"].lower() else r["domain_hits"][0][:60]
            d += f" ({label})"
        e = "n/a"
        if r["expression_cpm"] != "":
            e = f"{float(r['expression_cpm']):.1f} CPM / p{float(r['expression_percentile']):.0f} ({r['expression_stage'].split('(')[0].strip()})"
        o = f"Vjac locus {'yes' if r['jacobsoni_rbh'] else 'no'} (strict {'yes' if r['jacobsoni_strict_rbh'] else 'no'}); bee {'**YES**' if r['bee_rbh'] else 'no'}"
        s = f"{r['exact_bee_hits']} exact / {r['one_mismatch_bee_hits']} 1mm ({r['offtarget_source']})"
        lines.append(f"| {r['query']} | {d} | {e} | {o} | {s} | **{r['decision']}** |")
    return "\n".join(lines)


def write_report(cfg: dict) -> Path:
    outdir = ensure_dir(cfg["outdir"])
    results = outdir / "results"
    rows = evaluate(cfg)
    if not rows:
        raise RuntimeError("no gate rows produced")
    structures = _structure_map(results / "structure.tsv")
    counts = {"ADVANCE": 0, "HOLD": 0, "REJECT": 0}
    for r in rows:
        counts[r["decision"]] += 1

    path = outdir / "reports" / "stage1-report.md"
    ensure_dir(path.parent)
    lines = [
        f"# {cfg['project']} — Stage 1 evidence report",
        "",
        f"**One-line decision:** {counts['ADVANCE']} accessions across {len({r['expected_domain'] for r in rows})} candidate genes advance to Stage 2; {counts['HOLD']} HOLD, {counts['REJECT']} REJECT. The 7 accessions are 2 loci, not 7 independent targets.",
        "",
        "This is a computational kill filter, not a target validation. It can only reject or prioritize; it cannot show safety, selectivity, or function.",
        "",
        "## Gate table",
        "",
        _md_table(rows),
        "",
        "## Independent Carbon red team",
        "",
        "`google/gemini-4-carbon` rated the pre-fix packet **WEAK**. Three objections were correct and are reflected here: (1) the seven accessions are two genomic loci, not seven independent targets; (2) five of seven accessions are not strict same-accession reciprocal best hits even though the locus maps back to a candidate; (3) the original 21-mer screen covered bee CDS only, and the full bee transcriptome contains one-mismatch hits in a lncRNA and a connectin transcript. Carbon's objection that phoretic expression was hidden is addressed by the explicit phoretic CPM line. The gate now uses the full-transcriptome scan and therefore HOLDs all seven accessions at the `max_one_mismatch_bee_hits: 0` setting.",
        "",
        "Carbon also flagged the 3 ADVANCE / 4 REJECT → 7 ADVANCE flip in `provenance.json`. That was a domain-regex bug fix (the GST pattern missed the kappa label), not a threshold change: the query hash was unchanged, and the gate thresholds were unchanged. It is still an audit gap that the provenance record does not include the code diff, so the flip is explained but not independently reproducible from the JSON alone.",
        "",
        "## Known RNAi positive control",
        "",
        "Vadescana, the active ingredient in Norroa, is a 372-nt dsRNA matching *V. destructor* calmodulin-like (`XM_022799184.1`). The same 21-mer scan returns **0 exact / 0 one-mismatch** hits in both honey-bee CDS and the full honey-bee transcriptome for the disclosed vadescana sense strand. The control also runs a bee 40-nt spike-in: it detects 20 exact hits and 20 one-mismatch hits, so the 0/0 result is not an artifact of a silently broken screen. This is a positive control for the off-target screen: the screen can clear a real, sequence-specific RNAi active ingredient. It is not an efficacy comparison and does not show that the two candidate genes are equivalent to calmodulin.",
        "",
        "## What each gate means",
        "",
        "- **Domain:** InterProScan5/Pfam/PANTHER/PIRSF/Gene3D supports the expected protein family. A RefSeq label alone is not evidence.",
        "- **Expression:** candidate transcript is detectable in a public Varroa life-cycle RNA-seq matrix at the configured CPM and percentile thresholds. This is detectability, not differential expression.",
        "- **Orthology:** a reciprocal best hit exists in *V. jacobsoni*, and no bee reciprocal best hit exists. This is conservation context, not proof of mite-specific function.",
        "- **dsRNA 21-mer:** the strict gate allows zero exact and zero one-mismatch 21-mers in the honey-bee transcriptome. This is a seed-level red-flag screen, not an RNAi safety study.",
        "",
        "## Per-candidate evidence",
        "",
    ]
    for r in rows:
        s = structures.get(r["query"], {})
        if s.get("status") == "ok":
            struct_line = f"- Structure: AlphaFold DB {s['model']}, mean pLDDT {s['plddt']}, {s['very_high']}% very-high confidence, {s['sequence_identity']}% sequence identity to model"
        else:
            struct_line = f"- Structure: not available ({s.get('status', 'not retrieved')})"
        lines += [
            f"### {r['query']}",
            "",
            f"- Expected domain: `{r['expected_domain']}`",
            f"- Domain call: {'; '.join(r['domain_hits']) if r['domain_hits'] else 'no expected domain call'}",
            f"- Expression: {r['expression_cpm']} CPM at percentile {r['expression_percentile']} in `{r['expression_stage']}`" if r["expression_cpm"] != "" else "- Expression: no usable count row",
            f"- Phoretic adult-bee expression: {r['phoretic_cpm']} CPM at percentile {r['phoretic_percentile']}" if r["phoretic_cpm"] != "" else "- Phoretic adult-bee expression: no row",
            struct_line,
            f"- Orthology: V. jacobsoni locus-level reciprocal best hit = {r['jacobsoni_rbh']}; strict same-accession RBH = {r['jacobsoni_strict_rbh']}; bee reciprocal best hit = {r['bee_rbh']}",
            f"- dsRNA ({r['offtarget_source']}): {r['exact_bee_hits']} exact 21-mer bee hits; {r['one_mismatch_bee_hits']} one-mismatch 21-mer bee hits",
            f"- Stage-1 gate: **{r['decision']}**",
            "",
        ]

    lines += [
        "## What was not tested",
        "",
        "- No structural comparison was done. AlphaFold DB models were retrieved for mapped accessions; pLDDT is model confidence, not functional evidence.",
        "- Expression is from a public whole-body life-cycle matrix; it is not stage-specific qPCR and does not measure protein abundance.",
        "- No enzyme activity, substrate specificity, RNAi knockdown, acaricide bioassay, or bee toxicity test was run.",
        "- A no-hit in the bee search is not proof of absence from the bee genome; it is a result at the configured search sensitivity.",
        "- The dsRNA screen is a seed-level 21-mer scan; it does not model Dicer processing, delivery, dose, or off-target expression.",
        "",
        "## What would change the decision",
        "",
        "- A domain call that does not match the expected family, or a catalytic-site defect.",
        "- No expression in phoretic/reproductive mites after orthogonal validation.",
        "- A bee reciprocal best hit or a perfect bee 21-mer match.",
        "- In Stage 2: no measurable enzyme activity, no RNAi knockdown, no acaricide-sensitization phenotype, or bee harm.",
        "",
        "## Files",
        "",
        f"- `results/domains-normalized.tsv` — domain calls",
        f"- `results/expression.tsv` — stage-level CPM",
        f"- `results/expression-summary.tsv` — per-query max",
        f"- `results/orthologs.tsv` — reciprocal best hits",
        f"- `results/structure.tsv` — AlphaFold DB model metadata",
        f"- `results/dsrna-offtarget-rna.tsv` — 21-mer screen against full bee transcriptome",
        f"- `results/dsrna-candidate-windows-rna.tsv` — clean candidate windows",
        f"- `provenance.json` — inputs, hashes, commands",
        "",
        f"Generated: {now_iso()}",
        "",
    ]
    path.write_text("\n".join(lines))
    add_provenance(outdir, "report", {"path": str(path), "sha256": sha256_file(path), "counts": counts})
    return path
