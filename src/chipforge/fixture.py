import random
from collections.abc import Iterator, Sequence
from dataclasses import dataclass

from chipforge.errors import FixtureError
from chipforge.model import Layer, Matrix, Model
from chipforge.reference import mlp_forward

DEFAULT_DIMS = (16, 24, 10)
DEFAULT_BATCH = 8
FORMAT_TAG = "chipforge-fixture"
FORMAT_VERSION = 1
WEIGHT_LOW, WEIGHT_HIGH = -16, 15
BIAS_LOW, BIAS_HIGH = -512, 511
INPUT_LOW, INPUT_HIGH = -64, 63
REQUANT_SHIFT = 20
MIN_DIMS = 2


@dataclass(frozen=True, slots=True)
class Fixture:
    model: Model
    inputs: Matrix
    expected: Matrix


def random_matrix(rng: random.Random, rows: int, cols: int, low: int, high: int) -> Matrix:
    return tuple(tuple(rng.randint(low, high) for _ in range(cols)) for _ in range(rows))


def random_layer(rng: random.Random, in_dim: int, out_dim: int, relu: bool) -> Layer:
    weights = random_matrix(rng, in_dim, out_dim, WEIGHT_LOW, WEIGHT_HIGH)
    bias = tuple(rng.randint(BIAS_LOW, BIAS_HIGH) for _ in range(out_dim))
    return Layer(
        in_dim=in_dim,
        out_dim=out_dim,
        weights=weights,
        bias=bias,
        multiplier=(1 << REQUANT_SHIFT) // (2 * in_dim),
        shift=REQUANT_SHIFT,
        relu=relu,
    )


def build_fixture(rng: random.Random, dims: Sequence[int], batch: int) -> Fixture:
    if len(dims) < MIN_DIMS:
        raise FixtureError("dims needs an input and at least one layer width")
    last = len(dims) - 2
    layers = tuple(random_layer(rng, dims[i], dims[i + 1], i < last) for i in range(last + 1))
    model = Model(layers=layers)
    inputs = random_matrix(rng, batch, dims[0], INPUT_LOW, INPUT_HIGH)
    return Fixture(model=model, inputs=inputs, expected=mlp_forward(model, inputs))


def matrix_lines(matrix: Matrix) -> list[str]:
    return [" ".join(str(v) for v in row) for row in matrix]


def fixture_to_text(fixture: Fixture) -> str:
    lines = [f"{FORMAT_TAG} {FORMAT_VERSION} layers {len(fixture.model.layers)}"]
    for layer in fixture.model.layers:
        head = f"layer {layer.in_dim} {layer.out_dim} {layer.multiplier} {layer.shift}"
        lines += [f"{head} {int(layer.relu)}", "weights", *matrix_lines(layer.weights)]
        lines += ["bias", " ".join(str(b) for b in layer.bias)]
    lines += [f"samples {len(fixture.inputs)}", "inputs", *matrix_lines(fixture.inputs)]
    lines += ["expected", *matrix_lines(fixture.expected)]
    return "\n".join(lines) + "\n"


class TokenStream:
    def __init__(self, text: str) -> None:
        self._tokens: Iterator[str] = iter(text.split())

    def word(self) -> str:
        try:
            return next(self._tokens)
        except StopIteration:
            raise FixtureError("unexpected end of fixture text") from None

    def expect(self, word: str) -> None:
        if self.word() != word:
            raise FixtureError(f"expected {word}")

    def integer(self) -> int:
        token = self.word()
        try:
            return int(token)
        except ValueError:
            raise FixtureError(f"expected integer, got {token}") from None

    def matrix(self, rows: int, cols: int) -> Matrix:
        return tuple(tuple(self.integer() for _ in range(cols)) for _ in range(rows))


def parse_layer(stream: TokenStream) -> Layer:
    stream.expect("layer")
    in_dim, out_dim = stream.integer(), stream.integer()
    multiplier, shift, relu = stream.integer(), stream.integer(), stream.integer()
    stream.expect("weights")
    weights = stream.matrix(in_dim, out_dim)
    stream.expect("bias")
    bias = stream.matrix(1, out_dim)[0]
    return Layer(
        in_dim=in_dim,
        out_dim=out_dim,
        weights=weights,
        bias=bias,
        multiplier=multiplier,
        shift=shift,
        relu=bool(relu),
    )


def parse_fixture(text: str) -> Fixture:
    stream = TokenStream(text)
    stream.expect(FORMAT_TAG)
    if stream.integer() != FORMAT_VERSION:
        raise FixtureError("unsupported fixture version")
    stream.expect("layers")
    layers = tuple(parse_layer(stream) for _ in range(stream.integer()))
    model = Model(layers=layers)
    stream.expect("samples")
    samples = stream.integer()
    stream.expect("inputs")
    inputs = stream.matrix(samples, layers[0].in_dim)
    stream.expect("expected")
    expected = stream.matrix(samples, layers[-1].out_dim)
    return Fixture(model=model, inputs=inputs, expected=expected)
