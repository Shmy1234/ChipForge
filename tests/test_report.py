import json

import pytest

from chipforge.errors import CalibrationError
from chipforge.report import ReportSettings, build_report


def small_settings(limit: float = 0.5) -> ReportSettings:
    return ReportSettings(
        seed=7,
        rows=(2, 4),
        cols=(2, 4, 8),
        scratch=(128, 256),
        train_count=6,
        held_out_limit=limit,
    )


def test_report_is_deterministic_and_json_serializable() -> None:
    first = build_report(small_settings())
    second = build_report(small_settings())
    assert first == second
    assert json.loads(json.dumps(first)) == first


def test_every_configuration_is_simulated_once() -> None:
    report = build_report(small_settings())
    assert len(report["points"]) == 12
    assert report["budget"]["simulator_runs"] == 12
    keys = {(p["rows"], p["cols"], p["scratch_bytes"]) for p in report["points"]}
    assert len(keys) == 12


def test_front_is_non_empty_and_not_dominated() -> None:
    report = build_report(small_settings())
    front = [p for p in report["points"] if p["on_front"]]
    assert front
    for p in front:
        for q in report["points"]:
            worse_or_equal = (
                q["cycles"] <= p["cycles"]
                and q["area_au"] <= p["area_au"]
                and q["energy_pj"] <= p["energy_pj"]
            )
            strictly = (
                q["cycles"] < p["cycles"]
                or q["area_au"] < p["area_au"]
                or q["energy_pj"] < p["energy_pj"]
            )
            assert not (worse_or_equal and strictly)


def test_roofline_never_exceeds_peak_or_attainable() -> None:
    for p in build_report(small_settings())["points"]:
        assert p["macs_per_cycle"] <= p["peak_macs_per_cycle"] + 1e-9
        assert p["attainable_macs_per_cycle"] <= p["peak_macs_per_cycle"] + 1e-9


def test_gate_passes_with_generous_limit() -> None:
    report = build_report(small_settings(limit=10.0))
    assert report["calibration"]["gate"] == "pass"
    assert report["model_driven"]["status"] == "ran"
    assert report["budget"]["model_evaluations"] == 12


def test_gate_refuses_when_held_out_error_exceeds_limit() -> None:
    unaligned = ReportSettings(
        seed=7,
        rows=(2, 4),
        cols=(2, 4, 8),
        scratch=(128, 256),
        train_count=6,
        held_out_limit=0.0,
        dims=(13, 19, 7),
    )
    report = build_report(unaligned)
    assert report["calibration"]["gate"] == "refused"
    assert report["model_driven"]["status"] == "refused"
    assert not any(p["on_model_front"] for p in report["points"])


def test_every_metric_carries_an_evidence_label() -> None:
    evidence = build_report(small_settings())["evidence"]
    assert evidence["cycles"] == "simulated"
    assert evidence["area_au"] == "estimated"
    assert evidence["energy_pj"] == "modeled"


def test_too_few_configurations_for_training_is_rejected() -> None:
    settings = ReportSettings(
        seed=1, rows=(2,), cols=(2,), scratch=(128,), train_count=6, held_out_limit=0.1
    )
    with pytest.raises(CalibrationError):
        build_report(settings)


def test_report_includes_calibration_diagnostics_and_sensitivity() -> None:
    report = build_report(small_settings())
    cal = report["calibration"]
    assert cal["model_variant"] == "partial_tile_residency"
    assert cal["held_out_r2"] == pytest.approx(1.0)
    assert cal["held_out_rmse_cycles"] == pytest.approx(0.0)
    assert cal["held_out_p95_error"] == pytest.approx(0.0)
    assert "config" in cal["worst_held_out"]
    sensitivity = cal["sensitivity"]
    assert set(sensitivity) == {"by_scratch_bytes", "by_residency", "by_rows", "by_cols"}
    assert sum(g["count"] for g in sensitivity["by_residency"]) == cal["held_out_count"]
    baseline = cal["baseline_coarse"]
    assert baseline["model_variant"] == "coarse_full_tile"
    assert baseline["held_out_max_error"] > cal["held_out_max_error"]


def test_default_report_passes_gate_and_tracks_coarse_baseline_refusal() -> None:
    report = build_report(ReportSettings())
    cal = report["calibration"]
    assert len(report["points"]) == 48
    assert cal["gate"] == "pass"
    assert report["model_driven"]["status"] == "ran"
    assert report["model_driven"]["coverage_of_exhaustive_front"] == pytest.approx(1.0)
    assert cal["baseline_coarse"]["gate"] == "refused"
    assert cal["baseline_coarse"]["held_out_max_error"] > 0.10


def test_unaligned_report_respects_tight_and_loose_limits() -> None:
    base = ReportSettings(
        seed=7,
        rows=(2, 4),
        cols=(2, 4, 8),
        scratch=(128, 256),
        train_count=6,
        dims=(13, 19, 7),
        held_out_limit=0.001,
    )
    tight = build_report(base)
    assert tight["calibration"]["gate"] == "refused"
    assert tight["calibration"]["held_out_max_error"] > 0.001
    loose = build_report(
        ReportSettings(
            seed=7,
            rows=(2, 4),
            cols=(2, 4, 8),
            scratch=(128, 256),
            train_count=6,
            dims=(13, 19, 7),
            held_out_limit=0.10,
        )
    )
    assert loose["calibration"]["gate"] == "pass"
    assert loose["model_driven"]["status"] == "ran"


def test_custom_bytes_per_cycle_propagates_to_report() -> None:
    settings = ReportSettings(
        seed=7,
        rows=(2, 4),
        cols=(2, 4),
        scratch=(128, 256),
        train_count=4,
        bytes_per_cycle=12,
    )
    report = build_report(settings)
    assert report["bytes_per_cycle"] == 12
    assert report["calibration"]["held_out_max_error"] > 0.0
