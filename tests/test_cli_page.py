import json
import shutil
import sys
from pathlib import Path

import pytest

from chipforge.cli import main
from chipforge.vectors import resolve_tool


def test_report_writes_json_and_labeled_summary(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    assert main(["report", "--out", str(tmp_path / "r")], {"RANDOM_SEED": "99"}) == 0
    report = json.loads((tmp_path / "r" / "report.json").read_text(encoding="utf-8"))
    assert report["seed"] == 99
    out = capsys.readouterr().out
    assert "simulated configs: 48" in out
    assert "calibration gate:" in out


def test_report_is_byte_deterministic(tmp_path: Path) -> None:
    main(["report", "--seed", "5", "--out", str(tmp_path / "a")], {})
    main(["report", "--seed", "5", "--out", str(tmp_path / "b")], {})
    first = (tmp_path / "a" / "report.json").read_bytes()
    assert first == (tmp_path / "b" / "report.json").read_bytes()


def test_cli_seed_overrides_environment(tmp_path: Path) -> None:
    main(["report", "--seed", "42", "--out", str(tmp_path / "d")], {"RANDOM_SEED": "99"})
    report = json.loads((tmp_path / "d" / "report.json").read_text(encoding="utf-8"))
    assert report["seed"] == 42


def test_invalid_seed_env_fails_without_output(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    out_dir = tmp_path / "bad"
    assert main(["report", "--out", str(out_dir)], {"RANDOM_SEED": "x"}) == 2
    assert "invalid RANDOM_SEED" in capsys.readouterr().err
    assert not out_dir.exists()


def test_vectors_command_writes_hex(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    target = tmp_path / "v.hex"
    assert main(["vectors", "--out", str(target)], {}) == 0
    lines = target.read_text(encoding="ascii").splitlines()
    assert len(lines) >= 200
    assert all(len(line.split()) == 5 for line in lines)
    assert "wrote" in capsys.readouterr().out


def test_rtl_check_reports_missing_simulator(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    code = main(["rtl-check", "--out", str(tmp_path), "--iverilog", "no-such-iverilog"], {})
    assert code == 3
    assert "simulator not found" in capsys.readouterr().err


def test_c_check_reports_missing_compiler(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    assert main(["c-check", "--out", str(tmp_path), "--cc", "no-such-cc"], {}) == 3
    assert "compiler not found" in capsys.readouterr().err


def test_unknown_subcommand_exits_2() -> None:
    with pytest.raises(SystemExit) as exc_info:
        main(["demo"], {})
    assert exc_info.value.code == 2


def test_empty_seed_uses_default(tmp_path: Path) -> None:
    assert main(["report", "--out", str(tmp_path)], {"RANDOM_SEED": " "}) == 0
    assert json.loads((tmp_path / "report.json").read_bytes())["seed"] == 1234


def test_vectors_are_seeded(tmp_path: Path) -> None:
    for seed in ("1", "2"):
        assert main(["vectors", "--seed", seed, "--out", str(tmp_path / seed)], {}) == 0
    assert (tmp_path / "1").read_bytes() != (tmp_path / "2").read_bytes()


def test_tool_path_with_spaces(tmp_path: Path) -> None:
    tool = tmp_path / "tool with spaces.exe"
    shutil.copy(sys.executable, tool)
    assert resolve_tool(str(tool), "compiler") == [str(tool)]
