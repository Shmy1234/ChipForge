import random
import shlex
import shutil
from dataclasses import dataclass
from pathlib import Path

from chipforge.arraysim import pad, run_tile, skew_schedule
from chipforge.errors import ChipForgeError
from chipforge.model import Matrix
from chipforge.quant import INT8_MAX, INT8_MIN, INT32_MAX, INT32_MIN, MAX_SHIFT, requantize

RANDOM_VECTORS = 160
Schedule = tuple[tuple[tuple[int, ...], tuple[int, ...]], ...]
MAC_LANES = 8
MAC_RANDOM_VECTORS = 96
MAC_SPAN = MAC_LANES * 128 * 128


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
    return write_lines([format_vector(v) for v in vectors], path)


@dataclass(frozen=True, slots=True)
class MacVector:
    a: tuple[int, ...]
    b: tuple[int, ...]
    bias: int
    multiplier: int
    shift: int
    relu: bool
    expected: int


MacCase = tuple[tuple[int, ...], tuple[int, ...], int, int, int]


def make_mac_vector(case: MacCase, relu: bool) -> MacVector:
    a, b, bias, multiplier, shift = case
    acc = sum(x * y for x, y in zip(a, b, strict=True)) + bias
    return MacVector(a, b, bias, multiplier, shift, relu, requantize(acc, multiplier, shift, relu))


def mac_edge_cases() -> list[MacCase]:
    low = (INT8_MIN,) * MAC_LANES
    high = (INT8_MAX,) * MAC_LANES
    alternating = tuple(INT8_MIN if i % 2 else INT8_MAX for i in range(MAC_LANES))
    return [
        (low, low, 0, 1, 1),
        (low, low, INT32_MAX - MAC_SPAN, 1, 1),
        (low, high, INT32_MIN + MAC_SPAN, INT32_MAX, MAX_SHIFT),
        (high, high, INT32_MIN, 1, 31),
        (alternating, high, 0, 1 << 20, 24),
        (high, alternating, 1, 1, 1),
        (low, (1,) * MAC_LANES, 1023, 1, 8),
        (low, (1,) * MAC_LANES, 1024 + 128, 1, 8),
    ]


def mac_vectors(seed: int) -> list[MacVector]:
    rng = random.Random(seed)
    cases = mac_edge_cases()
    for _ in range(MAC_RANDOM_VECTORS):
        a = tuple(rng.randint(INT8_MIN, INT8_MAX) for _ in range(MAC_LANES))
        b = tuple(rng.randint(INT8_MIN, INT8_MAX) for _ in range(MAC_LANES))
        cases.append(
            (a, b, rng.randint(-(1 << 16), 1 << 16), rng.randint(1, 1 << 16), rng.randint(8, 24))
        )
    return [make_mac_vector(c, relu) for c in cases for relu in (False, True)]


def format_mac_vector(v: MacVector) -> str:
    lanes = " ".join(f"{x & 0xFF:02x}" for x in v.a + v.b)
    tail = f"{v.bias & 0xFFFFFFFF:08x} {v.multiplier:08x} {v.shift:02x} {int(v.relu)}"
    return f"{lanes} {tail} {v.expected & 0xFF:02x}"


def write_lines(lines: list[str], path: Path) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("".join(line + "\n" for line in lines), encoding="ascii")
    return path


def resolve_tool(command: str, role: str) -> list[str]:
    parts = shlex.split(command)
    if not parts or shutil.which(parts[0]) is None:
        raise RtlToolMissingError(f"{role} not found: {command}")
    return parts


ARRAY_DIM = 4
ARRAY_RANDOM_TILES = 24
ARRAY_MAX_K = 8


@dataclass(frozen=True, slots=True)
class ArrayTile:
    a: Matrix
    b: Matrix
    schedule: Schedule
    acc: Matrix
    cycles: int


def make_array_tile(a: Matrix, b: Matrix) -> ArrayTile:
    k = len(b)
    schedule = tuple(
        skew_schedule(pad(a, ARRAY_DIM, k), pad(b, k, ARRAY_DIM), ARRAY_DIM, ARRAY_DIM)
    )
    acc, cycles = run_tile(a, b, ARRAY_DIM, ARRAY_DIM)
    return ArrayTile(a, b, schedule, acc, cycles)


def filled(rows: int, cols: int, value: int) -> Matrix:
    return tuple((value,) * cols for _ in range(rows))


def array_tiles(seed: int) -> list[ArrayTile]:
    rng = random.Random(seed)
    k = ARRAY_MAX_K
    tiles = [
        make_array_tile(filled(ARRAY_DIM, k, INT8_MIN), filled(k, ARRAY_DIM, INT8_MIN)),
        make_array_tile(filled(ARRAY_DIM, k, INT8_MAX), filled(k, ARRAY_DIM, INT8_MIN)),
        make_array_tile(filled(1, 1, INT8_MIN), filled(1, 1, INT8_MAX)),
    ]
    for _ in range(ARRAY_RANDOM_TILES):
        rows, depth, cols = rng.randint(1, ARRAY_DIM), rng.randint(1, k), rng.randint(1, ARRAY_DIM)
        a = tuple(tuple(rng.randint(INT8_MIN, INT8_MAX) for _ in range(depth)) for _ in range(rows))
        b = tuple(tuple(rng.randint(INT8_MIN, INT8_MAX) for _ in range(cols)) for _ in range(depth))
        tiles.append(make_array_tile(a, b))
    return tiles


def format_array_tile(tile: ArrayTile) -> str:
    steps = [" ".join(f"{v & 0xFF:02x}" for v in a_in + b_in) for a_in, b_in in tile.schedule]
    acc = " ".join(f"{v & 0xFFFFFFFF:08x}" for row in tile.acc for v in row)
    return "\n".join([f"{len(tile.schedule):x}", *steps, f"{acc} {tile.cycles:x}"])
