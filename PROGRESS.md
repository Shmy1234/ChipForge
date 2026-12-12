# PROGRESS (rewrite each session; newest state only; under 60 lines)

## Current goal
Desktop + CLI release on `work/release-readiness`: compare signed quantized inference with RTL vectors at rounding and saturation boundaries.

## Done
- Round 1: upstream audit, requant RTL, boundary vectors, CLI `report`/`vectors`/`rtl-check`, standalone website retired.
- Round 2: C99 reference + `c-check`, 8-lane MAC RTL, Tk desktop workbench, shared `workflow.py`.
- Round 3: parameterized `pe_array.sv` checked at all 16 sweep shapes (rows and cols in 2, 4, 8, 16), with 8 tiles per shape from the arraysim schedule.
- Round 4: portable desktop ZIP (`packaging/build_desktop.py`, PyInstaller 6.22.3 in an isolated venv under artifacts/pkgenv) and an additive CI workflow `.github/workflows/chipforge-hardware.yml`.

## Verification (exact local runs, 2026-12-12)
- ruff: pass. mypy strict: pass (30 files + packaging script). pytest: 111 passed.
- C (zig 0.13 cc): requant 484/484, mac 208/208.
- RTL (Icarus 11.0 in WSL, simulated): requant 484/484, mac 208/208, array 8/8 tiles for each of the 16 shapes (2x2..16x16), outputs and cycles; exit 0.
- Mutants caught: C without rounding fails 112/484 and 17/208. RTL MAC unsigned product fails 122/208. Array with broken A forwarding fails 7/8 at 8x16.
- ZIP `artifacts/release/chipforge-desktop-0.1.0-win64.zip` (about 10 MB, 25 MB unpacked). Clean unpack into a fresh temp folder with a minimal PATH:
  - `report` exit 0; `c-check --cc "zig cc"` 484/484 and 208/208, exit 0; missing iverilog and a missing cc each exit 3.
  - `chipforge.exe desktop` opens the window "ChipForge workbench (seed 1234)".
  - The ZIP contains LICENSE, README.txt, NOTICES.txt, the Python and Tk licenses, and the packaged C/RTL sources.
- The CI workflow has not run (no pushes or hosted runs in this task).

## Simulator paths
- WSL: Icarus 11 from the Debian package, extracted under ignored artifacts/rtl; run `python3 -m chipforge rtl-check --iverilog "<dir>/iverilog -B<ivl dir>" --vvp <dir>/vvp` inside WSL. The Windows exe cannot call WSL binaries.
- Native Windows fallback: install an Icarus Verilog 11+ Windows build and pass `--iverilog/--vvp`. Not tested here (no native build installed).

## Gaps / blockers
- `./verify` under Git Bash picks a WSL python without ruff; the checks above were run individually.
- No Verilator/cocotb, no Yosys, no RTL load/DRAM timing. The ZIP is unsigned and has no installer.
- AGENTS.md still says "planning" (protected, not edited).

## Next gate
Run the CI workflow on a pushed branch (needs owner approval), then add a Yosys area estimate for the PE array at the sweep sizes.

## How to verify
`.venv\Scripts\python -m pytest -q` ; `chipforge c-check --cc "zig cc"` ; `chipforge rtl-check` (WSL) ; `python packaging/build_desktop.py`
