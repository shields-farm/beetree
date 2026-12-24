.PHONY: fetch run report pdf audit control verify reproduce clean

PYTHON ?= python3
export VARROA_TARGET_GATE_ROOT := $(abspath .)

fetch:
	$(PYTHON) scripts/fetch_inputs.py

run: fetch
	$(PYTHON) target_gate.py --config configs/varroa_v4.yaml run

report:
	$(PYTHON) target_gate.py --config configs/varroa_v4.yaml report

pdf: report
	pandoc reports/stage1-report.md -s --metadata title='Varroa v4 Stage 1 Gate' -o /tmp/varroa-stage1-report.html
	weasyprint /tmp/varroa-stage1-report.html reports/stage1-report.pdf

audit:
	$(PYTHON) scripts/verify_grounding.py > reports/grounding-audit.md
	cat reports/grounding-audit.md

control:
	$(PYTHON) scripts/check_vadescana_control.py --write

verify: fetch audit control

reproduce: fetch run audit
	pandoc reports/stage1-report.md -s --metadata title='Varroa v4 Stage 1 Gate' -o /tmp/varroa-stage1-report.html
	weasyprint /tmp/varroa-stage1-report.html reports/stage1-report.pdf

clean:
	rm -rf build
