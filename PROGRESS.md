# PROGRESS (rewrite each session; newest state only; under 60 lines)

## Current goal
Finish v4 walkthrough polish on `agent/v4-polish`: conceptual output-stationary PE array playback (Play/Pause, Step, Reset, labeled Conceptual / Not RTL), URL theme sharing and report validation fixes, clean roofline labels and tooltips, walkthrough notes (`docs/video-notes.md`), and refreshed README screenshots.

## What works (verified locally)
- Cost model & report (`src/chipforge/costmodel.py`, `report.py`, `cli.py`): 48 simulated configs, closed-form partial-tile + scratchpad residency model, 10% calibration gate, residual/sensitivity diagnostics, and coarse v1 baseline comparison.
- Static dashboard (`src/chipforge/web/`, `dashboard/index.html`): semantic dark/light tokens, 5-metric KPI summary, scatter plot paired with linked `#configSelect` inspector and conceptual output-stationary PE array diagram (`array.js`, labeled Conceptual / Not RTL, finite diagonal wavefront with Play/Pause, Step, and Reset; pauses offscreen/hidden and keeps static diagram + manual Step/Reset under `prefers-reduced-motion: reduce`), roofline with haloed PE labels above the bandwidth line and evidence-labeled tooltips, calibration gate + Coarse v1 refused view, explicit dark-theme URL hash sharing, and malformed-report validation (`role="alert"`).
- Documentation & media: `docs/design/motion.md`, `docs/video-notes.md`, and refreshed screenshots in `docs/images/` (`dashboard-desktop-dark.png`, `dashboard-desktop-light.png`, `dashboard-mobile.png`).

## Results (seed 1234, from `python -m chipforge demo --no-open`)
- 48 simulated configs (cycles 259..2,076; peak 30.9 inf/1k cyc at 8x16/128 B; smallest area 1,156 a.u. estimated; lowest energy 33,622 pJ modeled; Pareto front 17/48).
- Improved model on bus-aligned `(16, 24, 10)`: alpha 1.000, beta 1.000, held-out max/mean 0.0%/0.0% (RMSE 0.0 cyc, R2 1.0000), gate pass, 100.0% (17/17) front coverage (modeled vs simulated).
- Coarse v1 baseline on same split: held-out max/mean 31.9%/11.8% (RMSE 162.1 cyc, R2 0.8844), gate refused.

## Verification results (exact local runs)
- `./verify --full`: pass (`docs`, `hygiene`, `py-format`, `py-lint`, `py-types`, `py-tests` 91 passed, `guard`, `commits`)
- `node --test tests/test_dashboard.mjs`: pass (15/15 passed)
- Playwright (Chrome) + axe-core at 1440px (dark and light) and 375px (dark): 0 console errors, 0 horizontal overflow, 0 axe violations, tooltip cleared on chart click/redraw.

## Unavailable locally / still open
- C runtime, SystemVerilog RTL, cocotb, Verilator and Yosys checks (no C/RTL/Verilator/Yosys/cocotb toolchain locally).
- `docs/spec.md` awaits owner approval; `acceptance/` tests do not exist yet.
- Non-editable installs do not bundle `src/chipforge/web` (`pyproject.toml` is protected).

## How to verify
Python: `.venv\Scripts\python.exe -m ruff format --check . ; .venv\Scripts\python.exe -m ruff check . ; .venv\Scripts\python.exe -m mypy ; .venv\Scripts\python.exe -m pytest -q`
Node: `node --test tests/test_dashboard.mjs`
Demo: `.venv\Scripts\python.exe -m chipforge demo --no-open`
