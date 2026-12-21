from collections.abc import Iterable, Iterator
from random import Random

Pins = tuple[int, int, int, int]


def signed(value: int, bits: int) -> int:
    sign = 1 << (bits - 1)
    return ((value + sign) % (2 * sign)) - sign


def trace(rows: int, cols: int, pins: Iterable[Pins]) -> Iterator[tuple[int, ...]]:
    history: list[tuple[int, int]] = []
    sums = [0] * (rows * cols)
    for clear, enable, a, b in pins:
        if clear:
            history.clear()
            sums = [0] * (rows * cols)
        elif enable:
            history.append((a, b))
            for p, total in enumerate(sums):
                i, j = divmod(p, cols)
                if len(history) > max(i, j):
                    left = signed(history[-1 - j][0] >> (8 * i), 8)
                    top = signed(history[-1 - i][1] >> (8 * j), 8)
                    sums[p] = signed(total + left * top, 32)
        yield tuple(sums)


def pack(lanes: Iterable[int], bits: int) -> int:
    return sum((lane % (1 << bits)) << (bits * i) for i, lane in enumerate(lanes))


def tile(a: list[list[int]], b: list[list[int]], rows: int, cols: int) -> Iterator[Pins]:
    yield 1, 0, 0, 0
    for t in range(len(b) + rows + cols - 2):
        left = (row[t - i] if 0 <= t - i < len(b) else 0 for i, row in enumerate(a))
        top = (b[t - j][j] if 0 <= t - j < len(b) else 0 for j in range(len(b[0])))
        yield 0, 1, pack(left, 8), pack(top, 8)


def stimulus(rows: int, cols: int, seed: int) -> Iterator[Pins]:
    rng = Random(seed)
    yield 1, 0, 0, 0
    yield 0, 1, pack([128] * rows, 8), pack([127] * cols, 8)
    yield 0, 0, 255, 255
    yield 1, 1, 128, 128
    yield 0, 1, pack([3] * rows, 8), pack([5] * cols, 8)
    for _ in range(rows + cols - 1):
        yield 0, 1, 0, 0
    for m, k, n in [(rows, 8, cols), (1, 1, 1), (rows - 1, 13, cols - 1)]:
        a = [[rng.randint(-128, 127) for _ in range(k)] for _ in range(m)]
        b = [[rng.randint(-128, 127) for _ in range(n)] for _ in range(k)]
        a[0][0], b[0][0] = -128, -128
        for tick, pins in enumerate(tile(a, b, rows, cols)):
            if tick == 2 or rng.randrange(5) == 0:
                for _ in range(2):
                    yield 0, 0, rng.getrandbits(rows * 8), rng.getrandbits(cols * 8)
            yield pins
