from dataclasses import dataclass
from typing import Any

from chipforge.arraysim import (
    DEFAULT_BYTES_PER_CYCLE,
    ArrayConfig,
    NetworkResult,
    simulate_network,
)
from chipforge.costmodel import (
    Assumptions,
    CostModel,
    Features,
    ResidualPoint,
    analytic_features,
    build_residuals,
    coarse_analytic_features,
    describe_assumptions,
    estimate_area,
    fit_cost_model,
    group_sensitivity,
    model_energy_pj,
    predicted_energy_pj,
    relative_errors,
    residency_regime,
    summarize_residuals,
)
from chipforge.errors import CalibrationError
from chipforge.fixture import DEFAULT_BATCH, DEFAULT_DIMS, Fixture, build_fixture
from chipforge.pareto import pareto_indices
from chipforge.rng import make_rng

REPORT_VERSION = 1
EVIDENCE = {
    "cycles": "simulated",
    "throughput_per_kcycle": "simulated",
    "predicted_cycles": "modeled",
    "cycle_residual": "modeled",
    "coarse_predicted_cycles": "modeled",
    "area_au": "estimated",
    "energy_pj": "modeled",
    "predicted_energy_pj": "modeled",
    "roofline": "modeled",
}


@dataclass(frozen=True, slots=True)
class ReportSettings:
    seed: int = 1234
    rows: tuple[int, ...] = (2, 4, 8, 16)
    cols: tuple[int, ...] = (2, 4, 8, 16)
    scratch: tuple[int, ...] = (128, 256, 512)
    train_count: int = 12
    held_out_limit: float = 0.10
    batch: int = DEFAULT_BATCH
    dims: tuple[int, ...] = DEFAULT_DIMS
    bytes_per_cycle: int = DEFAULT_BYTES_PER_CYCLE


@dataclass(frozen=True, slots=True)
class Simulated:
    config: ArrayConfig
    features: Features
    coarse_features: Features
    residency: str
    result: NetworkResult


def config_label(config: ArrayConfig) -> str:
    return f"{config.rows}x{config.cols} / {config.scratch_bytes} B"


def configurations(settings: ReportSettings) -> list[ArrayConfig]:
    return [
        ArrayConfig(r, c, s, settings.bytes_per_cycle)
        for r in settings.rows
        for c in settings.cols
        for s in settings.scratch
    ]


def simulate_all(fixture: Fixture, settings: ReportSettings) -> list[Simulated]:
    return [
        Simulated(
            config,
            analytic_features(config, fixture.model, settings.batch),
            coarse_analytic_features(config, fixture.model, settings.batch),
            residency_regime(config, fixture.model),
            simulate_network(config, fixture.model, fixture.inputs),
        )
        for config in configurations(settings)
    ]


def split_indices(count: int, train_count: int, seed: int) -> tuple[list[int], list[int]]:
    if train_count >= count:
        raise CalibrationError("need held-out configurations beyond the training set")
    order = list(range(count))
    make_rng(seed).shuffle(order)
    return sorted(order[:train_count]), sorted(order[train_count:])


def calibrate_features(
    features: list[Features],
    observed: list[float],
    train: list[int],
    held_out: list[int],
) -> tuple[CostModel, list[float]]:
    model = fit_cost_model([features[i] for i in train], [observed[i] for i in train])
    errors = relative_errors(
        model, [features[i] for i in held_out], [observed[i] for i in held_out]
    )
    return model, errors


def calibrate(
    runs: list[Simulated], train: list[int], held_out: list[int]
) -> tuple[CostModel, list[float]]:
    observed = [float(r.result.cycles) for r in runs]
    return calibrate_features([r.features for r in runs], observed, train, held_out)


def worst_record(runs: list[Simulated], residuals: list[ResidualPoint]) -> dict[str, Any]:
    index, worst = max(enumerate(residuals), key=lambda pair: pair[1].relative_error)
    cfg = runs[index].config
    return {
        "config": worst.label,
        "rows": cfg.rows,
        "cols": cfg.cols,
        "scratch_bytes": cfg.scratch_bytes,
        "cycles": int(worst.observed),
        "predicted_cycles": worst.predicted,
        "residual_cycles": worst.residual,
        "relative_error": worst.relative_error,
    }


def sensitivity_breakdown(
    runs: list[Simulated], residuals: list[ResidualPoint]
) -> dict[str, list[dict[str, float | int | str]]]:
    return {
        "by_scratch_bytes": [
            g.to_dict()
            for g in group_sensitivity(residuals, [f"{r.config.scratch_bytes} B" for r in runs])
        ],
        "by_residency": [
            g.to_dict() for g in group_sensitivity(residuals, [r.residency for r in runs])
        ],
        "by_rows": [
            g.to_dict()
            for g in group_sensitivity(residuals, [f"{r.config.rows} rows" for r in runs])
        ],
        "by_cols": [
            g.to_dict()
            for g in group_sensitivity(residuals, [f"{r.config.cols} cols" for r in runs])
        ],
    }


@dataclass(frozen=True, slots=True)
class CalibrationContext:
    runs: list[Simulated]
    train: list[int]
    held_out: list[int]
    limit: float


