# ChipForge | Accelerator Co-Design, With a Calibration Gate

Accelerator design is a search across compute, memory traffic, area and energy; a cheap model can rank the wrong hardware when its assumptions break.
ChipForge couples a cycle-stepped INT8 systolic-array simulator to a held-out calibration gate, making model trust visible before design-space ranking.

**Python 3.11+ / standard-library runtime / static JavaScript dashboard / research prototype**
**Sahil Regonda ([Shmy1234](https://github.com/Shmy1234))** ? [Architecture](docs/architecture.md) ? [Walkthrough](docs/video-notes.md) ? [Verification record](PROGRESS.md)

![ChipForge drafting bench dashboard: calibration gate, PE array and Pareto trade-offs side by side](docs/images/dashboard-desktop-dark.png)

## Headline Performance & Verification Metrics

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

| Verification result | Recorded evidence | Reproduce |
| --- | --- | --- |
| Python checks | 91 tests passed; format, lint and strict types passed | `./verify --fast` |
| Dashboard unit checks | 15/15 passed | `node --test tests/test_dashboard.mjs` |
| Browser accessibility and layout | 0 console errors, 0 horizontal overflow, 0 axe violations at 1440px dark/light and 375px dark on the v4 dashboard; v5 recheck: 0 console errors and 0 horizontal overflow at 1440, 1024 and 390px | Recorded manual Playwright + axe run in [PROGRESS.md](PROGRESS.md) |

The non-bus-aligned experiment uses the same report API with explicit dimensions:

```sh
python -c "from chipforge.report import ReportSettings, build_report; import json; print(json.dumps(build_report(ReportSettings(seed=1234, dims=(13, 19, 7))), indent=2))"
```

## Key Engineering Highlights & Tradeoffs

- **Hardware and memory co-design.** Output-stationary accumulation, partial tiles, scratchpad residency and DRAM/SRAM traffic expose why a larger array does not automatically win. The sweep covers rows/columns `{2, 4, 8, 16}` and scratchpads `{128, 256, 512}` B.
- **Calibration is an admission policy.** Fit two coefficients on 12 configurations, evaluate 36 held-out points, and block model-driven ranking above 10% max error. Residuals include max, mean, P95, MAE, RMSE and R2, with sensitivity by residency, scratchpad, rows and columns.
- **An explicit accuracy/cost boundary.** Exhaustive simulation provides the reference front; analytic ranking reports front coverage. Zero residual on the bus-aligned workload is explained by bus rounding, with a non-aligned workload exposing non-zero error.
- **Inspectability across the stack.** Scatter, roofline, table and conceptual array playback share selection state; keyboard navigation, reduced-motion behavior and URL hash state make the reasoning explorable.

## System Architecture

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

| Module | Responsibility |
| --- | --- |
| [fixture.py](src/chipforge/fixture.py), [reference.py](src/chipforge/reference.py), [quant.py](src/chipforge/quant.py) | Seeded dense INT8 workload; integer reference, requantization, saturation and optional ReLU |
| [arraysim.py](src/chipforge/arraysim.py) | Cycle stepping, tiling, residency and traffic accounting |
| [costmodel.py](src/chipforge/costmodel.py), [pareto.py](src/chipforge/pareto.py) | Analytic features, calibration, diagnostics and non-dominated fronts |
| [report.py](src/chipforge/report.py), [page.py](src/chipforge/page.py), [web](src/chipforge/web) | Reproducible evidence and self-contained dashboard |

## 60-Second Interactive Demo

After an editable install (`python -m pip install -e .`), one command generates the report and opens the dashboard:

```sh
python -m chipforge demo
```

Python 3.11+; no runtime dependencies. For an isolated environment, run `python -m venv .venv` and activate it before installing. On Windows, the interpreter is `.venv\Scripts\python.exe`; on Unix it is `.venv/bin/python`.

1. Select `2x2 / 128 B`, then `8x16 / 128 B`: follow the linked inspector, roofline and table.
2. Press **Play flow**, **Step flow** and **Reset flow** to explore the output-stationary array illustration, explicitly labeled **Conceptual / Not RTL**.
3. Filter to **Pareto front only**, sort energy, then switch calibration from **Improved** to **Coarse v1**: ranking becomes unavailable when the gate refuses the model.
4. Share the URL hash to preserve the selected configuration, axes, filters and calibration variant.

`--no-open` skips the browser; `--out DIR` changes the generated destination; `--seed N` overrides `RANDOM_SEED` (default `1234`). The demo takes about a second and rewrites `dashboard/`. The older probe is `python scratch_probe.py`.

| Calibration gate refusing Coarse v1 | Mobile, 390px |
| --- | --- |
| ![ChipForge with the coarse v1 baseline refused by the calibration gate](docs/images/dashboard-desktop-light.png) | ![ChipForge mobile dashboard](docs/images/dashboard-mobile.png) |

## Verification & Reproducibility

```sh
python -m pip install -e .
python -m pip install -r requirements-dev.txt
python -m chipforge demo --no-open
./verify --fast
node --test tests/test_dashboard.mjs
python scripts/guard.py docs
python scripts/guard.py hygiene
```

On Windows, use Git Bash: `bash ./verify --fast`. Verification runs Ruff format/lint, strict mypy, docs/hygiene guards and pytest. Dashboard tests run separately. The recorded full run also passed diff and commit guards; see [PROGRESS.md](PROGRESS.md). Generated evidence lives in [dashboard/report.json](dashboard/report.json); its simulated, estimated and modeled labels are part of the report contract.

## Scope & Limitations

- The workload is synthetic and dense-only; there is no trained-model accuracy evaluation.
- Calibration uses one seed and compares against the Python cycle-stepped simulator; RTL stalls and hardware memory latency are not yet modeled or measured.
- C and RTL bit-exact agreement and RTL cycle agreement are pending and have not been run locally (no C/RTL/Verilator/Yosys/cocotb toolchain installed).
- Area and energy are placeholder models; there is no synthesis result.
- The dashboard is generated from `src/chipforge/web`; a non-editable install does not yet bundle those assets (`pyproject.toml` is a protected path).
- The C runtime, RTL tile, cocotb test and multi-fidelity search remain planned.
