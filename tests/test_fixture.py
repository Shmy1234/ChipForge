import pytest

from chipforge.errors import FixtureError
from chipforge.fixture import DEFAULT_DIMS, build_fixture, fixture_to_text, parse_fixture
from chipforge.rng import make_rng


def test_same_seed_same_fixture() -> None:
    assert build_fixture(make_rng(7), DEFAULT_DIMS, 4) == build_fixture(
        make_rng(7), DEFAULT_DIMS, 4
    )


def test_different_seed_differs() -> None:
    assert build_fixture(make_rng(7), DEFAULT_DIMS, 4) != build_fixture(
        make_rng(8), DEFAULT_DIMS, 4
    )


def test_text_round_trip() -> None:
    fixture = build_fixture(make_rng(3), (5, 4, 3), 2)
    assert parse_fixture(fixture_to_text(fixture)) == fixture


def test_expected_outputs_are_not_degenerate() -> None:
    fixture = build_fixture(make_rng(1234), DEFAULT_DIMS, 8)
    flat = {v for row in fixture.expected for v in row}
    assert len(flat) > 3
    assert any(v < 0 for v in flat) or any(v > 0 for v in flat)


def test_shapes_follow_dims() -> None:
    fixture = build_fixture(make_rng(1), (6, 5, 2), 3)
    assert [(layer.in_dim, layer.out_dim) for layer in fixture.model.layers] == [(6, 5), (5, 2)]
    assert len(fixture.inputs) == 3
    assert len(fixture.expected[0]) == 2


def test_last_layer_has_no_relu() -> None:
    fixture = build_fixture(make_rng(1), (6, 5, 2), 3)
    assert [layer.relu for layer in fixture.model.layers] == [True, False]


@pytest.mark.parametrize("text", ["", "chipforge-fixture 2", "chipforge-fixture 1 layers x"])
def test_parse_rejects_bad_text(text: str) -> None:
    with pytest.raises(FixtureError):
        parse_fixture(text)


def test_dims_need_two_entries() -> None:
    with pytest.raises(FixtureError):
        build_fixture(make_rng(1), (4,), 2)
