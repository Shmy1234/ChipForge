#!/usr/bin/env bash
set -euo pipefail
sudo apt-get update
sudo apt-get install -y --no-install-recommends build-essential clang clang-format clang-tidy cmake cppcheck gdb iverilog ninja-build verilator yosys
python3 -m venv .venv
if [ -f requirements-dev.txt ]; then .venv/bin/python -m pip install -r requirements-dev.txt; fi
if [ -f pyproject.toml ]; then .venv/bin/python -m pip install --no-deps -e .; fi
if [ ! -f .env ]; then cp .env.example .env; fi
