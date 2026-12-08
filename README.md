# ChipForge

A configurable INT8 AI accelerator design and hardware/software co-design toolkit, verified entirely through software simulation.

## Problem

Embedded AI inference faces strict limits on chip area, energy, memory bandwidth and speed, and choosing hardware configurations by hand can miss better trade-offs.

## Target Audience

Hardware and computer-architecture researchers, embedded-AI developers and accelerator engineers.

## Proposed Solution

A parameterized systolic-array accelerator in SystemVerilog, a C reference runtime and driver, automated bit-exact verification against the reference, and a cost model that drives a budgeted search over hardware configurations.

## Core Technical Contribution

Bit-exact RTL verification against a C reference implementation, a cycle-level performance model and multi-fidelity design-space exploration that limits the number of expensive synthesis runs.

## Planned Technology

- **Required core:** C, SystemVerilog, Python (cocotb verification framework), Verilator, Yosys for synthesis where feasible in hosted runners, an existing simulated RISC-V host platform.
- **Optional extensions:** bounded synthesis sweeps in permitted hosted runners.

No FPGA, tapeout or hand-written assembly is required. RTL simulation results, synthesis estimates and modeled energy will be reported as distinct categories, and no physical measurements will be claimed.

## Research Direction

Budgeted hardware/software co-design for quantized edge inference: can the search find better constrained configurations with fewer synthesis evaluations? Planned baselines are scalar and optimized C, a fixed accelerator configuration, random search, grid search, and Gemmini or comparable parameterized accelerators.

## Development Status

**Planning.** No implementation exists yet.

## Roadmap

1. C reference INT8 inference kernels.
2. Processing-element array RTL with bit-exact tests.
3. Scratchpad, control logic and the C driver.
4. Cycle model and cost model.
5. Design-space search with synthesis.
6. Evaluation and report.

## Portfolio

[sahilregonda.com/chipforge](https://sahilregonda.com/chipforge) (planned; this page does not exist yet).
