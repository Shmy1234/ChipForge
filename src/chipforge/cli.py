import argparse
import json
import os
import sys
import webbrowser
from collections.abc import Callable, Mapping, Sequence
from pathlib import Path

from chipforge.errors import ChipForgeError, ConfigError
from chipforge.page import render_page
from chipforge.report import ReportSettings, build_report

DEFAULT_SEED = 1234
DEFAULT_OUT = "dashboard"
EXIT_CONFIG_ERROR = 2


def parse_args(argv: Sequence[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(prog="chipforge")
    commands = parser.add_subparsers(dest="command", required=True)
    demo = commands.add_parser("demo", help="simulate the design space and write the dashboard")
    demo.add_argument("--out", default=DEFAULT_OUT, help="output directory")
    demo.add_argument("--no-open", action="store_true", help="do not open the browser")
    demo.add_argument("--seed", type=int, default=None, help="override RANDOM_SEED")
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


def write_dashboard(report: dict[str, object], out: Path) -> Path:
    out.mkdir(parents=True, exist_ok=True)
    (out / "report.json").write_text(
        json.dumps(report, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    page = out / "index.html"
    page.write_text(render_page(report), encoding="utf-8")
    return page


def run_demo(
    out: Path, seed: int, open_page: bool, opener: Callable[[str], object] = webbrowser.open
) -> Path:
    report = build_report(ReportSettings(seed=seed))
    page = write_dashboard(report, out)
    if open_page:
        opener(page.resolve().as_uri())
    return page


def main(argv: Sequence[str] | None = None, environ: Mapping[str, str] = os.environ) -> int:
    args = parse_args(argv if argv is not None else sys.argv[1:])
    try:
        seed = resolve_seed(args.seed, environ)
        page = run_demo(Path(args.out), seed, not args.no_open)
    except ChipForgeError as exc:
        print(f"chipforge: {exc}", file=sys.stderr)
        return EXIT_CONFIG_ERROR
    print(f"wrote {page}")
    return 0
