import argparse
import importlib
import os
import sys
from collections.abc import Mapping, Sequence
from pathlib import Path

from chipforge.errors import ChipForgeError, ConfigError
from chipforge.vectors import boundary_vectors, write_vectors
from chipforge.workflow import EXIT_TOOL_MISSING, run_check, write_report

DEFAULT_SEED = 1234
EXIT_CONFIG_ERROR = 2


def parse_args(argv: Sequence[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(prog="chipforge")
    commands = parser.add_subparsers(dest="command", required=True)
    report = commands.add_parser("report", help="simulate the design space and write report.json")
    report.add_argument("--out", default="artifacts/report", help="output directory")
    vectors = commands.add_parser("vectors", help="write signed requantization boundary vectors")
    vectors.add_argument("--out", default="artifacts/rtl/requant_vectors.hex", help="output file")
    rtl = commands.add_parser(
        "rtl-check", help="simulate RTL requant and MAC against the reference"
    )
    rtl.add_argument("--out", default="artifacts/rtl", help="work directory")
    add_tool_args(rtl)
    c_check = commands.add_parser("c-check", help="compile and run the C reference on the vectors")
    c_check.add_argument("--out", default="artifacts/c", help="work directory")
    add_tool_args(c_check)
    desktop = commands.add_parser("desktop", help="open the desktop workbench")
    desktop.add_argument("--out", default="artifacts", help="work directory")
    add_tool_args(desktop)
    for sub in (report, vectors, rtl, c_check, desktop):
        sub.add_argument("--seed", type=int, default=None, help="override RANDOM_SEED")
    return parser.parse_args(argv)


def add_tool_args(parser: argparse.ArgumentParser) -> None:
    parser.add_argument("--iverilog", default="iverilog", help="iverilog command")
    parser.add_argument("--vvp", default="vvp", help="vvp command")
    parser.add_argument("--cc", default="cc", help="C compiler command")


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


def command_report(out: Path, seed: int) -> int:
    print("\n".join(write_report(out, seed)))
    return 0


def open_desktop(out: Path, seed: int, args: argparse.Namespace) -> int:
    try:
        desktop = importlib.import_module("chipforge.desktop")
    except ModuleNotFoundError as exc:
        print(f"chipforge: desktop needs Tk ({exc}); CLI commands still work", file=sys.stderr)
        return EXIT_TOOL_MISSING
    code: int = desktop.launch(out, seed, args)
    return code


def command_check(engine: str, args: argparse.Namespace, seed: int) -> int:
    code, lines = run_check(engine, Path(args.out), seed, args)
    print("\n".join(lines), file=sys.stderr if code == EXIT_TOOL_MISSING else sys.stdout)
    return code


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
        if args.command == "desktop":
            return open_desktop(Path(args.out), seed, args)
        return command_check("c" if args.command == "c-check" else "rtl", args, seed)
    except ChipForgeError as exc:
        print(f"chipforge: {exc}", file=sys.stderr)
        return EXIT_CONFIG_ERROR
