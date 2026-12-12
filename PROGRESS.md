# PROGRESS (rewrite each session; newest state only; under 60 lines)

## Current goal
Desktop + CLI release on `work/release-readiness`: compare signed quantized inference with RTL vectors at rounding and saturation boundaries.

## Done
- 2026-12-12: targeted desktop design fixes: clam theme from the project palette, left-aligned action row, empty state, window minimum size, screenshot at docs/images/desktop.png.
- Round 1: upstream audit, requant RTL, boundary vectors, CLI `report`/`vectors`/`rtl-check`, standalone website retired.
- Round 2: C99 reference + `c-check`, 8-lane MAC RTL, Tk desktop workbench, shared `workflow.py`.
- Round 3: parameterized `pe_array.sv` checked at all 16 sweep shapes (rows and cols in 2, 4, 8, 16), with 8 tiles per shape from the arraysim schedule.
- Round 4: portable desktop ZIP (`packaging/build_desktop.py`, PyInstaller 6.22.3 in an isolated venv under artifacts/pkgenv) and an additive CI workflow `.github/workflows/chipforge-hardware.yml`.

- Round 5: Icarus checks cold loads for all 128 tiles. After compute, the bench holds en low with nonzero inputs and drains unpadded input and weight bytes at 8 bytes/cycle. It checks accumulator stability and total cycles against arraysim. This models serialized cost only. No physical memory measurements or resident-weight timing validation.
- Negative checks at 2x8, seed 1: changing bandwidth to 4 bytes/cycle failed 7/8 tiles. Ignoring enable failed 8/8.

## Verification (exact local runs, 2026-12-12)
- ruff: pass. mypy strict: pass (31 files). pytest: 116 passed.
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

## Local release checks

- Yosys 0.23 in WSL ran `python3 scripts/synthesize.py` sequentially across 16 shapes. The 2x2 and 16x16 endpoints retained 160 and 12,032 register bits respectively. Generic counts only. Evidence is in `artifacts/synthesis/pe_array.json`.
- The rebuilt ZIP passed `packaging/verify_desktop.ps1` with Zig 0.13, including vector export and both missing-tool exits. SHA-256 is `e3d9ef66bbfab9c811d321a06da6227c70f481aef663af435fa393da7e380d41`.
- The retired HTML embedding, escaping and browser-opening checks no longer apply. The CLI suite covers report output, deterministic generation, seed handling, vectors and failures. Tk tests invoke actual workbench buttons and verify report creation and failure feedback. Linux CI uses Xvfb.
- Use Git Bash explicitly on Windows. See README.md for prerequisites. Full verification against origin/main requires the protected-change label for the workflows and the earlier pyproject.toml change. No guard exceptions were added.
- Hosted CI remains unrun. The ZIP is unsigned. Native Windows Icarus, a synthesizable memory controller and physical implementation remain unvalidated.
