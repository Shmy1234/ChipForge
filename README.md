# ChipForge

Explore INT8 accelerator trade-offs with a seeded Python reference, a cycle-stepped systolic-array simulator and an analytic cost model.

**Status: research prototype.** The Python core runs locally. The C runtime, RTL verification, search CLI and visual dashboard remain planned; the [base specification](docs/spec.md) awaits owner approval.

## Why it exists

Choosing an inference accelerator means balancing latency, memory traffic, area and energy. Exhaustive hardware evaluation is expensive. ChipForge investigates whether a cheap analytic model can rank configurations after calibration against a slower simulator.

The current probe exposes a useful limitation: its held-out maximum cycle error exceeds the draft calibration target. It is a reproducible starting point for research, with no claims of hardware speedup or silicon measurements.

## What works today

- Seeded synthetic dense networks with INT8 inputs and weights, integer requantization, saturation and optional ReLU.
- A Python inference reference and shared text fixture serialization.
- A cycle-stepped output-stationary array, including tiling, partial tiles, scratchpad weight residency and memory traffic counts.
- Least-squares cycle estimation, explicit area and energy assumptions, and Pareto dominance utilities.
- A calibration probe comparing analytic predictions with simulated network cycles.

## Run the existing probe

Use Python 3.11 or newer. The runtime uses only the Python standard library. From the repository root, prepare a virtual environment once:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -e .
```

Then run the seeded probe with one command:

```sh
.venv/bin/python scratch_probe.py
```

On Windows PowerShell, setup is:

```powershell
py -3 -m venv .venv
& .\.venv\Scripts\python.exe -m pip install -e .
```

Then run:

```powershell
& .\.venv\Scripts\python.exe scratch_probe.py
```

The probe generates a synthetic 16 -> 24 -> 10 network with a batch of 8 and seed 1234. It simulates 27 configurations: rows and columns in {2, 4, 8}, scratchpad capacity in {128, 256, 512} bytes. It first fits all configurations, then fits a seeded subset of 9 and evaluates 6 held-out configurations. The remaining 12 are unused in that second fit/evaluation; all 27 have already been simulated. This probe does not demonstrate simulation-budget savings.

Output appears in this order: full-fit coefficients, full-fit maximum/mean relative error, subset-fit coefficients, held-out maximum/mean relative error. Errors are printed as fractions; multiply by 100 for percentages. The probe prints to the terminal and does not open a dashboard. The advertised `chipforge` package entry point is pending implementation; use the command above.

## Reproduced results

Produced by `scratch_probe.py` on the current prototype. Cycle observations come from the Python array simulator. These are errors against simulated cycles, not RTL or physical measurements.

| Metric | Result | Evidence |
| --- | ---: | --- |
| Full-fit maximum relative cycle error | 29.2761% | Modeled prediction vs simulated cycles |
| Full-fit mean relative cycle error | 6.7838% | Modeled prediction vs simulated cycles |
| Held-out maximum relative cycle error | 14.2821% | Modeled prediction vs simulated cycles |
| Held-out mean relative cycle error | 8.1883% | Modeled prediction vs simulated cycles |

The held-out maximum exceeds the draft 10% target. The probe reports the error but does not enforce a calibration gate. A model-driven search should remain unavailable until that gate is implemented and its acceptance tests are approved.

## Architecture

```mermaid
flowchart LR
    Seed[Injected seeded generator] --> Fixture[Synthetic model and inputs]
    Fixture --> Reference[Integer Python reference]
    Fixture --> Array[Cycle-stepped array simulator]
    Fixture --> Features[Analytic features]
    Array --> Observed[Simulated cycles and traffic]
    Features --> Fit[Least-squares cost model]
    Observed --> Fit
    Fit --> Probe[Calibration probe]
    Observed --> Probe
    Array --> Energy[Modeled energy]
    Config[Array configuration] --> Area[Estimated area]
    Reference --> Expected[Expected inference outputs]
```

The implementation lives in [`src/chipforge`](src/chipforge). [`tests`](tests) checks reference arithmetic, fixture replay, array/reference agreement, cycle accounting, cost fitting and Pareto behavior. The [architecture document](docs/architecture.md) separates the current modules from the proposed integration.

## Verification

Install development tools with the existing pinned requirements, then run:

```sh
.venv/bin/python -m pip install -r requirements-dev.txt
./verify --fast
```

On Windows, invoke verification through Git Bash:

```powershell
& 'C:\Program Files\Git\bin\bash.exe' ./verify --fast
```

The local fast run passes formatting, lint, strict types and all 51 tests. See [PROGRESS.md](PROGRESS.md) for the latest evidence and remaining checks. The [devcontainer](.devcontainer/devcontainer.json) is the documented toolchain environment.

## Limits and next steps

- The workload is synthetic and dense-only; there is no trained-model accuracy evaluation.
- Calibration uses one seed and a small design space. Generalization to other workloads is unverified.
- Cycle counts come from the Python simulator; C/RTL bit-exact agreement and RTL cycle agreement are pending.
- Area is a linear estimate in arbitrary units. Energy uses uncalibrated per-operation constants. Neither is a physical measurement or synthesis result.
- The pre-existing predicted-energy extension needs dedicated validation before it drives any search.
- Automated exploration, calibration refusal, report export, the browser demo and responsive/accessibility validation remain incomplete.

Next: approve the [draft spec and acceptance criteria](docs/spec.md), implement the calibration gate and workflow, then build the Pareto dashboard from generated reports.
