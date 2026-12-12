# PROGRESS (rewrite each session; newest state only; under 60 lines)

## Current goal
Desktop + CLI release on `work/release-readiness`: compare signed quantized inference with RTL vectors at rounding and saturation boundaries.

## Done this session
- Upstream audit: `docs/upstream-audit.md` (gemmini benchmark, OpenROAD defer, cocotb defer).
- Signed requantizer RTL and testbench are packaged in `src/chipforge/rtl/`. `src/chipforge/vectors.py` builds 484 seeded boundary vectors (tie rounding for both signs, int8 and int32 extremes, ReLU).
- CLI: `chipforge report` (report.json + labeled summary), `chipforge vectors`, `chipforge rtl-check` (exit 3 if the simulator is missing, 4 on a mismatch).
- Retired the standalone website (dashboard/, web assets, page.py, node tests, website design and walkthrough docs, screenshots). Its evidence is still available from `chipforge report`.
- The wheel ships the RTL assets (pyproject package-data; the user authorized this protected-path edit).

## Verification (exact local runs)
- ruff format/check: pass. mypy strict: pass (24 files). pytest: 95 passed.
- Icarus Verilog 11.0 (Debian package extracted into ignored artifacts/rtl, run in WSL): 484/484 vectors bit-exact (simulated). A mutant without the rounding term fails 112/484.
- Wheel built, installed into a fresh venv, and run outside the checkout: `chipforge report` works, both RTL sources resolve, and `rtl-check` without iverilog exits 3 with a clear message.

## Gaps / blockers
- `./verify` under Git Bash resolves a WSL python that lacks ruff. The checks above were run individually with .venv.
- No C runtime, MAC-array RTL, Verilator, cocotb or Yosys yet. The desktop shell is not started.
- AGENTS.md still says "planning"; it is protected and was not edited.

## Next gate
Add the C reference runtime with the same requantize contract and check it against the vectors file. Then add the desktop shell around report/rtl-check.

## How to verify
`.venv\Scripts\python -m pytest -q` ; `.venv\Scripts\python -m chipforge rtl-check --iverilog iverilog --vvp vvp`
