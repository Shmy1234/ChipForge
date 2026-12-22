import argparse
import tkinter as tk
from collections.abc import Iterator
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


@pytest.fixture(scope="module")
def root() -> Iterator[tk.Tk]:
    window = tk.Tk()
    window.withdraw()
    try:
        yield window
    finally:
        window.destroy()


def test_workbench_runs_action_and_logs(root: tk.Tk) -> None:
    bench = Workbench(root, {"Fake": lambda: (0, ["done"])}, 7)
    assert bench.run("Fake", lambda: (0, ["done"])) == "== Fake: ok\ndone\n"
    assert "done" in bench.log.get("1.0", "end")
    assert bench.status.cget("text") == "Fake: ok"
    assert root.title() == "ChipForge workbench (seed 7)"


def test_workbench_buttons_write_report_and_surface_failure(tmp_path: Path, root: tk.Tk) -> None:
    bench = Workbench(root, build_actions(tmp_path, 7, tools()), 7)
    bench.buttons[0].invoke()
    assert (tmp_path / "report/report.json").is_file()
    assert "simulated configs: 48" in bench.log.get("1.0", "end")
    bench.buttons[1].invoke()
    assert "compiler not found" in bench.log.get("1.0", "end")
    assert "failed (exit 3)" in bench.status.cget("text")


def test_workbench_shows_empty_state_until_first_run(root: tk.Tk) -> None:
    bench = Workbench(root, {"Fake": lambda: (0, ["done"])}, 7)
    assert "Run design report" in bench.empty.cget("text")
    assert bench.empty.winfo_manager() == "pack"
    bench.run("Fake", lambda: (0, ["done"]))
    assert bench.empty.winfo_manager() == ""
    assert bench.log.winfo_manager() == "pack"
    assert [button.pack_info()["side"] for button in bench.buttons] == ["left"]
    assert root.minsize() == (640, 420)


def test_blocked_output_can_retry_without_restarting(tmp_path: Path, root: tk.Tk) -> None:
    blocked = tmp_path / "report"
    blocked.write_text("existing file", encoding="utf-8")
    bench = Workbench(root, build_actions(tmp_path, 7, tools()), 7)
    bench.buttons[0].invoke()
    assert "failed (exit 2)" in bench.status.cget("text")
    assert str(blocked) in bench.log.get("1.0", "end")
    assert blocked.read_text(encoding="utf-8") == "existing file"
    blocked.rename(tmp_path / "preserved")
    bench.buttons[0].invoke()
    assert bench.status.cget("text").endswith(": ok")
    assert (blocked / "report.json").is_file()
