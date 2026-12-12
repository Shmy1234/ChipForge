# PROGRESS (rewrite each session; newest state only; under 60 lines)

## Current goal
Desktop + CLI release on `work/release-readiness`: compare signed quantized inference with RTL vectors at rounding and saturation boundaries.

## Done
- Round 1: upstream audit (`docs/upstream-audit.md`), requant RTL, boundary vectors, CLI `report`/`vectors`/`rtl-check`, standalone website retired.
- Round 2: C99 reference (`src/chipforge/c/`), clocked 8-lane MAC RTL (`mac_requant.sv`) plus MAC vectors, `chipforge c-check`, Tk desktop workbench (`chipforge desktop`), shared `workflow.py`. The wheel ships the C and RTL sources.
- Round 3: 4x4 output-stationary `pe_array.sv` with skewed-schedule tile vectors from `arraysim`. `rtl-check` now also runs `array`.

## Verification (exact local runs, 2026-12-12)
- ruff format/check: pass. mypy strict: pass (29 files). pytest: 109 passed (includes the Tk workbench test).
- `chipforge c-check --cc "zig cc"` (zig 0.13.0 under ignored artifacts/tools): C requant 484/484, C mac 208/208, exit 0.
- `chipforge rtl-check` in WSL with Icarus 11.0 (simulated): RTL requant 484/484, RTL mac 208/208, RTL array 27/27 tiles (outputs and cycles), exit 0.
- Mutants caught: C without rounding fails 112/484 requant and 17/208 MAC. RTL MAC with an unsigned product fails 122/208. PE array with broken A forwarding fails 22/27.
- Wheel in a fresh venv, run outside the checkout: report ok; c-check 484/484 and 208/208. The workbench ran all 3 actions in Tk and reported a missing tool as exit 3.
- Missing tools: c-check and rtl-check exit 3 with a clear message. Desktop without Tk exits 3 and the CLI still works.

## Gaps / blockers
- Icarus runs only in WSL here (Debian package extracted). No native Windows iverilog.
- `./verify` under Git Bash picks a WSL python without ruff. The checks above were run individually with .venv.
- Not built yet: array sizes other than 4x4 in RTL, load/DRAM timing in RTL, Verilator/cocotb, Yosys synthesis, CI workflow (protected path), desktop packaging (installer).
- AGENTS.md still says "planning" (protected, not edited).

## Next gate
Parameterize the RTL check over array sizes from the report sweep (2..16), then add a CI workflow (protected, needs approval) and a desktop installer.

## How to verify
`.venv\Scripts\python -m pytest -q` ; `chipforge c-check --cc "zig cc"` ; `chipforge rtl-check` ; `chipforge desktop`
