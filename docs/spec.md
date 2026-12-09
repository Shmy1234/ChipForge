Status: draft, pending owner approval

# ChipForge spec: base version (v0.1 slice)

## Problem
An architecture researcher or accelerator developer choosing a quantized-inference accelerator has to trade cycles, area and energy against each other. Evaluating each configuration with RTL simulation is slow, so cheap analytic estimates are tempting, but they are only useful once they have been checked against the slower simulation.

## Users and workflow
1. The user generates a small seeded int8 MLP and input batch.
2. The user runs it through the C reference runtime and through the simulated systolic array for a chosen configuration and confirms the outputs are bit-identical.
3. The user runs a design-space exploration over array rows, array columns and scratchpad size. A two-parameter analytic cost model is fitted on training configurations, checked on held-out configurations, and only then used to rank the whole space.
4. The user opens a static Pareto page showing cycles, area and energy per configuration, each labelled by evidence type.

## Scope
- Required core in this base: int8 MLP (dense layers) with int32 accumulation; C reference runtime; Python reference, cycle-stepped array model, cost model, search and Pareto page; SystemVerilog PE array tile with bit-exact cocotb test.
- First release (later): im2col and small CNN, trained int8 weights, Yosys area estimates replacing the placeholder area model, calibration of the energy constants, Vite page on Pages.
- Later: RISC-V host and C driver, multi-fidelity search.

## Non-goals
- Physical FPGA deployment, fabrication, tapeout, hand-written assembly.
- Claiming modeled energy or estimated area as measured.
- Guaranteed reductions or improvements from appendix targets.

## Functional requirements
1. Arithmetic is defined once: int8 inputs and weights, int32 accumulation, int32 bias added before requantization, requantization as `clamp_int8(floor((acc + bias) * multiplier / 2^shift + 1/2))` evaluated with exact 64-bit integers, optional ReLU after clamping.
2. The C runtime, the Python reference and the RTL requantizer produce identical results for all inputs, including negative values and saturation.
3. A seeded fixture generator produces the same model and inputs for the same seed.
4. The simulated N x M output-stationary systolic array produces outputs bit-identical to the reference for any layer shape, including shapes that are not multiples of N or M.
5. Simulated tile cycles are `K + N + M - 1` for reduction length K (one clear cycle plus `K + N + M - 2` streaming cycles); the RTL test asserts the same count.
6. The analytic cost model has two coefficients fitted by least squares on training configurations and reports error on held-out configurations; the model-driven search refuses to run when held-out maximum relative error exceeds the configured limit.
7. Area is an estimate from a stated linear model, energy is modeled from stated per-operation constants; both carry their assumptions in every report.
8. The exploration reports the budget used (simulator runs, model evaluations), the Pareto front over cycles, area and energy, and the coverage of the exhaustive front by the model-driven front.
9. A static HTML page lists every configuration with labelled units and evidence type and plots cycles against area.
10. A single command line entry point exposes fixture generation, bit-exact inference check and exploration.

## Nonfunctional requirements
- CPU only; runs within 2 vCPU, 4 GB RAM, 10 GB disk; Python standard library only in this base.
- Deterministic: all randomness comes from an injected seeded generator; configuration from `RANDOM_SEED`, `LOG_LEVEL`, `APP_ENV`.

## Success criteria
Each will map to an acceptance test in `acceptance/` once the owner approves this spec; none are written yet.
1. Reference, array model and C runtime agree on the golden fixture (name: `test_bit_exact_golden`).
2. Cycle model agrees with the RTL tile count (name: `test_tile_cycles_match_rtl`).
3. Search refuses an uncalibrated model (name: `test_search_requires_calibration`).
4. Pareto page contains every configuration with its evidence labels (name: `test_pareto_page_labels`).

## Research hypothesis and evaluation protocol
- Hypothesis: a calibrated analytic model finds near-Pareto-optimal configurations at a fraction of simulation cost.
- Baselines: exhaustive simulator sweep of the space.
- Metrics: held-out relative cycle error (simulated), Pareto coverage, simulator runs used.
- Seeds: `RANDOM_SEED` drives the train/held-out split and the fixture. Repeats beyond one seed are not part of this base.

## Testing decisions
- Seams: the arithmetic definition (shared golden vectors across Python, C and RTL), the array model against the reference, the exploration report, the CLI.
- Good test: asserts an observable output or count for a seeded input, with property checks over shapes.
- Prior art: none in this repository.

## Open questions
- Which trained workload replaces the generated fixture for the first release.
- Yosys availability and cost in hosted runners; until it is verified the area model is a placeholder.
- Whether the held-out error limit of 10 percent is acceptable.
