import json
import re
from pathlib import Path

import pytest

from chipforge.cli import main, run_demo
from chipforge.page import render_page
from chipforge.report import ReportSettings, build_report

SMALL = ReportSettings(seed=3, rows=(2, 4), cols=(2, 4), scratch=(128, 256), train_count=5)


def embedded(page: str) -> dict[str, object]:
    match = re.search(r'id="report">(.*?)</script>', page, re.S)
    assert match
    loaded: dict[str, object] = json.loads(match.group(1))
    return loaded


def test_page_embeds_the_report_and_all_assets() -> None:
    report = build_report(SMALL)
    page = render_page(report)
    assert embedded(page) == report
    for marker in ("/*STYLE*/", "/*REPORT*/", "/*SCRIPT*/"):
        assert marker not in page
    assert "simulated" in page
    assert "estimated" in page
    assert "modeled" in page


def test_page_neutralizes_script_breaking_text() -> None:
    report = build_report(SMALL)
    report["injected"] = "</script><script>alert(1)</script>"
    page = render_page(report)
    assert "</script><script>alert" not in page
    assert embedded(page)["injected"] == "</script><script>alert(1)</script>"


def test_demo_writes_page_and_json_without_opening(tmp_path: Path) -> None:
    opened: list[str] = []
    page = run_demo(tmp_path / "out", 1234, False, opened.append)
    assert page.exists()
    assert (tmp_path / "out" / "report.json").exists()
    assert opened == []


def test_demo_opens_the_written_page(tmp_path: Path) -> None:
    opened: list[str] = []
    page = run_demo(tmp_path / "out", 1234, True, opened.append)
    assert opened == [page.resolve().as_uri()]


def test_main_reads_seed_from_environment(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    code = main(["demo", "--no-open", "--out", str(tmp_path / "d")], {"RANDOM_SEED": "99"})
    assert code == 0
    report = json.loads((tmp_path / "d" / "report.json").read_text())
    assert report["seed"] == 99
    assert "wrote" in capsys.readouterr().out


def test_demo_generation_is_byte_deterministic(tmp_path: Path) -> None:
    first_dir = tmp_path / "run1"
    second_dir = tmp_path / "run2"
    run_demo(first_dir, 1234, False)
    run_demo(second_dir, 1234, False)
    assert (first_dir / "report.json").read_bytes() == (second_dir / "report.json").read_bytes()
    assert (first_dir / "index.html").read_bytes() == (second_dir / "index.html").read_bytes()


def test_main_cli_seed_overrides_environment(tmp_path: Path) -> None:
    code = main(
        ["demo", "--no-open", "--seed", "42", "--out", str(tmp_path / "d")],
        {"RANDOM_SEED": "99"},
    )
    assert code == 0
    report = json.loads((tmp_path / "d" / "report.json").read_text(encoding="utf-8"))
    assert report["seed"] == 42


def test_main_handles_invalid_random_seed_env(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    out_dir = tmp_path / "bad"
    code = main(["demo", "--no-open", "--out", str(out_dir)], {"RANDOM_SEED": "not-an-int"})
    assert code == 2
    assert "invalid RANDOM_SEED" in capsys.readouterr().err
    assert not out_dir.exists()


def test_main_empty_random_seed_falls_back_to_default(tmp_path: Path) -> None:
    code = main(["demo", "--no-open", "--out", str(tmp_path / "d")], {"RANDOM_SEED": "   "})
    assert code == 0
    report = json.loads((tmp_path / "d" / "report.json").read_text(encoding="utf-8"))
    assert report["seed"] == 1234


def test_main_rejects_unknown_subcommand() -> None:
    with pytest.raises(SystemExit) as exc_info:
        main(["unknown"], {})
    assert exc_info.value.code == 2
