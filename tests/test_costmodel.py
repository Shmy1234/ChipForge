import pytest

from chipforge.arraysim import ArrayConfig, simulate_network, tile_cycles
from chipforge.costmodel import (
    Assumptions,
    Features,
    analytic_features,
    describe_assumptions,
    estimate_area,
    fit_cost_model,
    model_energy_pj,
    relative_errors,
)
from chipforge.errors import CalibrationError
from chipforge.fixture import DEFAULT_DIMS, build_fixture
from chipforge.rng import make_rng


def test_compute_feature_matches_simulator_exactly() -> None:
    fixture = build_fixture(make_rng(2), DEFAULT_DIMS, 8)
    for config in (ArrayConfig(2, 2, 128), ArrayConfig(4, 8, 256), ArrayConfig(8, 4, 512)):
        features = analytic_features(config, fixture.model, batch=8)
        assert (
            features.compute
            == simulate_network(config, fixture.model, fixture.inputs).compute_cycles
        )


def test_compute_feature_hand_computed() -> None:
    fixture = build_fixture(make_rng(2), (4, 4), 4)
    features = analytic_features(ArrayConfig(2, 2, 64), fixture.model, batch=4)
    assert features.compute == 4 * tile_cycles(4, 2, 2)


def test_fit_recovers_exact_coefficients() -> None:
    points = [Features(100.0, 10.0), Features(80.0, 40.0), Features(50.0, 5.0)]
    observed = [2.0 * f.compute + 0.5 * f.load for f in points]
    model = fit_cost_model(points, observed)
    assert model.alpha == pytest.approx(2.0)
    assert model.beta == pytest.approx(0.5)
    assert model.predict(Features(10.0, 10.0)) == pytest.approx(25.0)


def test_fit_rejects_collinear_points() -> None:
    points = [Features(10.0, 1.0), Features(20.0, 2.0)]
    with pytest.raises(CalibrationError):
        fit_cost_model(points, [11.0, 22.0])


def test_fit_rejects_too_few_points() -> None:
    with pytest.raises(CalibrationError):
        fit_cost_model([Features(1.0, 1.0)], [2.0])


def test_relative_errors() -> None:
    points = [Features(100.0, 0.0), Features(200.0, 0.0)]
    model = fit_cost_model([Features(1.0, 0.0), Features(1.0, 1.0)], [1.0, 1.0])
    errors = relative_errors(model, points, [100.0, 400.0])
    assert errors == pytest.approx([0.0, 0.5])


def test_area_grows_with_array_and_scratch() -> None:
    base = estimate_area(ArrayConfig(2, 2, 128))
    assert estimate_area(ArrayConfig(4, 2, 128)) > base
    assert estimate_area(ArrayConfig(2, 2, 256)) > base


def test_energy_components_add_up() -> None:
    fixture = build_fixture(make_rng(2), (4, 4), 4)
    config = ArrayConfig(2, 2, 64)
    result = simulate_network(config, fixture.model, fixture.inputs)
    assumptions = Assumptions(
        mac_pj=1.0,
        sram_byte_pj=0.0,
        dram_byte_pj=0.0,
        idle_pe_cycle_pj=0.0,
        area_per_pe=1.0,
        area_per_scratch_byte=1.0,
        area_control=1.0,
    )
    assert model_energy_pj(config, result, assumptions) == result.macs * 1.0


def test_assumptions_are_described() -> None:
    described = describe_assumptions(Assumptions())
    assert described["evidence"] == "area estimated, energy modeled, neither measured"
    assert "mac_pj" in described
