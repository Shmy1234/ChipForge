# ChipForge | Accelerator Co-Design, With a Calibration Gate

Accelerator design is a search across compute, memory traffic, area and energy; a cheap model can rank the wrong hardware when its assumptions break.
ChipForge couples a cycle-stepped INT8 systolic-array simulator to a held-out calibration gate, making model trust visible before design-space ranking.

**Python 3.11+ / standard-library runtime / CLI / research prototype**
**Sahil Regonda ([Shmy1234](https://github.com/Shmy1234))** ? [Architecture](docs/architecture.md) ? [Verification record](PROGRESS.md)


## In short

*AI accelerator design simulation.* I built ChipForge, a simulator for exploring AI accelerator designs. It lets me change processor configurations and memory capacity, then estimate the cost of loading data and performing calculations. I evaluated forty-eight configurations across four synthetic workloads and built a model to rank candidate designs. I fitted it on twelve configurations and evaluated it on the remaining thirty-six against the simulator.

**Walkthrough video:** [watch the two-minute demo](docs/media/walkthrough.mp4). It walks through the real app, the key code and the measured results, with music, sound effects and burned-in captions. An [SRT copy](docs/media/walkthrough.srt) and the [image credits](docs/media/walkthrough-credits.md) are alongside.

## Headline Performance & Verification Metrics

All numbers below come directly from `python -m chipforge report` (seed `1234`, synthetic `16 -> 24 -> 10` workload, batch `8`, `8` B/cycle bus). Cycles are from the Python simulator, not RTL. Area is in arbitrary units from a linear estimate. Energy uses uncalibrated per-operation constants. None is measured on hardware.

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

The non-bus-aligned experiment uses the same report API with explicit dimensions:

```sh
python -c "from chipforge.report import ReportSettings, build_report; import json; print(json.dumps(build_report(ReportSettings(seed=1234, dims=(13, 19, 7))), indent=2))"
```

### Site run library

The website serves a seeded library of 192 runs produced by `desktop/engine.py seed`: the same 48 array configurations over four synthetic workloads (seed `1234`). CI regenerates it and fails if a single byte changes. All values are simulated cycles from the Python simulator.

| Workload | Cycles, smallest to fastest array | Speedup | Fastest array | Pareto front | Held-out model error vs coarse baseline |
| --- | ---: | ---: | --- | ---: | ---: |
| `mlp-s` (16 -> 24 -> 10) | 2,076 to 259 | 8.0x | 8x16 / 128 B | 17 of 48 | 0.0% vs 31.9% |
| `mlp-m` (32 -> 64 -> 16) | 9,696 to 883 | 11.0x | 8x16 / 128 B | 8 of 48 | 0.0% vs 29.0% |
| `deep` (64 -> 32 -> 32 -> 10) | 10,620 to 987 | 10.8x | 8x16 / 128 B | 10 of 48 | 0.0% vs 26.3% |
| `bottleneck` (8 -> 128 -> 8) | 6,960 to 847 | 8.2x | 8x16 / 128 B | 8 of 48 | 0.0% vs 15.3% |

The 0.0% is exact by construction, not a measured accuracy claim. The fitted cycle model uses the same compute and load terms that the simulator adds up, so it reproduces held-out simulated cycles exactly. The coarse baseline, which ignores scratchpad residency, misses by 15 to 32%. The site shows this as "Exact" with the same explanation.

## Key Engineering Highlights & Tradeoffs

- **Hardware and memory co-design.** Output-stationary accumulation, partial tiles, scratchpad residency and DRAM/SRAM traffic expose why a larger array does not automatically win. The sweep covers rows/columns `{2, 4, 8, 16}` and scratchpads `{128, 256, 512}` B.
- **Calibration is an admission policy.** Fit two coefficients on 12 configurations, evaluate 36 held-out points, and block model-driven ranking above 10% max error. Residuals include max, mean, P95, MAE, RMSE and R2, with sensitivity by residency, scratchpad, rows and columns.
- **An explicit accuracy/cost boundary.** Exhaustive simulation provides the reference front; analytic ranking reports front coverage. Zero residual on the bus-aligned workload is explained by bus rounding, with a non-aligned workload exposing non-zero error.
- **Bit-exact RTL boundary checks.** Signed requantization (round half up, saturate to int8, optional ReLU) is checked against SystemVerilog at rounding and saturation boundaries.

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
    Vectors[Boundary vectors] --> RTL[SystemVerilog requantizer in Icarus]
    Reference --> Vectors
```

Code is in [`src/chipforge`](src/chipforge): `arraysim`, `costmodel`, `pareto`, `report` (the sweep and calibration diagnostics), `vectors` and `rtl/` (requantizer RTL and testbench), `cli`. See the [architecture document](docs/architecture.md) for the architecture and integration plan.

| Module | Responsibility |
| --- | --- |
| [fixture.py](src/chipforge/fixture.py), [reference.py](src/chipforge/reference.py), [quant.py](src/chipforge/quant.py) | Seeded dense INT8 workload; integer reference, requantization, saturation and optional ReLU |
| [arraysim.py](src/chipforge/arraysim.py) | Cycle stepping, tiling, residency and traffic accounting |
| [costmodel.py](src/chipforge/costmodel.py), [pareto.py](src/chipforge/pareto.py) | Analytic features, calibration, diagnostics and non-dominated fronts |
| [report.py](src/chipforge/report.py), [cli.py](src/chipforge/cli.py) | Reproducible report.json evidence and CLI summary |

## 60-Second Interactive Demo

After an editable install (`python -m pip install -e .`), one command generates the report and prints a labeled summary:

```sh
python -m chipforge report
```

Python 3.11+; no runtime dependencies. For an isolated environment, run `python -m venv .venv` and activate it before installing. On Windows, the interpreter is `.venv\Scripts\python.exe`; on Unix it is `.venv/bin/python`.

1. Select `2x2 / 128 B`, then `8x16 / 128 B`: follow the linked inspector, roofline and table.
2. Press **Play flow**, **Step flow** and **Reset flow** to explore the output-stationary array illustration, explicitly labeled **Conceptual / Not RTL**.
3. Filter to **Pareto front only**, sort energy, then switch calibration from **Improved** to **Coarse v1**: ranking becomes unavailable when the gate refuses the model.
4. Share the URL hash to preserve the selected configuration, axes, filters and calibration variant.

`--out DIR` changes the destination (default `artifacts/report`); `--seed N` overrides `RANDOM_SEED` (default `1234`). The demo takes about a second and writes `report.json`. The older probe is `python scratch_probe.py`.

| Calibration gate refusing Coarse v1 | Mobile, 390px |
| --- | --- |

## Verification & Reproducibility

```sh
python -m pip install -e .
python -m pip install -r requirements-dev.txt
python -m chipforge report
./verify --fast
python scripts/guard.py docs
python scripts/guard.py hygiene
```

On Windows, use Git Bash: `bash ./verify --fast`. Verification runs Ruff format/lint, strict mypy, docs/hygiene guards and pytest. Full verification also checks changes against the base branch. Protected paths require the repository label. See [PROGRESS.md](PROGRESS.md). Generated evidence is written to `artifacts/report/report.json`; its simulated, estimated and modeled labels are part of the report contract.

## Scope & Limitations

- The workload is synthetic and dense-only; there is no trained-model accuracy evaluation.
- Calibration uses one seed and compares against the Python cycle-stepped simulator; RTL stalls and hardware memory latency are not yet modeled or measured.
- Bit-exact checks: `chipforge c-check --cc "zig cc"` (C99 reference) and `chipforge rtl-check` (Icarus Verilog 11+, simulated) both compare against the Python reference on 484 requantization vectors and 208 eight-lane MAC vectors. The RTL check also runs the output-stationary PE array at every sweep size (rows and cols in 2, 4, 8, 16; 16 shapes, 8 tiles each) and matches `arraysim` outputs and cycle counts.
- Portable Windows desktop ZIP: `python packaging/build_desktop.py` (PyInstaller in an isolated venv) writes `artifacts/release/chipforge-desktop-<version>-win64.zip`. The ZIP includes LICENSE, README.txt and NOTICES.txt. The compiler and simulator are not bundled; see README.txt in the ZIP for the native and WSL setup. `chipforge desktop` opens a Tk workbench that runs the same report and checks. The RTL bench holds the array during modeled loads. The array has no scratchpad or DRAM controller.
- Area and energy remain uncalibrated models. The separate Yosys sweep estimates generic resources only.
- [Independent INT8 validation](docs/array-validation.md) covers every accumulator on 605 edges per simulator, three SCALE-Sim schedules and a Xilinx 7-series synthesis estimate.

## CPU-only verification

Use Python 3.11+ with Tk, Git and a virtual environment named `.venv`. Install the project and development requirements as above. On Windows run `& "C:/Program Files/Git/bin/bash.exe" ./verify --fast` from PowerShell to select Git Bash explicitly. On headless Ubuntu install `python3-tk xvfb xauth` and run `xvfb-run -a ./verify --fast`. The Tk tests create real widgets and require a display. No GPU, FPGA or cloud service is required.

For hardware checks install `gcc iverilog yosys` on Ubuntu. Run the following from the checkout with the environment active, including when using WSL.

```sh
chipforge c-check --cc gcc
chipforge rtl-check
python scripts/synthesize.py
```

The sequential Yosys sweep reads the checkout's PE RTL and runs hierarchy checks, process conversion, optimization and structural checks. It writes `artifacts/synthesis/pe_array.json` after all 16 shapes pass. Each PE has one signed 8x8 multiply with a 16-bit result and one 32-bit accumulator. Unused edge forwarding registers are optimized away. The checker expects the width-specific generic cell names emitted by Yosys 0.23. A different optimization or naming convention requires review. These counts provide no timing, physical area or power measurement.

For a Windows x64 build install the current project and PyInstaller in a fresh Python 3.11 environment, run `python packaging/build_desktop.py`, then run `./packaging/verify_desktop.ps1` in PowerShell. Optionally pass `-Zig C:\tools\zig\zig.exe` to include the C check. The smoke test extracts into a temporary directory, restricts PATH and checks documents, sources, report, vectors and missing-tool exits.

## Offline Windows exploration

[Build and check both desktop apps](docs/offline-windows.md) without an account. The portable Tk app writes the same 48-point JSON sweep as the installed CLI. The Tauri app runs the bundled simulator for the small synthetic workload. Select rows, columns and scratchpad size to inspect a point. Editing the seed clears the old results until a new run succeeds. The four-workload catalog belongs to the site.

## Companion site and Tauri workbench

![ChipForge homepage](docs/images/site-home.png)

![ChipForge dashboard in the guest demo](docs/images/site-dashboard.png)

The homepage hero is an animated systolic array. Operand packets stream in from the west and north edges and a diagonal wavefront lights each processing element in turn, the order a real systolic array fires in. The headline metrics count up from the seeded data, tiles enter staggered, sections reveal on scroll and the example image tilts on hover. A grain and accent-gradient backdrop sits behind every page. All motion stops under `prefers-reduced-motion`, and signed-out visits to `/app` get a 307 to sign-in.

See the [site setup](site/README.md) for the hosted design library and guest demo. The desktop UI bundles the same workbench and a Python simulator sidecar. Install the Rust MSVC toolchain, Windows SDK, WebView2, Node 24 and Python 3.11. Run `npm --prefix site ci`, install the Python project and PyInstaller in `.venv`, then run `./desktop/build.ps1` from PowerShell in the repository root. NSIS output is under `desktop/target/release/bundle/nsis`. The installer is unsigned. Windows SmartScreen may warn about the unknown publisher. Verify the download and build from source if unsure.

Set CHIPFORGE_URL to the HTTPS site origin before building for deployment. Local builds use http://localhost:3169. Run locally works offline. To connect, sign in on the site, open Settings and get a device code. Enter the code within five minutes. Only Push to Library sends the selected result. Closing the app forgets the credential.
