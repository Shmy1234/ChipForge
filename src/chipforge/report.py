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
    analytic_features,
    describe_assumptions,
    estimate_area,
    fit_cost_model,
    model_energy_pj,
    predicted_energy_pj,
    relative_errors,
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
    result: NetworkResult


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


def calibrate(
    runs: list[Simulated], train: list[int], held_out: list[int]
) -> tuple[CostModel, list[float]]:
    observed = [float(r.result.cycles) for r in runs]
    model = fit_cost_model([runs[i].features for i in train], [observed[i] for i in train])
    errors = relative_errors(
        model, [runs[i].features for i in held_out], [observed[i] for i in held_out]
    )
    return model, errors


def roofline(run: Simulated) -> dict[str, float]:
    intensity = run.result.macs / run.result.dram_bytes
    peak = float(run.config.rows * run.config.cols)
    return {
        "intensity_macs_per_byte": intensity,
        "peak_macs_per_cycle": peak,
        "attainable_macs_per_cycle": min(peak, run.config.bytes_per_cycle * intensity),
        "macs_per_cycle": run.result.macs / run.result.cycles,
    }


def point(run: Simulated, model: CostModel, assumptions: Assumptions, batch: int) -> dict[str, Any]:
    config, result = run.config, run.result
    predicted = model.predict(run.features)
    return {
        "rows": config.rows,
        "cols": config.cols,
        "scratch_bytes": config.scratch_bytes,
        "cycles": result.cycles,
        "compute_cycles": result.compute_cycles,
        "load_cycles": result.load_cycles,
        "throughput_per_kcycle": batch * 1000 / result.cycles,
        "predicted_cycles": predicted,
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
    model, errors = calibrate(runs, train, held_out)
    assumptions = Assumptions()
    points = [point(r, model, assumptions, settings.batch) for r in runs]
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
    return {
        "version": REPORT_VERSION,
        "seed": settings.seed,
        "workload": {"dims": list(settings.dims), "batch": settings.batch, "kind": "synthetic"},
        "bytes_per_cycle": settings.bytes_per_cycle,
        "evidence": EVIDENCE,
        "assumptions": describe_assumptions(assumptions),
        "calibration": {
            "alpha": model.alpha,
            "beta": model.beta,
            "train_count": len(train),
            "held_out_count": len(held_out),
            "held_out_max_error": max(errors),
            "held_out_mean_error": sum(errors) / len(errors),
            "limit": settings.held_out_limit,
            "gate": "pass" if passed else "refused",
        },
        "budget": {"simulator_runs": len(runs), "model_evaluations": len(runs)},
        "model_driven": model_driven_section(points, passed, len(runs)),
        "points": points,
    }
