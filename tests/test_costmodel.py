import math

import pytest

from chipforge.arraysim import ArrayConfig, simulate_network, tile_cycles
from chipforge.costmodel import (
    Assumptions,
    CostModel,
    Features,
    analytic_features,
    build_residuals,
    coarse_analytic_features,
    describe_assumptions,
    estimate_area,
    fit_cost_model,
    group_sensitivity,
    model_energy_pj,
    percentile,
    predicted_energy_pj,
    r2_score,
    relative_errors,
    residency_regime,
    summarize_residuals,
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


def test_analytic_features_match_residency_and_partial_tiles() -> None:
    fixture = build_fixture(make_rng(1234), DEFAULT_DIMS, 8)
    assumptions = Assumptions()
    configs = (
        ArrayConfig(2, 2, 128),
        ArrayConfig(4, 8, 256),
        ArrayConfig(16, 16, 512),
        ArrayConfig(8, 16, 256),
    )
    for config in configs:
        feat = analytic_features(config, fixture.model, batch=8)
        result = simulate_network(config, fixture.model, fixture.inputs)
        assert feat.compute == result.compute_cycles
        assert feat.load == pytest.approx(result.load_cycles)
        assert feat.operand_bytes + feat.out_bytes == result.dram_bytes
        assert feat.sram_bytes == result.sram_bytes
        assert predicted_energy_pj(
            config, feat, float(result.cycles), assumptions
        ) == pytest.approx(model_energy_pj(config, result, assumptions))


def test_residency_regime_classification() -> None:
    fixture = build_fixture(make_rng(1), DEFAULT_DIMS, 8)
    assert residency_regime(ArrayConfig(2, 2, 239), fixture.model) == "none"
    assert residency_regime(ArrayConfig(2, 2, 240), fixture.model) == "partial"
    assert residency_regime(ArrayConfig(2, 2, 383), fixture.model) == "partial"
    assert residency_regime(ArrayConfig(2, 2, 384), fixture.model) == "all"


def test_coarse_features_ignore_residency_and_overcount_partial_tiles() -> None:
    fixture = build_fixture(make_rng(1), DEFAULT_DIMS, 8)
    cfg_small = ArrayConfig(16, 16, 128)
    cfg_large = ArrayConfig(16, 16, 512)
    coarse_small = coarse_analytic_features(cfg_small, fixture.model, 8)
    coarse_large = coarse_analytic_features(cfg_large, fixture.model, 8)
    improved = analytic_features(cfg_large, fixture.model, 8)
    assert coarse_small.load == coarse_large.load
    assert improved.load < coarse_large.load


def test_unaligned_workload_has_nonzero_bus_rounding_residual() -> None:
    fixture = build_fixture(make_rng(7), (13, 19, 7), 8)
    configs = [ArrayConfig(r, c, s) for r in (2, 4, 8) for c in (2, 4, 8) for s in (128, 256)]
    sims = [simulate_network(c, fixture.model, fixture.inputs) for c in configs]
    feats = [analytic_features(c, fixture.model, 8) for c in configs]
    obs = [float(r.cycles) for r in sims]
    model = fit_cost_model(feats[:8], obs[:8])
    errs = relative_errors(model, feats[8:], obs[8:])
    assert max(errs) > 0.0
    assert max(errs) < 0.05


def test_percentile_interpolation_and_validation() -> None:
    assert percentile([10.0, 20.0, 30.0, 40.0], 0.0) == 10.0
    assert percentile([40.0, 10.0, 30.0, 20.0], 0.5) == 25.0
    assert percentile([10.0, 20.0, 30.0, 40.0], 1.0) == 40.0
    assert percentile([5.0], 0.95) == 5.0
    with pytest.raises(CalibrationError):
        percentile([], 0.5)
    with pytest.raises(CalibrationError):
        percentile([1.0], 1.5)


def test_r2_score_exact_and_edge_cases() -> None:
    assert r2_score([10.0, 20.0, 30.0], [10.0, 20.0, 30.0]) == pytest.approx(1.0)
    assert r2_score([10.0, 20.0, 30.0], [20.0, 20.0, 20.0]) == pytest.approx(0.0)
    assert r2_score([5.0, 5.0], [5.0, 5.0]) == 1.0
    assert r2_score([5.0, 5.0], [6.0, 6.0]) == 0.0
    with pytest.raises(CalibrationError):
        r2_score([], [])
    with pytest.raises(CalibrationError):
        r2_score([1.0], [1.0, 2.0])


def test_build_and_summarize_residuals() -> None:
    model = CostModel(alpha=1.0, beta=1.0)
    feats = [Features(80.0, 20.0), Features(150.0, 50.0)]
    residuals = build_residuals(model, feats, [100.0, 250.0], ["a", "b"])
    assert residuals[0].residual == pytest.approx(0.0)
    assert residuals[1].residual == pytest.approx(-50.0)
    summary = summarize_residuals(residuals)
    assert summary.count == 2
    assert summary.max_relative_error == pytest.approx(0.2)
    assert summary.mean_relative_error == pytest.approx(0.1)
    assert summary.mae == pytest.approx(25.0)
    assert summary.rmse == pytest.approx(math.sqrt(2500.0 / 2.0))
    assert summary.mean_signed_residual == pytest.approx(-25.0)
    as_dict = summary.to_dict()
    assert as_dict["count"] == 2
    assert "r2" in as_dict


def test_residuals_reject_invalid_inputs() -> None:
    model = CostModel(alpha=1.0, beta=1.0)
    with pytest.raises(CalibrationError):
        build_residuals(model, [Features(1.0, 1.0)], [0.0], ["zero"])
    with pytest.raises(CalibrationError):
        build_residuals(model, [Features(1.0, 1.0)], [1.0, 2.0], ["mismatch"])
    with pytest.raises(CalibrationError):
        summarize_residuals([])


def test_group_sensitivity_buckets_by_key() -> None:
    model = CostModel(alpha=1.0, beta=1.0)
    feats = [Features(100.0, 0.0), Features(110.0, 0.0), Features(200.0, 0.0)]
    residuals = build_residuals(model, feats, [100.0, 100.0, 250.0], ["c1", "c2", "c3"])
    groups = group_sensitivity(residuals, ["small", "small", "large"])
    by_name = {g.group: g for g in groups}
    assert by_name["small"].count == 2
    assert by_name["small"].mean_relative_error == pytest.approx(0.05)
    assert by_name["small"].max_relative_error == pytest.approx(0.1)
    assert by_name["large"].count == 1
    assert by_name["large"].mean_signed_residual == pytest.approx(-50.0)
    assert by_name["large"].to_dict()["group"] == "large"
    with pytest.raises(CalibrationError):
        group_sensitivity(residuals, ["only_one"])


def test_predicted_energy_falls_back_when_sram_bytes_omitted() -> None:
    cfg = ArrayConfig(2, 2, 128)
    feat = Features(compute=10.0, load=5.0, operand_bytes=40.0, macs=16.0, out_bytes=8.0)
    assumptions = Assumptions(mac_pj=1.0, sram_byte_pj=0.5, dram_byte_pj=20.0, idle_pe_cycle_pj=0.0)
    expected = 16.0 * 1.0 + 40.0 * 0.5 + (40.0 + 8.0) * 20.0
    assert predicted_energy_pj(cfg, feat, 15.0, assumptions) == pytest.approx(expected)
