# ChipForge

Explore INT8 systolic-array trade-offs: a seeded Python reference, a cycle-stepped array simulator, an analytic cost model with a calibration gate, and a static design-space dashboard.

**Status: research prototype.** The Python core and the dashboard run locally with the standard library only. The C runtime, RTL checks and search CLI are planned; the [base specification](docs/spec.md) awaits owner approval.

[screenshot: dashboard overview with KPI tiles, design-space scatter and selected-configuration panel]

## Problem

Choosing an inference accelerator means balancing latency, memory traffic, area and energy. Simulating every configuration is slow, so cheap analytic models are tempting, but they are only trustworthy once checked against the slower simulation. ChipForge makes that check explicit: a two-coefficient cost model is fitted on a few simulated configurations, tested on held-out ones, and refused for ranking when its error is too high.

## What it does

- Generates a seeded synthetic dense INT8 network (16 -> 24 -> 10, batch 8) with requantization, saturation and optional ReLU, plus an integer Python reference.
- Simulates an output-stationary array cycle by cycle, with tiling, partial tiles, scratchpad weight residency and DRAM/SRAM traffic counts.
- Sweeps 48 configurations (rows and columns in {2, 4, 8, 16}, scratchpad {128, 256, 512} bytes), computing simulated cycles, estimated area and modeled energy for each.
- Extracts the exhaustive Pareto front over cycles, area and energy, and plots a roofline of attained MACs per cycle against arithmetic intensity.
- Fits the cost model on 12 configurations, measures error on the other 36, and applies a 10% gate before any model-driven ranking.
- Writes a self-contained `dashboard/index.html` (sortable table, selectable axes, keyboard-accessible charts) and `dashboard/report.json`.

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

The demo simulates the design space (about a second), rewrites `dashboard/`, and opens the page. Use `--no-open` to skip the browser and `--out DIR` to change the directory. The seed comes from `RANDOM_SEED` (default 1234). The older single-purpose probe is still available as `python scratch_probe.py`.

## Architecture

```mermaid
flowchart LR
    Seed[Seeded generator] --> Fixture[Synthetic model and inputs]
    Fixture --> Reference[Integer Python reference]
    Fixture --> Array[Cycle-stepped array simulator]
    Fixture --> Features[Analytic features]
    Array --> Observed[Simulated cycles and traffic]
    Features --> Fit[Least-squares cost model]
    Observed --> Fit
    Fit --> Gate{Held-out error under 10%?}
    Gate -->|yes| ModelFront[Model-driven front]
    Gate -->|no| Refuse[Refuse model-driven ranking]
    Array --> Energy[Modeled energy]
    Config[Array configuration] --> Area[Estimated area]
    Observed --> Report[report.json]
    Energy --> Report
    Area --> Report
    Gate --> Report
    Report --> Page[Static dashboard page]
```

Code is in [`src/chipforge`](src/chipforge): `arraysim`, `costmodel`, `pareto`, `report` (the sweep), `page` and `web/` (dashboard assets), `cli`. See the [architecture document](docs/architecture.md) for the planned C and RTL integration.

## Results

All numbers come from `python -m chipforge demo` (seed 1234, synthetic workload). Cycles are from the Python simulator, not RTL. Area is in arbitrary units from a linear estimate. Energy uses uncalibrated per-operation constants. None is measured on hardware.

| Result | Value | Evidence |
| --- | ---: | --- |
| Configurations simulated | 48 | simulated |
| Cycle range across the space | 259 to 2,076 | simulated |
| Peak throughput (8x16, 128 B scratchpad) | 30.9 inferences per 1k cycles | simulated |
| Smallest area (2x2, 128 B) | 1,156 a.u. | estimated |
| Lowest energy (4x16, 512 B) | 33,622 pJ | modeled |
| Exhaustive Pareto front size | 17 of 48 | simulated cycles, estimated area, modeled energy |
| Held-out maximum cycle error (36 configurations) | 31.9% | modeled vs simulated |
| Held-out mean cycle error | 11.8% | modeled vs simulated |
| Calibration gate (10% limit) | refused | modeled |

The cost model does not pass its own gate on this space, so the model-driven search is refused and its coverage of the exhaustive front is not reported. Exhaustive simulation is the reference. An earlier 27-configuration probe over a smaller space (sizes up to 8) reached a held-out maximum error of 14.3% and a mean of 8.2%, still above the limit.

## Verification

```sh
.venv/bin/python -m pip install -r requirements-dev.txt
./verify --fast
```

On Windows, run `& 'C:\Program Files\Git\bin\bash.exe' ./verify --fast`. It runs formatting, lint, strict type checks, the docs and hygiene checks, and all tests. See [PROGRESS.md](PROGRESS.md) for the latest evidence.

## Limitations

- The workload is synthetic and dense-only; there is no trained-model accuracy evaluation.
- Calibration uses one seed. The two-coefficient model is too coarse for this space; improving it is open work.
- Cycles come from the Python simulator. C and RTL bit-exact agreement and RTL cycle agreement are pending and have not been run.
- Area and energy are placeholder models; there is no synthesis result.
- The dashboard is generated from `src/chipforge/web`; a non-editable install does not yet bundle those assets.
- The C runtime, RTL tile, cocotb test and multi-fidelity search remain planned.
