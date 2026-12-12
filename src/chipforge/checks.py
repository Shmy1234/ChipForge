import re
import subprocess
from collections.abc import Callable
from dataclasses import dataclass
from importlib import resources
from pathlib import Path

from chipforge.arraysim import ArrayConfig, tile_load_cycles
from chipforge.vectors import (
    array_kinds,
    array_shape,
    array_tiles,
    boundary_vectors,
    format_array_tile,
    format_mac_vector,
    format_vector,
    mac_vectors,
    resolve_tool,
    write_lines,
)

CHECK_KINDS = ("requant", "mac", *array_kinds())
C_KINDS = ("requant", "mac")
RESULT_PATTERN = re.compile(r"RESULT total=(\d+) mismatches=(\d+)")
ARRAY_BENCH = ("pe_array.sv", "pe_array_tb.sv")
RTL_BENCHES = {
    "requant": ("requant.sv", "requant_tb.sv"),
    "mac": ("requant.sv", "mac_requant.sv", "mac_requant_tb.sv"),
}


@dataclass(frozen=True, slots=True)
class CheckResult:
    engine: str
    kind: str
    total: int
    mismatches: int

    @property
    def passed(self) -> bool:
        return self.total > 0 and self.mismatches == 0


def package_files(folder: str, names: tuple[str, ...]) -> list[Path]:
    root = resources.files("chipforge") / folder
    return [Path(str(root / name)) for name in names]


def c_sources() -> list[Path]:
    return package_files("c", ("cf_ref.c", "cf_check.c"))


def parse_result(output: str) -> tuple[int, int]:
    match = RESULT_PATTERN.search(output)
    if match is None:
        raise ValueError("no RESULT line in checker output")
    return int(match.group(1)), int(match.group(2))


def write_check_vectors(out: Path, seed: int) -> dict[str, Path]:
    return {
        "requant": write_lines(
            [format_vector(v) for v in boundary_vectors(seed)], out / "requant_vectors.hex"
        ),
        "mac": write_lines(
            [format_mac_vector(v) for v in mac_vectors(seed)], out / "mac_vectors.hex"
        ),
        **{kind: write_array_tiles(out, seed, kind) for kind in array_kinds()},
    }


def write_array_tiles(out: Path, seed: int, kind: str) -> Path:
    rows, cols = array_shape(kind)
    config = ArrayConfig(rows, cols, scratch_bytes=1)
    records = []
    for tile in array_tiles(seed, rows, cols):
        a_bytes = len(tile.a) * len(tile.b)
        b_bytes = len(tile.b) * len(tile.b[0])
        load = tile_load_cycles(config, a_bytes, b_bytes, weights_loaded=False)
        timing = f"{a_bytes + b_bytes:x} {tile.cycles + load:x}"
        records.append(f"{format_array_tile(tile)}\n{timing}")
    return write_lines(records, out / f"{kind}.hex")


def rtl_compile_args(kind: str) -> tuple[list[str], tuple[str, ...]]:
    if kind in RTL_BENCHES:
        return [], RTL_BENCHES[kind]
    rows, cols = array_shape(kind)
    return [f"-Ppe_array_tb.ROWS={rows}", f"-Ppe_array_tb.COLS={cols}"], ARRAY_BENCH


def collect(
    engine: str, run: Callable[[str, Path], str], files: dict[str, Path], kinds: tuple[str, ...]
) -> list[CheckResult]:
    results = []
    for kind in kinds:
        total, bad = parse_result(run(kind, files[kind]))
        results.append(CheckResult(engine, kind, total, bad))
    return results


def run_c_check(out: Path, seed: int, cc: str) -> list[CheckResult]:
    compiler = resolve_tool(cc, "C compiler")
    out.mkdir(parents=True, exist_ok=True)
    binary = out / "cf_check.exe"
    sources = [str(p) for p in c_sources()]
    subprocess.run(
        [*compiler, "-std=c99", "-O2", "-Wall", "-Wextra", "-Werror", "-o", str(binary), *sources],
        check=True,
    )
    files = write_check_vectors(out, seed)

    def run(kind: str, path: Path) -> str:
        done = subprocess.run([str(binary), kind, str(path)], capture_output=True, text=True)
        return done.stdout

    return collect("C", run, files, C_KINDS)


def run_rtl_check(out: Path, seed: int, iverilog: str, vvp: str) -> list[CheckResult]:
    compiler = resolve_tool(iverilog, "simulator")
    runner = resolve_tool(vvp, "simulator")
    out.mkdir(parents=True, exist_ok=True)
    files = write_check_vectors(out, seed)

    def run(kind: str, path: Path) -> str:
        image = out / f"{kind}.vvp"
        params, bench = rtl_compile_args(kind)
        sources = [str(p) for p in package_files("rtl", bench)]
        subprocess.run([*compiler, "-g2012", *params, "-o", str(image), *sources], check=True)
        done = subprocess.run(
            [*runner, str(image), f"+vectors={path}"], check=True, capture_output=True, text=True
        )
        return done.stdout

    return collect("RTL", run, files, CHECK_KINDS)
