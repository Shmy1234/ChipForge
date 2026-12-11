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
