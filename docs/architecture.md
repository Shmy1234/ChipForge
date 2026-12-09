# ChipForge architecture (base version)

Draft, scoped to the base version. Dependencies point one way: `cli` to `explore` to `costmodel`, `arraysim`, `pareto`, `report`; those to `reference`, `quant`, `model`, `fixture`. Nothing imports `cli`.

## Layout
- `src/chipforge/`: Python package, standard library only.
  - `quant.py`: int8 clamp and requantization, the single arithmetic definition.
  - `model.py`: frozen dataclasses for layers, models and samples.
  - `reference.py`: dense layer and MLP forward pass.
  - `fixture.py`: seeded model and input generation, text serialization shared with C.
  - `arraysim.py`: output-stationary N x M array stepped cycle by cycle, tiling, per-layer and per-network simulated cycles, skewed input schedules used by the RTL test.
  - `costmodel.py`: analytic features, least-squares fit, held-out error, area estimate, energy model.
  - `pareto.py`: dominance and front extraction.
  - `explore.py`: exhaustive simulator sweep and model-driven sweep, coverage and budget.
  - `report.py`: JSON and static HTML output.
  - `settings.py`: typed environment configuration. `cli.py`: entry point.
- `c/`: C17 reference runtime (`include/`, `src/`, `tests/`), built by the root `CMakeLists.txt`, tested with CTest against `fixtures/`.
- `hw/rtl/`: SystemVerilog PE, array, requantizer and tile top. `hw/tb/`: cocotb test and Makefile for Verilator.
- `fixtures/`: golden model, inputs and expected outputs produced by the Python reference.
- `tests/`: Python tests.

## Evidence labels
- cycles: simulated (Python array model; RTL agreement checked in CI by the cocotb test).
- area: estimated (linear placeholder model, constants in `costmodel.py`).
- energy: modeled (per-operation constants, assumptions printed in every report).
- wall-clock time: measured, never mixed with the others.

## Hardware verification
`verify` has no hardware steps yet and fails when a top-level `rtl/` exists, so the RTL lives under `hw/`. Adding Verilator and cocotb steps to `verify` is a protected-change ticket.
