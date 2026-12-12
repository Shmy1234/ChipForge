import argparse
import tkinter as tk
from pathlib import Path

import pytest

from chipforge.desktop import Workbench, build_actions, describe, report_action


def tools(cc: str = "no-such-cc") -> argparse.Namespace:
    return argparse.Namespace(cc=cc, iverilog="no-such-iverilog", vvp="no-such-vvp")


def test_report_action_writes_json(tmp_path: Path) -> None:
    code, lines = report_action(tmp_path, 1234)
    assert code == 0
    assert (tmp_path / "report.json").exists()
    assert lines[0] == "simulated configs: 48"


def test_check_actions_report_missing_tools(tmp_path: Path) -> None:
    actions = build_actions(tmp_path, 1, tools())
    assert len(actions) == 3
    for name, action in actions.items():
        if "report" in name:
            continue
        code, lines = action()
        assert code == 3
        assert "not found" in lines[0]


def test_describe_marks_failures() -> None:
    assert describe("x", 4, ["bad"]).startswith("== x: exit 4")


def test_workbench_runs_action_and_logs() -> None:
    try:
        root = tk.Tk()
    except tk.TclError:
        pytest.skip("no display")
    root.withdraw()
    try:
        bench = Workbench(root, {"Fake": lambda: (0, ["done"])}, 7)
        assert bench.run("Fake", lambda: (0, ["done"])) == "== Fake: ok\ndone\n"
        assert "done" in bench.log.get("1.0", "end")
        assert bench.status.cget("text") == "Fake: ok"
        assert root.title() == "ChipForge workbench (seed 7)"
    finally:
        root.destroy()
