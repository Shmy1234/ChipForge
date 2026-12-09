from dataclasses import dataclass

from chipforge.errors import FixtureError
from chipforge.quant import INT8_MAX, INT8_MIN, INT32_MAX, INT32_MIN

Matrix = tuple[tuple[int, ...], ...]


def check_int8(matrix: Matrix) -> None:
    if any(not INT8_MIN <= v <= INT8_MAX for row in matrix for v in row):
        raise FixtureError("value outside int8 range")


def check_rectangular(matrix: Matrix, width: int) -> None:
    if any(len(row) != width for row in matrix):
        raise FixtureError("matrix rows have unequal length")


@dataclass(frozen=True, slots=True)
class Layer:
    in_dim: int
    out_dim: int
    weights: Matrix
    bias: tuple[int, ...]
    multiplier: int
    shift: int
    relu: bool

    def __post_init__(self) -> None:
        if len(self.weights) != self.in_dim:
            raise FixtureError("weight rows must equal in_dim")
        check_rectangular(self.weights, self.out_dim)
        check_int8(self.weights)
        if len(self.bias) != self.out_dim:
            raise FixtureError("bias length must equal out_dim")
        if any(not INT32_MIN <= b <= INT32_MAX for b in self.bias):
            raise FixtureError("bias outside int32 range")


@dataclass(frozen=True, slots=True)
class Model:
    layers: tuple[Layer, ...]

    def __post_init__(self) -> None:
        for earlier, later in zip(self.layers, self.layers[1:], strict=False):
            if earlier.out_dim != later.in_dim:
                raise FixtureError("layer dimensions do not chain")
