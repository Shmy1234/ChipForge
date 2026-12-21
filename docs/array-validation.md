# INT8 array validation

From the checkout root on Ubuntu 24.04 with Python 3.11 or 3.12, run the following in a fresh virtual environment.

```sh
sudo apt-get update
sudo apt-get install -y g++ make verilator iverilog yosys
python -m pip install --no-deps -e . -r scripts/requirements-scale.txt
python -m scripts.validate_array && python -m scripts.compare_scale
```

The commands leave pin traces, Yosys logs and JSON reports under `artifacts/array/`. The [simulation and mapping report](../results/array/summary.json) and [schedule report](../results/array/scale.json) are compact copies. The hardware workflow also retains the existing 16-shape generic sweep and Icarus checks.

## Pin contract and observations

Each rising edge with synchronous clear high zeros both forwarding paths and all sums, even with enable high. With clear low, disabled edges hold state. Enabled edges consume signed bytes from the left and top, forward them one position and accumulate signed 16-bit products into wrapping 32-bit sums. Lane zero occupies the low byte and sums are packed row-major, low word first. Skew, padding, stalls and drain are supplied externally. There is no completion signal, memory controller or requantizer in this module.

The existing bench checks final sums and holds during a modeled load. Its cycle counter advances through a supplied schedule. The new bench records all sums after each edge. An independent Python oracle indexes accepted input history since clear. At row i, column j, A is j enabled steps old and B is i steps old. No ChipForge simulator or scheduler supplies its answers.

Icarus 12.0 and Verilator 5.020 each matched 605 edges (6,656 individual sums), including 167 disabled edges and 45 clears across 4x4, 2x4 and 4x2 arrays. Seeds 15, 2026 and 65537 exercise full K=8, singleton and partial K=13 tiles, signed extrema, consecutive stalls with changing inputs and a clear during propagation. The short traces do not exercise accumulator overflow. An initial bench scanning directly into DUT pins returned zero instead of -16256 on Verilator edge 2. Staging the scanned values before explicitly driving the pins resolved the disagreement without an RTL change.

### Forwarding after clear

Edge 4 asserts clear and enable together. Edge 5 drives 3 on every A lane and 5 on every B lane in place of the first zero drain. Only the top-left sum should be nonzero (15). The remaining zero drain and tile schedules keep their original lengths.

In separate scratch copies of the RTL, we gated the clear assignment for either `a_reg` or `b_reg` with `if (!en)`. With seed 15, Icarus accepted both faults with the old zero drain on all three shapes. With the new inputs, each fault first failed at edge 5 on every shape. Retained A produced -640 at (0, 1) and retained B produced 381 at (1, 0), using zero-based coordinates. The unchanged RTL passed.

## Independent schedule comparison

SCALE-Sim 2.0.2 output-stationary compute demand matrices and ChipForge agree on every input address and idle slot for one 4x4 fold per case. Positive row-major IDs distinguish data from padding. SCALE-Sim idle -1 maps to ChipForge zero. Output request counts are checked, but output ordering and arithmetic are outside this comparison.

| M x K x N | SCALE-Sim demand rows | ChipForge tile cycles including clear |
| --- | ---: | ---: |
| 4 x 8 x 4 | 14 | 15 |
| 3 x 13 x 3 | 19 | 20 |
| 1 x 1 x 1 | 7 | 8 |

The difference is one synchronous clear. Both schedules drain the physical array even on partial tiles. These are simulated compute steps without memory traffic timing, software overhead or inserted stalls.

## Synthesis estimate and provenance

Yosys 0.33 (2584903a060) read `pe_array.sv` at default 4x4 parameters and ran `synth_xilinx -family xc7 -top pe_array; check -assert; stat -json`. Its bundled Xilinx 7-series primitive library and default I/O insertion produced 660 cells including 16 DSP48E1, 64 FDRE, 1 BUFG, 67 IBUF and 512 OBUF. The exposed 512-bit sum bus drives the output count. No specific part, pin fit, clock constraint, placement, routing, timing, power or silicon measurement is implied.

Local tools came from signed Ubuntu Noble main and universe indexes (Verilator 5.020-1, Icarus 12.0-2build2, Yosys and yosys-abc 0.33-5build2). The MIT-licensed [SCALE-Sim wheel](https://pypi.org/project/scalesim/2.0.2/) matched PyPI SHA-256 `513924810c5191b69c74084839bb378df9b83628ee07067a3e390e5f3ff2afc1`. Only its compute module, NumPy and tqdm are needed here. The full memory simulator is outside this experiment.
