# ChipForge architecture (base version)

Scoped to the base version. Dependencies point one way: `cli` to `workflow`, then to `report` and `checks`. `report` uses `costmodel`, `arraysim`, `pareto` and `fixture`. `checks` uses `vectors` and `arraysim`. Those rest on `reference`, `quant`, `model` and `rng`. Only `__main__` imports `cli`.

## Implementation status

The Python reference, array simulator, cost model, design-space report, CLI, C reference, RTL and two desktop apps are implemented. [Reproduction](reproduction.md) lists the commands and [array validation](array-validation.md) records what the hardware checks establish. There is no scratchpad or DRAM controller in RTL and no physical FPGA run.

`chipforge report` simulates 48 configurations, fits the cycle model on 12 and evaluates it on the other 36. A 10% held-out error limit blocks model-driven ranking when the model misses. The improved model shares its compute and load terms with the simulator, so low error between them says nothing about hardware accuracy.

`scratch_probe.py` is an early seeded calibration experiment. `report.py` supersedes it and nothing imports it.

## Layout
- `src/chipforge/`: Python package, standard library only.
  - `quant.py`: int8 clamp and requantization, the single arithmetic definition in Python.
  - `model.py`: frozen dataclasses for layers, models and samples.
  - `reference.py`: dense layer and MLP forward pass.
  - `rng.py`, `fixture.py`: seeded model and input generation.
  - `arraysim.py`: output-stationary N x M array stepped cycle by cycle, tiling, per-layer and per-network simulated cycles, skewed input schedules.
  - `costmodel.py`: analytic features, least-squares fit, held-out error, area estimate, energy model.
  - `pareto.py`: dominance and front extraction.
  - `report.py`: design-space sweep, calibration gate, model-driven ranking and evidence labels. `workflow.py` writes `report.json`.
  - `vectors.py`, `checks.py`: test vectors and the C and RTL comparisons against the Python reference.
  - `cli.py`: `report`, `vectors`, `c-check`, `rtl-check` and `desktop` commands. `--seed` overrides `RANDOM_SEED`.
  - `desktop.py`: Tk workbench over the same workflow.
  - `c/`: C reference runtime and checker, compiled by `chipforge c-check`.
  - `rtl/`: SystemVerilog requantizer, MAC and PE array with their benches, simulated by `chipforge rtl-check`.
- `scripts/`: independent array trace oracle, SCALE-Sim schedule comparison and Yosys synthesis.
- `results/array/`: compact copies of the array validation and schedule reports.
- `desktop/`: Tauri app. `packaging/`: Windows build and package checks. `site/`: website and run library.
- `tests/`: Python tests and the array trace bench.

## Evidence labels
- cycles: simulated (Python array model). `rtl-check` matches its outputs and cycle counts in Icarus at all 16 swept array shapes, with loads modeled by the bench.
- area: estimated (linear placeholder model, constants in `costmodel.py`).
- energy: modeled (per-operation constants, assumptions printed in every report).
- wall-clock time: measured, never mixed with the others.

## Hardware verification

The [hardware workflow](../.github/workflows/chipforge-hardware.yml) runs the C and RTL checks, generic Yosys sweep, Icarus and Verilator array traces and SCALE-Sim comparison on pull requests and `main`. `verify` covers Python, docs and hygiene only. It has no hardware steps and fails if a top-level `rtl/` exists, so the RTL lives inside the package.
