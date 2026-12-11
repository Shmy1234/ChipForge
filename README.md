# ChipForge

Explore INT8 systolic-array trade-offs: a seeded Python reference, a cycle-stepped array simulator, an analytic cost model with a calibration gate and residual diagnostics, and a static design-space dashboard.

**Status: research prototype.** The Python core and the static dashboard run locally with the standard library only. The C runtime, RTL checks and multi-fidelity search CLI are planned; the [base specification](docs/spec.md) awaits owner approval.

![ChipForge desktop dashboard in dark theme showing KPI summary, configuration trade-offs scatter plot, linked configuration inspector with conceptual PE array diagram, and configuration table](docs/images/dashboard-desktop-dark.png)

## Problem

Choosing an inference accelerator means balancing latency, memory traffic, area and energy. Simulating every configuration is slow, so cheap analytic models are tempting, but they are only trustworthy once checked against the slower simulation. ChipForge makes that check explicit: a two-coefficient cost model is fitted on a few simulated configurations, tested on held-out ones with residual and sensitivity diagnostics, and refused for ranking whenever its held-out error exceeds the configured limit.

## What it does

- Generates a seeded synthetic dense INT8 network (`16 -> 24 -> 10`, batch `8`) with requantization, saturation and optional ReLU, plus an integer Python reference.
- Simulates an output-stationary array cycle by cycle, with tiling, partial tiles, scratchpad weight residency and DRAM/SRAM traffic counts.
- Sweeps 48 configurations (rows and columns in `{2, 4, 8, 16}`, scratchpad `{128, 256, 512}` bytes), computing simulated cycles, estimated area and modeled energy for each.
- Extracts the exhaustive Pareto front over cycles, area and energy, and plots a roofline of attained MACs per cycle against arithmetic intensity.
- Fits a closed-form partial-tile and scratchpad-residency cost model on 12 configurations, evaluates residuals (`max`, `mean`, `P95`, `MAE`, `RMSE`, `R2`) and sensitivity breakdowns (by residency regime, scratchpad size, rows and columns) on the other 36, benchmarks against the coarse full-tile v1 baseline, and applies a 10% calibration gate before model-driven ranking.
- Writes a self-contained `dashboard/index.html` (dark and light themes, desktop and 375px mobile layouts, selectable axes, linked configuration inspector with a conceptual output-stationary array diagram, calibration model toggle, keyboard navigation across all charts and table rows, and URL hash state persistence) plus `dashboard/report.json`.

## Quick start

Python 3.11 or newer; no runtime dependencies.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -e .
.venv/bin/python -m chipforge demo
```

On Windows PowerShell:

```powershell
py -3 -m venv .venv
& .\.venv\Scripts\python.exe -m pip install -e .
& .\.venv\Scripts\python.exe -m chipforge demo
```

The demo simulates the design space (about a second), rewrites `dashboard/`, and opens the page. Use `--no-open` to skip the browser, `--out DIR` to change the output directory, and `--seed N` to override `RANDOM_SEED` (default `1234`). The older single-purpose probe is still available as `python scratch_probe.py`.

## Dashboard views

| Light theme (1440px desktop) | Mobile layout (375px) |
| --- | --- |
| ![ChipForge desktop dashboard in light theme](docs/images/dashboard-desktop-light.png) | ![ChipForge mobile dashboard layout at 375px width](docs/images/dashboard-mobile.png) |

## Architecture

```mermaid
flowchart LR
    Seed[Seeded generator] --> Fixture[Synthetic model and inputs]
    Fixture --> Reference[Integer Python reference]
    Fixture --> Array[Cycle-stepped array simulator]
    Fixture --> Features[Closed-form residency and partial-tile features]
    Array --> Observed[Simulated cycles and traffic]
    Features --> Fit[Least-squares cost model]
    Observed --> Fit
    Fit --> Gate{Held-out error within 10%?}
    Gate -->|yes| ModelFront[Model-driven front and coverage]
    Gate -->|no| Refuse[Refuse model-driven ranking]
    Fit --> Diag[Residuals, sensitivity and coarse v1 baseline]
    Array --> Energy[Modeled energy]
    Config[Array configuration] --> Area[Estimated area]
    Observed --> Report[report.json]
    Energy --> Report
    Area --> Report
    Gate --> Report
    Diag --> Report
    Report --> Page[Static dashboard page]
