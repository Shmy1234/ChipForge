# PROGRESS (rewrite each session; newest state only; under 60 lines)

## Current goal
Complete v3 silicon-instrument UI redesign on `agent/v3-design`: semantic dark/light tokens, workspace centered on design-space plot and linked configuration inspector, conceptual PE array diagram (labeled not RTL), accessibility/keyboard/reduced-motion verification, and refreshed README screenshots.

## What works (verified locally)
- Cost model & report (`src/chipforge/costmodel.py`, `report.py`, `cli.py`): unchanged and passing; 48 simulated configs, closed-form partial-tile + scratchpad residency model, 10% calibration gate, residual/sensitivity diagnostics and coarse v1 baseline comparison.
- Static dashboard (`src/chipforge/web/`, `dashboard/index.html`): semantic token system with sRGB hex fallbacks + OKLCH refinements across blueprint-graphite dark and warm engineering-paper light themes; KPI summary aligned across all 5 metrics; centerpiece scatter plot paired with linked `#configSelect` inspector and conceptual output-stationary PE array diagram (labeled conceptual / not RTL, static by default, opt-in diagonal wavefront omitted under `prefers-reduced-motion: reduce`); full-cell sortable table header buttons, roofline with haloed PE labels, calibration gate + Coarse v1 refused view, empty-filter reset, and `role="alert"` error recovery.
- Design notes recorded in `docs/design/v3-silicon-instrument.md`; fresh README captures saved to `docs/images/` (`dashboard-desktop-dark.png`, `dashboard-desktop-light.png`, `dashboard-mobile.png`).

## Results (seed 1234, from `python -m chipforge demo --no-open`)
- 48 simulated configs (cycles 259..2,076; peak 30.9 inf/1k cyc at 8x16/128 B; smallest area 1,156 a.u. estimated; lowest energy 33,622 pJ modeled; Pareto front 17/48).
- Improved model on bus-aligned `(16, 24, 10)`: alpha 1.000, beta 1.000, held-out max/mean 0.0%/0.0% (RMSE 0.0 cyc, R2 1.0000), gate pass, 100.0% (17/17) front coverage (modeled vs simulated).
- Coarse v1 baseline on same split: held-out max/mean 31.9%/11.8% (RMSE 162.1 cyc, R2 0.8844), gate refused.

## Verification results (exact local runs)
- `.venv\Scripts\python.exe -m ruff format --check .`: pass
- `.venv\Scripts\python.exe -m ruff check .`: pass (0 issues)
- `.venv\Scripts\python.exe -m mypy`: pass (0 issues in 23 source files)
- `.venv\Scripts\python.exe -m pytest -q`: pass (91 passed)
- `node --test tests/test_dashboard.mjs`: pass (12/12 passed)
- `.venv\Scripts\python.exe scripts/guard.py docs | hygiene | diff --base origin/main | commits --base origin/main`: all ok
- Playwright (Chrome) + axe-core at 1440px and 375px in dark and light themes, plus Coarse v1 refused, empty filter, and `prefers-reduced-motion: reduce`: 0 console errors, 0 horizontal/SVG overflow, 0 axe violations; keyboard skip link, chart arrow navigation, table header sorting, table row navigation, and conceptual flow toggle verified.

## Unavailable locally / still open
- C runtime, SystemVerilog RTL, cocotb, Verilator and Yosys checks (no C/RTL/Verilator/Yosys/cocotb toolchain locally).
- `docs/spec.md` awaits owner approval; `acceptance/` tests do not exist yet.
- Non-editable installs do not bundle `src/chipforge/web` (`pyproject.toml` is protected).

## How to verify
Python: `.venv\Scripts\python.exe -m ruff format --check . ; .venv\Scripts\python.exe -m ruff check . ; .venv\Scripts\python.exe -m mypy ; .venv\Scripts\python.exe -m pytest -q`
Node: `node --test tests/test_dashboard.mjs`
Demo: `.venv\Scripts\python.exe -m chipforge demo --no-open`
