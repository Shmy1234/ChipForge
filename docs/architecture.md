# ChipForge architecture (base version)

Draft, scoped to the base version. Dependencies point one way: `cli` to `explore` to `costmodel`, `arraysim`, `pareto`, `report`; those to `reference`, `quant`, `model`, `fixture`. Nothing imports `cli`.

## Implementation status

The Python reference, fixtures, array simulator, cost model and Pareto utilities exist. `scratch_probe.py` composes fixture generation, simulation and cycle-model fitting for a seeded calibration experiment. CLI, environment settings, exploration, report generation, C and RTL integration are proposed below; they are not implemented or verified yet.

The probe fits all simulated points, then separately fits a training subset and reports held-out errors. It does not enforce the proposed calibration threshold, compute a search budget or produce a Pareto report. Analytic load features do not account for scratchpad weight residency or partial-tile traffic as precisely as the simulator; held-out evaluation is necessary before trusting model-driven ranking.

## Layout (current and proposed)
- `src/chipforge/`: Python package, standard library only.
  - `quant.py`: int8 clamp and requantization, the single arithmetic definition.
  - `model.py`: frozen dataclasses for layers, models and samples.
  - `reference.py`: dense layer and MLP forward pass.
  - `fixture.py`: seeded model and input generation, text serialization shared with C.
  - `arraysim.py`: output-stationary N x M array stepped cycle by cycle, tiling, per-layer and per-network simulated cycles, skewed input schedules intended for the future RTL test.
  - `costmodel.py`: analytic features, least-squares fit, held-out error, area estimate, energy model.
  - `pareto.py`: dominance and front extraction.
  - Proposed `explore.py`: exhaustive simulator sweep and model-driven sweep, coverage and budget.
  - Proposed `report.py`: JSON and static HTML output.
  - Proposed `settings.py`: typed environment configuration. Proposed `cli.py`: entry point.
- Proposed `c/`: C17 reference runtime (`include/`, `src/`, `tests/`), built by a root `CMakeLists.txt`, tested with CTest against `fixtures/`.
- Proposed `hw/rtl/`: SystemVerilog PE, array, requantizer and tile top. Proposed `hw/tb/`: cocotb test and Makefile for Verilator.
- Proposed `fixtures/`: golden model, inputs and expected outputs produced by the Python reference.
- `tests/`: Python tests.

## Evidence labels
- cycles: simulated (Python array model; RTL agreement is pending a future cocotb test and CI integration).
- area: estimated (linear placeholder model, constants in `costmodel.py`).
- energy: modeled (per-operation constants, assumptions printed in every report).
- wall-clock time: measured, never mixed with the others.

## Hardware verification
`verify` has no hardware steps yet and fails when a top-level `rtl/` exists. The proposed RTL location is `hw/`. Adding Verilator and cocotb steps to `verify` is a protected-change ticket.
