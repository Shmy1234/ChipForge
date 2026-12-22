# Upstream audit (2026-12-12)

This dated audit records earlier decisions. See the current scope below.

Sources: cached metadata in `../.plans/build/upstream/*.json` plus the upstream files read at the pinned SHA. No code was copied.

| Upstream | SHA / activity | License | Files read | Decision |
| --- | --- | --- | --- | --- |
| ucb-bar/gemmini | 27e74cd, pushed 2026-12-09 | BSD-3-Clause (LICENSE; repo metadata says NOASSERTION) | `src/main/scala/gemmini/PE.scala` (`PE`, `MacUnit`, `PEControl`) | Benchmark: reference for the output-stationary PE and MAC split. Chisel/Chipyard toolchain is too heavy (JVM, Verilator, hours of compute), so it is not a dependency. |
| The-OpenROAD-Project/OpenROAD | 7a07fa6, pushed 2026-12-12 | BSD-3-Clause | `src/OpenRoad.cc` (`OpenRoad::init`) | Defer: full place-and-route needs a PDK and much CPU and memory. Area stays an estimated model until a hosted Yosys/OpenROAD run is permitted. |
| cocotb/cocotb | 1d5e3bf, pushed 2026-12-10 | BSD-3-Clause | `src/cocotb_tools/runner.py` (`Runner.build`, `Runner.test`) | Defer: the build/test split is copied as a design only. Plain Icarus plus a `$fscanf` testbench gives the same bit-exact check with no Python simulator bridge. Adopt cocotb when array-level timing tests begin. |

## Contract and invariants
- `requantize(acc, multiplier, shift, relu)` = clamp_int8((acc*multiplier + 2^(shift-1)) >> shift) with an arithmetic (floor) shift, then ReLU. `acc` is int32, `multiplier` is in 0..2^31-1, `shift` is in 1..62.
- RTL `src/chipforge/rtl/requant.sv` uses 66-bit signed intermediates, so the computation cannot overflow (|product| + round < 2^63).
- Vector file line: `acc mult shift relu expected`, all values in two's-complement hex.

## Architecture and test plan
- `chipforge vectors` writes vectors. `chipforge rtl-check` compiles the packaged RTL and testbench with `iverilog -g2012`, runs `vvp`, and parses `RESULT total= mismatches=`. Exit codes: 0 pass, 3 simulator missing, 4 mismatch or simulator failure.
- Unit tests cover vector determinism, coverage of half-way ties for both signs, int8/int32 extremes, the hex format, packaged sources, and a missing simulator.
- Simulator evidence: Icarus 11.0 (Debian package extracted under ignored `artifacts/`, run in WSL) passes 484/484. A mutant without the rounding term fails 112/484.

## Round 3 addition
- `pe_array.sv` is a 4x4 output-stationary array with skewed inputs. The tile file holds the arraysim skew schedule plus the expected accumulators and cycle count. Result: 27/27 tiles agree on outputs and cycles. A mutant that breaks the A-operand forwarding fails 22/27.

## Round 2 additions
- C reference `src/chipforge/c/cf_ref.c` uses the same contract with an explicit floor shift, so it does not depend on implementation-defined `>>` of negative values. `cf_check requant|mac FILE` prints `RESULT`.
- MAC vectors: 8 int8 lanes, an int32 bias, then requantization (208 vectors, including all -128 lanes and int32 bias extremes). RTL `mac_requant.sv` is a clocked accumulator that feeds `requant`.
- Desktop: a Tk workbench (`chipforge desktop`) runs the report, C and RTL checks. It reuses `workflow.py`, so the CLI and desktop share one code path.
- Mutants: C without the rounding term fails 112/484 requant and 17/208 MAC. RTL MAC with an unsigned product extension fails 122/208.

## Current scope

The original 4x4 tile result above is historical. The current Icarus sweep covers 16 shapes. [Independent checks](array-validation.md) use a separate input-history oracle under Icarus and Verilator, compare three output-stationary schedules with SCALE-Sim and map one array with Yosys for Xilinx 7-series. These checks use neither cocotb nor OpenROAD. The schedule comparison covers operand requests, with no claim of end-to-end cycle equivalence or measured hardware performance.

[Desktop parity](offline-windows.md) checks the packaging and user controls against the Python CLI. All three interfaces share the simulator. Agreement cannot independently establish its accuracy. The site catalog spans four workloads while the offline apps simulate the small workload.
