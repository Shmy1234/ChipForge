# PROGRESS (rewrite each session; newest state only; under 60 lines)

## Current goal
Finish and polish on the existing `agent/v01-base` branch.
Partial handoff on 2026-12-10; further implementation awaits spec/acceptance approval.

## What works (verified locally)
- Python reference, seeded fixtures, tiled cycle-stepped simulator, cost model and Pareto utilities.
- Fixed the existing scratch probe's formatting, wildcard import and unused import.
- `verify --fast`: PASS; formatting, lint, strict types, docs, hygiene and 51 tests pass.
- Existing seeded probe runs with `.venv/Scripts/python.exe scratch_probe.py`.
- README now gives runnable setup/probe commands, current architecture and evidence labels.
- Architecture docs distinguish implemented Python modules from proposed C/RTL integration.

## Reproduced probe results
- Seed 1234; synthetic 16 -> 24 -> 10 MLP; batch 8; 27 simulated configurations.
- Full-fit maximum/mean relative cycle error: 29.2761% / 6.7838%.
- Held-out maximum/mean relative cycle error: 14.2821% / 8.1883%.
- Errors compare modeled predictions with simulated cycles, not hardware measurements.
- The subset fit uses 9 training and 6 held-out points after all 27 simulations.
- Maximum held-out error exceeds the draft 10% target; no calibration gate exists yet.

## Verification and known failures
- Baseline failed only scratch_probe.py formatting/lint; repaired as explicitly requested.
- Final fast PASS evidence: artifacts/verify/20261210T234821Z/.
- Full verification: code checks and 51 tests PASS; guard FAIL.
- Full evidence: artifacts/verify/20261210T234728Z/.
- Guard flags pyproject.toml and requirements-dev.txt additions already committed on this
  branch relative to main. Neither file was changed in this run; owner review is needed.
- No known failing Python tests; no tests were weakened, disabled or removed.
- Direct ./verify in PowerShell is denied; use Git Bash. Bare python is absent from PATH;
  the existing .venv interpreter works. No environment installation was attempted.

## Unverified / incomplete
- docs/spec.md is draft; owner-approved acceptance tests do not exist.
- AGENTS.md forbids new implementation until spec and acceptance tests are approved.
- No GitHub issue was supplied for this finish run; no issue-scoped implementation started.
- C runtime, RTL checks, calibration refusal, search CLI and report export remain incomplete.
- Dashboard, UI states, responsive/accessibility checks and browser-opening demo remain absent.
- Pre-existing costmodel.py predicted-energy changes are preserved, without dedicated tests.
- Linux/compiler, Verilator, synthesis and independent verification were not run.

## Handoff and next steps
- COMMIT_PLAN.txt lists initial uncommitted groups first, followed by this run's changes.
- Git metadata and the shared .factory directory were left untouched; no commit, branch
  switch, push script, push or PR was attempted, per the finish-run overrides.
- Approve the draft spec and acceptance tests, then assign the implementation issue.
- Implement the calibration gate/workflow before building a dashboard from generated reports.
- Review the existing protected scaffold additions before treating full verification as green.

## How to verify
Windows: & 'C:\Program Files\Git\bin\bash.exe' ./verify --fast
Probe: & .\.venv\Scripts\python.exe scratch_probe.py
