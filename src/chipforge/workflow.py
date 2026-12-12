import argparse
import json
import subprocess
from pathlib import Path

from chipforge.checks import CheckResult, run_c_check, run_rtl_check
from chipforge.errors import ConfigError
from chipforge.report import ReportSettings, build_report
from chipforge.vectors import RtlToolMissingError

EXIT_TOOL_MISSING = 3
EXIT_MISMATCH = 4


def summarize(report: dict[str, object]) -> list[str]:
    points = report["points"]
    calibration = report["calibration"]
    if not isinstance(points, list) or not isinstance(calibration, dict):
        raise ConfigError("malformed report")
    front = sum(1 for p in points if p["on_front"])
    return [
        f"simulated configs: {len(points)}",
        f"simulated Pareto front: {front}/{len(points)}",
        f"calibration gate: {calibration['gate']} "
        f"(modeled held-out max error {calibration['held_out_max_error']:.1%})",
    ]


def write_report(out: Path, seed: int) -> list[str]:
    report = build_report(ReportSettings(seed=seed))
    out.mkdir(parents=True, exist_ok=True)
    target = out / "report.json"
    target.write_text(json.dumps(report, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    return [*summarize(report), f"wrote {target}"]


def format_results(results: list[CheckResult]) -> list[str]:
    return [
        f"{r.engine} {r.kind}: {r.total - r.mismatches}/{r.total} vectors bit-exact"
        f" ({'pass' if r.passed else 'FAIL'})"
        for r in results
    ]


def run_check(
    engine: str, out: Path, seed: int, tools: argparse.Namespace
) -> tuple[int, list[str]]:
    try:
        if engine == "c":
            results = run_c_check(out, seed, tools.cc)
        else:
            results = run_rtl_check(out, seed, tools.iverilog, tools.vvp)
    except RtlToolMissingError as exc:
        return EXIT_TOOL_MISSING, [f"chipforge: {exc}"]
    except subprocess.CalledProcessError as exc:
        return EXIT_MISMATCH, [f"chipforge: tool failed: {exc}"]
    code = 0 if all(r.passed for r in results) else EXIT_MISMATCH
    return code, format_results(results)
