import pytest

from chipforge.errors import FixtureError
from chipforge.model import Layer, Model
from chipforge.reference import dense_forward, matmul_int32, mlp_forward


def make_layer(weights: tuple[tuple[int, ...], ...], bias: tuple[int, ...], relu: bool) -> Layer:
    return Layer(
        in_dim=len(weights),
        out_dim=len(weights[0]),
        weights=weights,
        bias=bias,
        multiplier=1,
        shift=1,
        relu=relu,
    )


def test_matmul_small() -> None:
    a = ((1, 2), (3, 4))
    b = ((5, 6), (7, 8))
    assert matmul_int32(a, b) == ((19, 22), (43, 50))


def test_dense_applies_bias_and_requant() -> None:
    layer = make_layer(((2, -2),), (4, 0), relu=False)
    assert dense_forward(layer, ((3,),)) == ((5, -3),)


def test_dense_relu() -> None:
    layer = make_layer(((2, -2),), (0, 0), relu=True)
    assert dense_forward(layer, ((3,),)) == ((3, 0),)


def test_mlp_chains_layers() -> None:
    first = make_layer(((1, 1),), (0, 0), relu=True)
    second = make_layer(((2,), (2,)), (0,), relu=False)
    model = Model(layers=(first, second))
    assert mlp_forward(model, ((4,),)) == ((4,),)


def test_layer_rejects_out_of_range_weight() -> None:
    with pytest.raises(FixtureError):
        make_layer(((200,),), (0,), relu=False)


def test_layer_rejects_bias_length() -> None:
    with pytest.raises(FixtureError):
        make_layer(((1, 2),), (0,), relu=False)


def test_model_rejects_dimension_mismatch() -> None:
    first = make_layer(((1, 1),), (0, 0), relu=False)
    second = make_layer(((1,), (1,), (1,)), (0,), relu=False)
    with pytest.raises(FixtureError):
        Model(layers=(first, second))