```

Code is in [`src/chipforge`](src/chipforge): `arraysim`, `costmodel`, `pareto`, `report` (the sweep and calibration diagnostics), `page` and `web/` (dashboard assets), `cli`. See the [architecture document](docs/architecture.md) for the planned C and RTL integration.

## Results

All numbers below come directly from `python -m chipforge demo --no-open` (seed `1234`, synthetic `16 -> 24 -> 10` workload, batch `8`, `8` B/cycle bus). Cycles are from the Python simulator, not RTL. Area is in arbitrary units from a linear estimate. Energy uses uncalibrated per-operation constants. None is measured on hardware.

| Result | Value | Evidence |
| --- | ---: | --- |
| Configurations simulated | 48 | simulated |
| Cycle range across the space | 259 to 2,076 | simulated |
| Peak throughput (8x16, 128 B scratchpad) | 30.9 inferences per 1k cycles | simulated |
| Smallest area (2x2, 128 B) | 1,156 a.u. | estimated |
| Lowest energy (4x16, 512 B) | 33,622 pJ | modeled |
| Exhaustive Pareto front size | 17 of 48 | simulated cycles, estimated area, modeled energy |
| Improved model held-out max / mean cycle error (36 configs) | 0.0% / 0.0% (RMSE 0.0 cyc, R2 1.0000) | modeled vs simulated |
| Calibration gate (10% limit, improved model) | pass | modeled |
| Model-driven Pareto front coverage (48 model evaluations) | 100.0% (17 of 17) | modeled vs simulated |
| Coarse v1 baseline held-out max / mean cycle error | 31.9% / 11.8% (RMSE 162.1 cyc, R2 0.8844, refused) | modeled vs simulated |

The improved closed-form model accounts for partial-tile operand volumes and scratchpad weight residency (0, 1, or 2 resident layers across 128, 256, and 512 B scratchpads). On the default `(16, 24, 10)` workload, both layer input widths (`16` and `24`) are exact multiples of the `8` B/cycle bus width, so per-tile bus rounding adds zero remainder against the Python simulator (`alpha = 1.000`, `beta = 1.000`). On a non-bus-aligned synthetic workload `(13, 19, 7)` over the same 48-configuration sweep (seed `1234`, 12 training / 36 held-out), per-tile bus rounding produces a genuine non-zero residual: held-out max error `1.03%`, mean `0.55%`, `RMSE 4.03` cycles, `R2 0.9998` (worst configuration `16x8 / 128 B`, gate `pass`, `13 of 13` front coverage), compared to `34.61%` max / `16.64%` mean (`refused`) for the coarse v1 baseline.

## Verification

```sh
.venv/bin/python -m pip install -r requirements-dev.txt
./verify --fast
node --test tests/test_dashboard.mjs
```

On Windows, run `& 'C:\Program Files\Git\bin\bash.exe' ./verify --fast` and `node --test tests/test_dashboard.mjs`. Verification runs formatting (`ruff format`), lint (`ruff check`), strict type checks (`mypy`), docs and hygiene guards, Python unit and property tests (`pytest`), and Node dashboard tests (`node:test`). See [PROGRESS.md](PROGRESS.md) for the latest measured results.

## Limitations

- The workload is synthetic and dense-only; there is no trained-model accuracy evaluation.
- Calibration uses one seed and compares against the Python cycle-stepped simulator; RTL stalls and hardware memory latency are not yet modeled or measured.
- C and RTL bit-exact agreement and RTL cycle agreement are pending and have not been run locally (no C/RTL/Verilator/Yosys/cocotb toolchain installed).
- Area and energy are placeholder models; there is no synthesis result.
- The dashboard is generated from `src/chipforge/web`; a non-editable install does not yet bundle those assets (`pyproject.toml` is a protected path).
- The C runtime, RTL tile, cocotb test and multi-fidelity search remain planned.
