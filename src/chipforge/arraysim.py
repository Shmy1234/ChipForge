from dataclasses import dataclass

from chipforge.errors import ConfigError
from chipforge.model import Layer, Matrix, Model
from chipforge.reference import epilogue

DEFAULT_BYTES_PER_CYCLE = 8
Schedule = list[tuple[tuple[int, ...], tuple[int, ...]]]


@dataclass(frozen=True, slots=True)
class ArrayConfig:
    rows: int
    cols: int
    scratch_bytes: int
    bytes_per_cycle: int = DEFAULT_BYTES_PER_CYCLE

    def __post_init__(self) -> None:
        if min(self.rows, self.cols, self.scratch_bytes, self.bytes_per_cycle) < 1:
            raise ConfigError("array dimensions, scratchpad and bandwidth must be positive")


@dataclass(frozen=True, slots=True)
class LayerResult:
    outputs: Matrix
    compute_cycles: int
    load_cycles: int
    macs: int
    dram_bytes: int
    sram_bytes: int


@dataclass(frozen=True, slots=True)
class NetworkResult:
    outputs: Matrix
    compute_cycles: int
    load_cycles: int
    macs: int
    dram_bytes: int
    sram_bytes: int

    @property
    def cycles(self) -> int:
        return self.compute_cycles + self.load_cycles


def tile_cycles(k: int, rows: int, cols: int) -> int:
    return k + rows + cols - 1


def ceil_div(numerator: int, denominator: int) -> int:
    return -(-numerator // denominator)


def pad(matrix: Matrix, rows: int, cols: int) -> Matrix:
    padded = tuple(row + (0,) * (cols - len(row)) for row in matrix)
    return padded + ((0,) * cols,) * (rows - len(padded))


def skew_schedule(a_tile: Matrix, b_tile: Matrix, rows: int, cols: int) -> Schedule:
    k = len(b_tile)
    steps = k + rows + cols - 2
    schedule: Schedule = []
    for t in range(steps):
        a_in = tuple(a_tile[i][t - i] if 0 <= t - i < k else 0 for i in range(rows))
        b_in = tuple(b_tile[t - j][j] if 0 <= t - j < k else 0 for j in range(cols))
        schedule.append((a_in, b_in))
    return schedule


def run_tile(a_tile: Matrix, b_tile: Matrix, rows: int, cols: int) -> tuple[Matrix, int]:
    acc = [[0] * cols for _ in range(rows)]
    a_reg = [[0] * cols for _ in range(rows)]
    b_reg = [[0] * cols for _ in range(rows)]
    cycles = 1
    for a_in, b_in in skew_schedule(
        pad(a_tile, rows, len(b_tile)), pad(b_tile, len(b_tile), cols), rows, cols
    ):
        next_a = [
            [a_in[i] if j == 0 else a_reg[i][j - 1] for j in range(cols)] for i in range(rows)
        ]
        next_b = [
            [b_in[j] if i == 0 else b_reg[i - 1][j] for j in range(cols)] for i in range(rows)
        ]
        for i in range(rows):
            for j in range(cols):
                acc[i][j] += next_a[i][j] * next_b[i][j]
        a_reg, b_reg = next_a, next_b
        cycles += 1
    return tuple(tuple(row) for row in acc), cycles


def tile_load_cycles(config: ArrayConfig, a_bytes: int, b_bytes: int, weights_loaded: bool) -> int:
    moved = a_bytes + (0 if weights_loaded else b_bytes)
    return ceil_div(moved, config.bytes_per_cycle)


def run_layer(config: ArrayConfig, layer: Layer, inputs: Matrix) -> LayerResult:
    k, batch, out = layer.in_dim, len(inputs), layer.out_dim
    resident = k * out <= config.scratch_bytes
    acc = [[0] * out for _ in range(batch)]
    compute = load = dram = sram = 0
    for tj in range(0, out, config.cols):
        b_tile = tuple(row[tj : tj + config.cols] for row in layer.weights)
        b_bytes = k * len(b_tile[0])
        for ti in range(0, batch, config.rows):
            a_tile = inputs[ti : ti + config.rows]
            a_bytes = len(a_tile) * k
            tile_acc, cycles = run_tile(a_tile, b_tile, config.rows, config.cols)
            for i, row in enumerate(tile_acc[: len(a_tile)]):
                acc[ti + i][tj : tj + len(b_tile[0])] = row[: len(b_tile[0])]
            loaded = resident and ti > 0
            compute += cycles
            load += tile_load_cycles(config, a_bytes, b_bytes, loaded)
            dram += a_bytes + (0 if loaded else b_bytes)
            sram += a_bytes + b_bytes
    outputs = epilogue(layer, tuple(tuple(row) for row in acc))
    return LayerResult(outputs, compute, load, batch * k * out, dram + batch * out, sram)


def simulate_network(config: ArrayConfig, model: Model, inputs: Matrix) -> NetworkResult:
    activations = inputs
    totals = [0, 0, 0, 0, 0]
    for layer in model.layers:
        result = run_layer(config, layer, activations)
        activations = result.outputs
        for index, value in enumerate(
            (
                result.compute_cycles,
                result.load_cycles,
                result.macs,
                result.dram_bytes,
                result.sram_bytes,
            )
        ):
            totals[index] += value
    return NetworkResult(activations, *totals)