def diagnostics_block(
    variant: str,
    model: CostModel,
    features: list[Features],
    context: CalibrationContext,
) -> dict[str, Any]:
    runs, train, held_out, limit = context.runs, context.train, context.held_out, context.limit
    observed = [float(r.result.cycles) for r in runs]
    labels = [config_label(r.config) for r in runs]
    train_res = build_residuals(
        model,
        [features[i] for i in train],
        [observed[i] for i in train],
        [labels[i] for i in train],
    )
    held_runs = [runs[i] for i in held_out]
    held_res = build_residuals(
        model,
        [features[i] for i in held_out],
        [observed[i] for i in held_out],
        [labels[i] for i in held_out],
    )
    train_sum = summarize_residuals(train_res)
    held_sum = summarize_residuals(held_res)
    passed = held_sum.max_relative_error <= limit
    return {
        "model_variant": variant,
        "alpha": model.alpha,
        "beta": model.beta,
        "train_count": len(train),
        "held_out_count": len(held_out),
        "train_max_error": train_sum.max_relative_error,
        "train_mean_error": train_sum.mean_relative_error,
        "held_out_max_error": held_sum.max_relative_error,
        "held_out_mean_error": held_sum.mean_relative_error,
        "held_out_p95_error": held_sum.p95_relative_error,
        "held_out_mae_cycles": held_sum.mae,
        "held_out_rmse_cycles": held_sum.rmse,
        "held_out_mean_signed_residual": held_sum.mean_signed_residual,
        "held_out_r2": held_sum.r2,
        "limit": limit,
        "gate": "pass" if passed else "refused",
        "worst_held_out": worst_record(held_runs, held_res),
        "sensitivity": sensitivity_breakdown(held_runs, held_res),
    }


def roofline(run: Simulated) -> dict[str, float]:
    intensity = run.result.macs / run.result.dram_bytes
    peak = float(run.config.rows * run.config.cols)
    return {
        "intensity_macs_per_byte": intensity,
        "peak_macs_per_cycle": peak,
        "attainable_macs_per_cycle": min(peak, run.config.bytes_per_cycle * intensity),
        "macs_per_cycle": run.result.macs / run.result.cycles,
    }


def point(
    run: Simulated,
    model: CostModel,
    coarse_model: CostModel,
    assumptions: Assumptions,
    batch: int,
) -> dict[str, Any]:
    config, result = run.config, run.result
    predicted = model.predict(run.features)
    coarse_predicted = coarse_model.predict(run.coarse_features)
    residual = predicted - result.cycles
    return {
        "rows": config.rows,
        "cols": config.cols,
        "scratch_bytes": config.scratch_bytes,
        "residency_regime": run.residency,
        "cycles": result.cycles,
        "compute_cycles": result.compute_cycles,
        "load_cycles": result.load_cycles,
        "throughput_per_kcycle": batch * 1000 / result.cycles,
        "predicted_cycles": predicted,
        "cycle_residual": residual,
        "cycle_relative_error": abs(residual) / result.cycles,
        "coarse_predicted_cycles": coarse_predicted,
        "coarse_relative_error": abs(coarse_predicted - result.cycles) / result.cycles,
        "area_au": estimate_area(config, assumptions),
        "energy_pj": model_energy_pj(config, result, assumptions),
        "predicted_energy_pj": predicted_energy_pj(config, run.features, predicted, assumptions),
        "dram_bytes": result.dram_bytes,
        "sram_bytes": result.sram_bytes,
        "macs": result.macs,
        **roofline(run),
    }


def front_flags(points: list[dict[str, Any]], cycles_key: str, energy_key: str) -> list[bool]:
    front = set(pareto_indices([(p[cycles_key], p["area_au"], p[energy_key]) for p in points]))
    return [i in front for i in range(len(points))]


def coverage(points: list[dict[str, Any]]) -> float:
    exhaustive = [p for p in points if p["on_front"]]
    found = [p for p in exhaustive if p["on_model_front"]]
    return len(found) / len(exhaustive)


def model_driven_section(
    points: list[dict[str, Any]], passed: bool, evaluations: int
) -> dict[str, Any]:
    if not passed:
        return {
            "status": "refused",
            "reason": "held-out maximum relative cycle error exceeds the limit",
        }
    return {
        "status": "ran",
        "front_size": sum(p["on_model_front"] for p in points),
        "coverage_of_exhaustive_front": coverage(points),
        "model_evaluations": evaluations,
    }


def build_report(settings: ReportSettings = ReportSettings()) -> dict[str, Any]:
    fixture = build_fixture(make_rng(settings.seed), settings.dims, settings.batch)
    runs = simulate_all(fixture, settings)
    train, held_out = split_indices(len(runs), settings.train_count, settings.seed)
    observed = [float(r.result.cycles) for r in runs]
    model, errors = calibrate(runs, train, held_out)
    coarse_feats = [r.coarse_features for r in runs]
    coarse_model, _ = calibrate_features(coarse_feats, observed, train, held_out)
    assumptions = Assumptions()
    points = [point(r, model, coarse_model, assumptions, settings.batch) for r in runs]
    passed = max(errors) <= settings.held_out_limit
    for p, exact, modeled in zip(
        points,
        front_flags(points, "cycles", "energy_pj"),
        front_flags(points, "predicted_cycles", "predicted_energy_pj"),
        strict=True,
    ):
        p["on_front"] = exact
        p["on_model_front"] = modeled and passed
    for index, p in enumerate(points):
        p["in_training"] = index in train
    context = CalibrationContext(runs, train, held_out, settings.held_out_limit)
    calibration = diagnostics_block(
        "partial_tile_residency",
        model,
        [r.features for r in runs],
        context,
    )
    calibration["baseline_coarse"] = diagnostics_block(
        "coarse_full_tile",
        coarse_model,
        coarse_feats,
        context,
    )
    return {
        "version": REPORT_VERSION,
        "seed": settings.seed,
        "workload": {"dims": list(settings.dims), "batch": settings.batch, "kind": "synthetic"},
        "bytes_per_cycle": settings.bytes_per_cycle,
        "evidence": EVIDENCE,
        "assumptions": describe_assumptions(assumptions),
        "calibration": calibration,
        "budget": {"simulator_runs": len(runs), "model_evaluations": len(runs)},
        "model_driven": model_driven_section(points, passed, len(runs)),
        "points": points,
    }
