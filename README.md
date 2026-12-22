# ChipForge

The original test missed a stale register. In each of two scratch copies of ChipForge's [INT8 systolic array](src/chipforge/rtl/pe_array.sv), one register kept an old operand when clear and enable arrived together. The test fed zeros next. Multiplying the stale value by zero hid the fault in both copies.

The [corrected test](scripts/array_trace.py) asserts clear and enable on edge 4, then drives 3 from the left and 5 from the top on edge 5. Only the top-left cell has received both operands. Its sum should be 15 and every other sum should be zero. With seed 15, Icarus saw **-640 one cell to the right** for stale A and **381 one cell below** for stale B. Both faults surfaced on all three array shapes. The original RTL passed unchanged. [Fault injection and bench debugging](docs/array-validation.md)

## What the hardware checks establish

ChipForge lets you explore array sizes and local memory budgets in Python. The SystemVerilog array isolates the multiply-accumulate logic. Each cell keeps its own sum while operands move right and down. The array has no scratchpad or DRAM controller.

- **RTL simulation.** An independent [pin-history oracle](scripts/array_trace.py) reconstructs each signed product from accepted inputs. At row i, column j, A arrived j enabled steps ago and B arrived i steps ago. Stalls freeze history and clear erases it. [Icarus and Verilator](results/array/summary.json) each matched all 6,656 sums across 605 edges on 4x4, 2x4 and 4x2 arrays. The traces did not exercise 32-bit overflow.
- **Scheduling.** [SCALE-Sim](https://github.com/scalesim-project/SCALE-Sim) models accelerator workloads. ChipForge uses its output-stationary compute model as a second source for input addresses and idle slots. All matched across [three single-fold cases](results/array/scale.json). SCALE-Sim took 14, 19 and 7 demand steps. ChipForge counted 15, 20 and 8 cycles because it includes one synchronous clear. This checks neither arithmetic nor output order nor end-to-end memory timing.
- **FPGA mapping.** [Yosys targeting xc7](results/array/summary.json) mapped the 4x4 array to 16 DSP48E1 blocks. Exposing all 16 sums at once makes inspection easy but requires 512 output buffers. Pin fit is unresolved. There is no placement, routing, physical timing or power measurement.

[Gemmini](https://github.com/ucb-bar/gemmini) provided a design reference for separating processing-element control and multiply-accumulate logic. ChipForge uses standalone SystemVerilog with an externally driven schedule and a Python sweep, without the Chisel and Chipyard toolchain. See the [upstream audit](docs/upstream-audit.md) and [hardware reproduction steps](docs/array-validation.md).

## Run the Python sweep

From the repository root in PowerShell with Python 3.11 and the Windows Python launcher, use a fresh environment. The build may fetch build tools. The installed CLI has no runtime dependencies outside Python.

```powershell
py -3.11 -m venv artifacts/quick22
& .\artifacts\quick22\Scripts\python.exe -m pip install .
& .\artifacts\quick22\Scripts\python.exe -m chipforge report --seed 1234 --out artifacts/quick22/report
```

Open `artifacts/quick22/report/report.json`. Of 48 designs, 17 are on the Pareto front when balancing simulated cycles, estimated area and modeled energy. The synthetic dense workload takes 2,076 cycles at 2x2 with 128 B and 259 at 8x16 with 512 B.

The coarse model misses by up to 31.9% on held-out designs, so the 10% gate blocks ranking. The improved model shares compute and load terms with the Python simulator. Its 0% error on this bus-aligned workload says nothing about hardware accuracy. With unaligned inputs the maximum rises to 1.03%. [Reproduce both workloads and run the CPU checks](docs/reproduction.md)

## Recover a Windows run offline

Use the [Windows build instructions](docs/offline-windows.md) and open `chipforge-desktop.exe` in a disposable copy of the extracted Tauri folder. Leave account controls untouched.

1. Enter seed **1234**, click **Run locally** and select **8 rows, 16 columns, 512 B**. Check for 259 simulated cycles.
2. Enter **-1**. The old metrics and Library action disappear and the form blocks submission. Enter **7** and run again. Check all three selectors. The earlier package reset Rows to 2.
3. With the run finished, rename the copy's `engine.exe` to `engine.exe.held`. Run again and check for an engine error with no stale results. Restore the filename and retry in the same window. The selection should return with 259 cycles.

The [packaged UI check](site/native/verify.mjs) also compares both complete sweeps with the installed CLI. They share a model. This tests packaging and recovery. The [Windows record](docs/offline-windows.md) also covers a stale Tk build that raised an uncaught file error and the successful retry after preserving the blocking file.

[Walkthrough](docs/media/walkthrough.mp4) | [Captions](docs/media/walkthrough.srt) | [Credits](docs/media/walkthrough-credits.md) | [Site setup](site/README.md) | [Architecture](docs/architecture.md) | [Progress](PROGRESS.md)
