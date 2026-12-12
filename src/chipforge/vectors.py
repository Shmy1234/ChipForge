import random
import re
import shlex
import shutil
import subprocess
from dataclasses import dataclass
from importlib import resources
from pathlib import Path

from chipforge.errors import ChipForgeError
from chipforge.quant import INT8_MAX, INT8_MIN, INT32_MAX, INT32_MIN, MAX_SHIFT, requantize

RANDOM_VECTORS = 160
RESULT_PATTERN = re.compile(r"RESULT total=(\d+) mismatches=(\d+)")


class RtlToolMissingError(ChipForgeError):
    pass


@dataclass(frozen=True, slots=True)
class Vector:
    acc: int
    multiplier: int
    shift: int
    relu: bool
    expected: int


def make_vector(acc: int, multiplier: int, shift: int, relu: bool) -> Vector:
    return Vector(acc, multiplier, shift, relu, requantize(acc, multiplier, shift, relu))


def rounding_cases() -> list[tuple[int, int, int]]:
    cases = []
    for shift in (1, 2, 8, 16, 31):
        half = 1 << (shift - 1)
        for acc in (half, -half, 3 * half, -3 * half, half - 1, -half + 1, half + 1, -half - 1):
            cases.append((acc, 1, shift))
    return cases


def saturation_cases() -> list[tuple[int, int, int]]:
    cases = []
    for target in (INT8_MAX, INT8_MAX + 1, INT8_MIN, INT8_MIN - 1):
        for shift in (1, 8, 20):
            cases.append((target << shift, 1, shift))
            cases.append(((target << shift) - (1 << (shift - 1)), 1, shift))
    for acc in (INT32_MIN, INT32_MAX, 0, -1, 1):
        for multiplier, shift in ((INT32_MAX, MAX_SHIFT), (INT32_MAX, 31), (1, 1), (0, 5)):
            cases.append((acc, multiplier, shift))
    return cases


def boundary_vectors(seed: int) -> list[Vector]:
    rng = random.Random(seed)
    cases = rounding_cases() + saturation_cases()
    for _ in range(RANDOM_VECTORS):
        cases.append(
            (
                rng.randint(INT32_MIN, INT32_MAX) >> rng.randint(0, 24),
                rng.randint(0, INT32_MAX),
                rng.randint(20, MAX_SHIFT),
            )
        )
    in_range = [c for c in cases if INT32_MIN <= c[0] <= INT32_MAX]
    return [make_vector(a, m, s, relu) for a, m, s in in_range for relu in (False, True)]


def format_vector(v: Vector) -> str:
    acc = v.acc & 0xFFFFFFFF
    return f"{acc:08x} {v.multiplier:08x} {v.shift:02x} {int(v.relu)} {v.expected & 0xFF:02x}"


def write_vectors(vectors: list[Vector], path: Path) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("".join(format_vector(v) + "\n" for v in vectors), encoding="ascii")
    return path


def rtl_sources() -> list[Path]:
    root = resources.files("chipforge") / "rtl"
    return [Path(str(root / name)) for name in ("requant.sv", "requant_tb.sv")]


def parse_rtl_result(output: str) -> tuple[int, int]:
    match = RESULT_PATTERN.search(output)
    if match is None:
        raise ValueError("no RESULT line in simulator output")
    return int(match.group(1)), int(match.group(2))


def resolve_tool(command: str) -> list[str]:
    parts = shlex.split(command)
    if not parts or shutil.which(parts[0]) is None:
        raise RtlToolMissingError(f"simulator not found: {command} (install iverilog >= 11)")
    return parts


def run_rtl_check(out: Path, seed: int, iverilog: str, vvp: str) -> tuple[int, int, str]:
    compiler = resolve_tool(iverilog)
    runner = resolve_tool(vvp)
    out.mkdir(parents=True, exist_ok=True)
    vectors = write_vectors(boundary_vectors(seed), out / "requant_vectors.hex")
    image = out / "requant.vvp"
    sources = [str(p) for p in rtl_sources()]
    subprocess.run([*compiler, "-g2012", "-o", str(image), *sources], check=True)
    run = subprocess.run(
        [*runner, str(image), f"+vectors={vectors}"], check=True, capture_output=True, text=True
    )
    total, bad = parse_rtl_result(run.stdout)
    return total, bad, run.stdout
