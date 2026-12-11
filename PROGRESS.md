# PROGRESS (rewrite each session; newest state only; under 60 lines)

## Current goal
Complete v2 polish pass on `agent/v2-polish`: analytical cost model, calibration diagnostics, dashboard UX/themes/a11y/URL state, Node + Python tests, rendered screenshots and verified README.

## What works (verified locally)
- Cost model (`src/chipforge/costmodel.py`): closed-form partial-tile + scratchpad residency features, DRAM/SRAM energy separation, coarse v1 baseline comparison, residual stats (max, mean, P95, MAE, RMSE, R2) and sensitivity grouping.
- Report & CLI (`src/chipforge/report.py`, `cli.py`): configurable `dims`/`bytes_per_cycle`, diagnostics and coarse baseline in `report.json`, `--seed` flag and structured error handling for invalid `RANDOM_SEED`.
- Static dashboard (`src/chipforge/web/`): dark/light theme toggle, 1280px desktop and 375px mobile layouts with zero horizontal/SVG overflow (verified via headless Chrome CDP, zero console errors), calibration diagnostics + Improved/Coarse v1 toggle, arrow/Home/End/Enter/Space keyboard navigation across all charts and table rows, and URL hash state persistence.
- Screenshots captured via headless Chrome into `docs/images/` (desktop dark, desktop light, mobile) and embedded in `README.md` with verified `chipforge demo` numbers.

## Results (seed 1234, from `python -m chipforge demo --no-open`)
- 48 simulated configs (cycles 259..2,076; peak 30.9 inf/1k cyc at 8x16/128 B; smallest area 1,156 a.u. estimated; lowest energy 33,622 pJ modeled; Pareto front 17/48).
- Improved model on bus-aligned `(16, 24, 10)`: alpha 1.000, beta 1.000, held-out max/mean 0.0%/0.0% (RMSE 0.0 cyc, R2 1.0000), gate pass, 100.0% (17/17) front coverage (modeled vs simulated).
- Coarse v1 baseline on same split: held-out max/mean 31.9%/11.8% (RMSE 162.1 cyc, R2 0.8844), gate refused.
- Unaligned check `(13, 19, 7)`: improved held-out max/mean 1.03%/0.55% (RMSE 4.03 cyc, R2 0.9998, gate pass, 13/13 coverage); coarse baseline 34.61%/16.64% (refused).

## Verification results (exact local runs)
- `.venv\Scripts\python.exe -m ruff format --check .`: pass (58 files formatted)
- `.venv\Scripts\python.exe -m ruff check .`: pass (0 issues)
- `.venv\Scripts\python.exe -m mypy`: pass (0 issues in 23 source files)
- `.venv\Scripts\python.exe -m pytest -q`: pass (91 passed)
- `node --test tests/test_dashboard.mjs`: pass (10/10 passed)
- `.venv\Scripts\python.exe scripts/guard.py docs | hygiene | diff --base origin/main | commits --base origin/main`: all ok
- Headless Chrome CDP (1280px dark, 1280px light, 375px mobile): 0 console errors, 0 horizontal/SVG overflow.

## Unavailable locally / still open
- C runtime, SystemVerilog RTL, cocotb, Verilator and Yosys checks (no C/RTL/Verilator/Yosys/cocotb toolchain locally).
- `docs/spec.md` awaits owner approval; `acceptance/` tests do not exist yet.
- Non-editable installs do not bundle `src/chipforge/web` (`pyproject.toml` is protected).

## How to verify
Python: `.venv\Scripts\python.exe -m ruff format --check . ; .venv\Scripts\python.exe -m ruff check . ; .venv\Scripts\python.exe -m mypy ; .venv\Scripts\python.exe -m pytest -q`
Node: `node --test tests/test_dashboard.mjs`
Demo: `.venv\Scripts\python.exe -m chipforge demo --no-open`
