import argparse
import json
import os
import subprocess
import sys
from collections.abc import Mapping, Sequence
from pathlib import Path

from chipforge.errors import ChipForgeError, ConfigError
from chipforge.report import ReportSettings, build_report
from chipforge.vectors import RtlToolMissingError, boundary_vectors, run_rtl_check, write_vectors

DEFAULT_SEED = 1234
EXIT_CONFIG_ERROR = 2
EXIT_TOOL_MISSING = 3
EXIT_MISMATCH = 4


def parse_args(argv: Sequence[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(prog="chipforge")
    commands = parser.add_subparsers(dest="command", required=True)
    report = commands.add_parser("report", help="simulate the design space and write report.json")
    report.add_argument("--out", default="artifacts/report", help="output directory")
    vectors = commands.add_parser("vectors", help="write signed requantization boundary vectors")
    vectors.add_argument("--out", default="artifacts/rtl/requant_vectors.hex", help="output file")
    rtl = commands.add_parser("rtl-check", help="compare the RTL requantizer with the reference")
    rtl.add_argument("--out", default="artifacts/rtl", help="work directory")
    rtl.add_argument("--iverilog", default="iverilog", help="iverilog command")
    rtl.add_argument("--vvp", default="vvp", help="vvp command")
    for sub in (report, vectors, rtl):
        sub.add_argument("--seed", type=int, default=None, help="override RANDOM_SEED")
    return parser.parse_args(argv)


def resolve_seed(cli_seed: int | None, environ: Mapping[str, str]) -> int:
    if cli_seed is not None:
        return cli_seed
    raw = environ.get("RANDOM_SEED")
    if raw is None or raw.strip() == "":
        return DEFAULT_SEED
    try:
        return int(raw)
    except ValueError:
        raise ConfigError(f"invalid RANDOM_SEED: {raw!r}") from None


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


def command_report(out: Path, seed: int) -> int:
    report = build_report(ReportSettings(seed=seed))
    out.mkdir(parents=True, exist_ok=True)
    target = out / "report.json"
    target.write_text(json.dumps(report, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print("\n".join(summarize(report)))
    print(f"wrote {target}")
    return 0


def command_rtl(args: argparse.Namespace, seed: int) -> int:
    try:
        total, bad, output = run_rtl_check(Path(args.out), seed, args.iverilog, args.vvp)
    except RtlToolMissingError as exc:
        print(f"chipforge: {exc}", file=sys.stderr)
        return EXIT_TOOL_MISSING
    except subprocess.CalledProcessError as exc:
        print(f"chipforge: simulator failed: {exc}", file=sys.stderr)
        return EXIT_MISMATCH
    if bad:
        print(output, file=sys.stderr)
    print(f"RTL simulation vs reference: {total - bad}/{total} vectors bit-exact")
    return EXIT_MISMATCH if bad else 0


def main(argv: Sequence[str] | None = None, environ: Mapping[str, str] = os.environ) -> int:
    args = parse_args(argv if argv is not None else sys.argv[1:])
    try:
        seed = resolve_seed(args.seed, environ)
        if args.command == "report":
            return command_report(Path(args.out), seed)
        if args.command == "vectors":
            path = write_vectors(boundary_vectors(seed), Path(args.out))
            print(f"wrote {path}")
            return 0
        return command_rtl(args, seed)
    except ChipForgeError as exc:
        print(f"chipforge: {exc}", file=sys.stderr)
        return EXIT_CONFIG_ERROR
