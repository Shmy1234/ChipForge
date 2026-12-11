import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from chipforge.arraysim import (
    ArrayConfig,
    run_layer,
    run_tile,
    simulate_network,
    skew_schedule,
    tile_cycles,
)
from chipforge.errors import ConfigError
from chipforge.fixture import DEFAULT_DIMS, build_fixture
from chipforge.model import Layer
from chipforge.reference import dense_forward, matmul_int32, mlp_forward
from chipforge.rng import make_rng


def small_matrix(rows: int, cols: int, seed: int) -> tuple[tuple[int, ...], ...]:
    rng = make_rng(seed)
    return tuple(tuple(rng.randint(-128, 127) for _ in range(cols)) for _ in range(rows))


def layer_for(weights: tuple[tuple[int, ...], ...]) -> Layer:
    return Layer(
        in_dim=len(weights),
        out_dim=len(weights[0]),
        weights=weights,
        bias=(0,) * len(weights[0]),
        multiplier=1 << 20,
        shift=20,
        relu=False,
    )


def test_tile_cycles_formula() -> None:
    assert tile_cycles(k=5, rows=2, cols=3) == 9


def test_skew_schedule_shape_and_values() -> None:
    a = ((1, 2), (3, 4))
    b = ((5, 6), (7, 8))
    schedule = skew_schedule(a, b, rows=2, cols=2)
    assert len(schedule) == tile_cycles(2, 2, 2) - 1
    assert schedule[0] == ((1, 0), (5, 0))
    assert schedule[1] == ((2, 3), (7, 6))
    assert schedule[2] == ((0, 4), (0, 8))


def test_run_tile_matches_matmul_and_cycles() -> None:
    a = small_matrix(3, 7, 1)
    b = small_matrix(7, 4, 2)
    acc, cycles = run_tile(a, b, rows=3, cols=4)
    assert acc == matmul_int32(a, b)
    assert cycles == tile_cycles(7, 3, 4)


@settings(max_examples=40, deadline=None)
@given(
    shape=st.tuples(st.integers(1, 9), st.integers(1, 9), st.integers(1, 9)),
    config=st.builds(
        ArrayConfig, rows=st.integers(1, 5), cols=st.integers(1, 5), scratch_bytes=st.just(64)
    ),
    seed=st.integers(0, 1000),
)
def test_layer_bit_exact_for_any_shape(
    shape: tuple[int, int, int], config: ArrayConfig, seed: int
) -> None:
    batch, k, out = shape
    layer = layer_for(small_matrix(k, out, seed))
    inputs = small_matrix(batch, k, seed + 1)
    result = run_layer(config, layer, inputs)
    assert result.outputs == dense_forward(layer, inputs)


def test_network_bit_exact_on_fixture() -> None:
    fixture = build_fixture(make_rng(1234), DEFAULT_DIMS, 8)
    result = simulate_network(
        ArrayConfig(rows=4, cols=8, scratch_bytes=256), fixture.model, fixture.inputs
    )
    assert result.outputs == mlp_forward(fixture.model, fixture.inputs)
    assert result.outputs == fixture.expected


def test_larger_scratch_reduces_load_cycles() -> None:
    fixture = build_fixture(make_rng(5), DEFAULT_DIMS, 16)
    small = simulate_network(
        ArrayConfig(rows=2, cols=4, scratch_bytes=64), fixture.model, fixture.inputs
    )
    large = simulate_network(
        ArrayConfig(rows=2, cols=4, scratch_bytes=1024), fixture.model, fixture.inputs
    )
    assert large.load_cycles < small.load_cycles
    assert large.compute_cycles == small.compute_cycles
    assert large.cycles == large.compute_cycles + large.load_cycles


def test_traffic_and_macs_counted() -> None:
    layer = layer_for(((1, 2), (3, 4), (5, 6)))
    inputs = ((1, 1, 1), (2, 2, 2))
    result = run_layer(ArrayConfig(rows=2, cols=2, scratch_bytes=64), layer, inputs)
    assert result.macs == 2 * 3 * 2
    assert result.dram_bytes == 2 * 3 + 3 * 2 + 2 * 2
    assert result.sram_bytes == 2 * 3 + 3 * 2


@pytest.mark.parametrize(
    ("rows", "cols", "scratch", "bpc"), [(0, 1, 1, 1), (1, 0, 1, 1), (1, 1, 0, 1), (1, 1, 1, 0)]
)
def test_config_rejects_non_positive(rows: int, cols: int, scratch: int, bpc: int) -> None:
    with pytest.raises(ConfigError):
        ArrayConfig(rows=rows, cols=cols, scratch_bytes=scratch, bytes_per_cycle=bpc)


def test_partial_tile_when_array_exceeds_layer_dimensions() -> None:
    layer = layer_for(small_matrix(5, 4, seed=11))
    inputs = small_matrix(3, 5, seed=12)
    cfg = ArrayConfig(rows=16, cols=16, scratch_bytes=128)
    result = run_layer(cfg, layer, inputs)
    assert result.outputs == dense_forward(layer, inputs)
    assert result.compute_cycles == tile_cycles(5, 16, 16)
    assert result.macs == 3 * 5 * 4
    assert result.sram_bytes == 3 * 5 + 5 * 4
    assert result.dram_bytes == 3 * 5 + 5 * 4 + 3 * 4


def test_scratchpad_boundary_exact_fit_vs_spill() -> None:
    layer = layer_for(small_matrix(4, 6, seed=13))
    inputs = small_matrix(6, 4, seed=14)
    exact_fit = run_layer(ArrayConfig(rows=2, cols=3, scratch_bytes=24), layer, inputs)
    one_short = run_layer(ArrayConfig(rows=2, cols=3, scratch_bytes=23), layer, inputs)
    assert exact_fit.outputs == one_short.outputs
    assert exact_fit.compute_cycles == one_short.compute_cycles
    assert exact_fit.sram_bytes == one_short.sram_bytes
    assert exact_fit.dram_bytes < one_short.dram_bytes
    assert exact_fit.load_cycles < one_short.load_cycles


def test_bandwidth_scaling_reduces_load_cycles_monotonically() -> None:
    fixture = build_fixture(make_rng(9), (13, 19, 7), 8)
    results = [
        simulate_network(
            ArrayConfig(rows=4, cols=4, scratch_bytes=256, bytes_per_cycle=bpc),
            fixture.model,
            fixture.inputs,
        )
        for bpc in (1, 4, 8, 32)
    ]
    for earlier, later in zip(results, results[1:], strict=False):
        assert later.outputs == earlier.outputs
        assert later.compute_cycles == earlier.compute_cycles
        assert later.dram_bytes == earlier.dram_bytes
        assert later.load_cycles <= earlier.load_cycles
    assert results[-1].load_cycles < results[0].load_cycles


def test_single_element_array_and_layer() -> None:
    layer = layer_for(((3,),))
    inputs = ((4,),)
    result = run_layer(
        ArrayConfig(rows=1, cols=1, scratch_bytes=1, bytes_per_cycle=1), layer, inputs
    )
    assert result.outputs == dense_forward(layer, inputs)
    assert result.compute_cycles == tile_cycles(1, 1, 1)
    assert result.load_cycles == 2
    assert result.macs == 1
