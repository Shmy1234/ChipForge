# PROGRESS (rewrite each session; newest state only; under 60 lines)

## Current goal
Finish and polish v1 on `agent/v01-base`: demo, dashboard, recruiter README.

## What works (verified locally)
- Python reference, seeded fixtures, tiled cycle-stepped simulator, cost model, Pareto utilities.
- `report.py`: 48-configuration sweep with simulated cycles, estimated area, modeled energy,
  roofline metrics, exhaustive Pareto front and a calibration gate (10% held-out limit).
- `python -m chipforge demo`: writes and opens `dashboard/index.html` plus `dashboard/report.json`.
- Dashboard: KPI tiles, selectable-axis scatter, roofline, calibration plot, sortable/filterable
  table, evidence badges, error and empty states. Checked in the in-app browser (filter, front-only,
  selection); no console errors.
- `./verify --fast` and tests pass locally (see How to verify).

## Results (seed 1234, all from `chipforge demo`)
- Held-out max / mean cycle error 31.9% / 11.8% (36 held out, 12 training); gate refused.
- Model-driven search is refused, so front coverage is not reported.
- Pareto front: 17 of 48 configurations.

## Unverified / incomplete
- docs/spec.md is a draft; owner-approved acceptance tests do not exist.
- C runtime, RTL, cocotb, Verilator and Yosys steps were not run (no toolchain locally).
- Dashboard not tested on touch devices or with a screen reader; only a desktop-width browser check.
- Non-editable installs do not bundle `src/chipforge/web` (package-data is a protected path).
- Cost model is too coarse for the 16-wide space; improving it is open work.
- Full verify guard flags earlier pyproject.toml and requirements-dev.txt additions for owner review.

## Gotchas
- Direct ./verify in PowerShell is denied; use Git Bash. Bare python is absent; use `.venv`.

## How to verify
Windows: & 'C:\Program Files\Git\bin\bash.exe' ./verify --fast
Demo: & .\.venv\Scripts\python.exe -m chipforge demo
