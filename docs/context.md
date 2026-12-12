# ChipForge: context
## Delivery contract
- Desktop + CLI. Open directly in the working tool. No marketing homepage.
- Release scenario: Compare signed quantized inference with RTL vectors at rounding and saturation boundaries.
- Use this repository's own ignored .env. Keep the CPU fixture runnable without paid services.
- Verify failure handling, clean install, packaging and online CPU execution. Record commands and gaps in PROGRESS.md.
## Purpose
Embedded inference requires tradeoffs among arithmetic, memory traffic, latency and hardware cost. ChipForge gives architecture researchers and accelerator developers a simulated co-design toolkit for evaluating configurable quantized inference designs.
## Required release
- A C reference inference runtime.
- SystemVerilog RTL simulation and automated bit-exact tests.
- A CPU cost model.
- Small design-space exploration, with online synthesis where feasible.
## Optional extensions
- Optional: bounded synthesis sweeps in permitted hosted runners.
- Optional: an existing simulated RISC-V host and C driver integration.
- Optional: multi-fidelity search and Pareto-front visualization.
- Optional: broader inference workloads when the CPU resource envelope permits.
## Out of scope
- Physical FPGA deployment, fabrication or chip tapeout.
- Hand-written assembly or required physical hardware.
- Claiming modeled energy as measured silicon energy.
- Guaranteed synthesis reductions or hardware improvements from appendix targets.
## Stack
- C for reference inference, tensor packing and simulated driver behavior.
- SystemVerilog for configurable accelerator RTL.
- Python for verification, cost models and design-space search.
- Candidate: Verilator for CPU RTL simulation; cocotb for automated verification.
- Candidate: NumPy for numerical references; CMake for native builds.
- Optional technologies: Yosys for synthesis estimates; an existing RISC-V simulator for host integration.
## Engineering constraints
- Provide online CPU development, installation, testing, benchmarking, packaging and demonstration.
- Start with the unverified planning envelope of 2 vCPUs, 4 GB RAM and 10 GB storage.
- Use GitHub Actions for builds, tests, benchmark smoke tests and release packaging.
- Keep all hardware execution software-simulated.
- Specify quantization, accumulation, rounding and requantization for bit-exact comparison.
- Seed workloads and searches; use small licensed models or generated tensors.
- Verify hosted tool support and require no mandatory incremental spend.
## Evidence rules
- Separate measured CPU runtime, simulated RTL cycles and synthesis estimates.
- Label energy and area cost-model outputs as estimates with explicit assumptions.
- State that physical hardware and silicon measurements are unvalidated.
- Report bit-exact failures, search budgets, repeated comparisons and negative results.
- Existing implementation. Verify from a clean install before any release claim.
## Key risks
- Hosted Verilator/Yosys support is not yet verified.
- Cost models may misrank designs without calibration.
- Local status (2026-12-12): the C reference and the RTL (Icarus 11, simulated) both pass 484/484 requant and 208/208 MAC vectors bit-exact. The PE-array RTL matches arraysim outputs and cycles at all 16 sweep sizes (2..16). The portable Windows desktop ZIP passes a clean unpack test. An additive CI workflow is written but has not run. Yosys 0.23 verified generic resource counts at all 16 shapes. The CPU-only procedure is in README.md. Pending work includes RTL load timing and native Windows simulator validation. Audit: `docs/upstream-audit.md`.
## Open questions for the owner
- Which small quantized workloads and accelerator configurations define the first release?
- Which permitted hosted runner and fallback support RTL simulation and optional synthesis?
- What cost-model assumptions and validation criteria should govern design comparisons?
