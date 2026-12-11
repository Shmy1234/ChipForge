import math
from collections.abc import Sequence
from dataclasses import dataclass

from chipforge.arraysim import ArrayConfig, NetworkResult, ceil_div, tile_cycles
from chipforge.errors import CalibrationError
from chipforge.model import Model

MIN_FIT_POINTS = 2
SINGULAR_LIMIT = 1e-9


@dataclass(frozen=True, slots=True)
class Assumptions:
    mac_pj: float = 1.0
    sram_byte_pj: float = 0.5
    dram_byte_pj: float = 20.0
    idle_pe_cycle_pj: float = 0.05
    area_per_pe: float = 100.0
    area_per_scratch_byte: float = 2.0
    area_control: float = 500.0


@dataclass(frozen=True, slots=True)
class Features:
    compute: float
    load: float
    operand_bytes: float = 0.0
    macs: float = 0.0
    out_bytes: float = 0.0
    sram_bytes: float = 0.0


@dataclass(frozen=True, slots=True)
class CostModel:
    alpha: float
    beta: float

    def predict(self, features: Features) -> float:
        return self.alpha * features.compute + self.beta * features.load


def describe_assumptions(assumptions: Assumptions) -> dict[str, float | str]:
    return {
        "evidence": "area estimated, energy modeled, neither measured",
        "mac_pj": assumptions.mac_pj,
        "sram_byte_pj": assumptions.sram_byte_pj,
        "dram_byte_pj": assumptions.dram_byte_pj,
        "idle_pe_cycle_pj": assumptions.idle_pe_cycle_pj,
        "area_per_pe_au": assumptions.area_per_pe,
        "area_per_scratch_byte_au": assumptions.area_per_scratch_byte,
        "area_control_au": assumptions.area_control,
    }


def residency_regime(config: ArrayConfig, model: Model) -> str:
    resident_layers = sum(
        1 for layer in model.layers if layer.in_dim * layer.out_dim <= config.scratch_bytes
    )
    if resident_layers == 0:
        return "none"
    if resident_layers == len(model.layers):
        return "all"
    return "partial"


def coarse_analytic_features(config: ArrayConfig, model: Model, batch: int) -> Features:
    compute = load = operand = macs = out_bytes = 0.0
    row_tiles = ceil_div(batch, config.rows)
    for layer in model.layers:
        tiles = row_tiles * ceil_div(layer.out_dim, config.cols)
        compute += tiles * tile_cycles(layer.in_dim, config.rows, config.cols)
        operand_bytes = config.rows * layer.in_dim + layer.in_dim * config.cols
        load += tiles * ceil_div(operand_bytes, config.bytes_per_cycle)
        operand += tiles * operand_bytes
        macs += batch * layer.in_dim * layer.out_dim
        out_bytes += batch * layer.out_dim
    return Features(compute, load, operand, macs, out_bytes, operand)


def analytic_features(config: ArrayConfig, model: Model, batch: int) -> Features:
    compute = load = dram_operand = sram_operand = macs = out_bytes = 0.0
    row_tiles = ceil_div(batch, config.rows)
    for layer in model.layers:
        col_tiles = ceil_div(layer.out_dim, config.cols)
        tiles = row_tiles * col_tiles
        compute += tiles * tile_cycles(layer.in_dim, config.rows, config.cols)
        weight_bytes = layer.in_dim * layer.out_dim
        a_total = col_tiles * batch * layer.in_dim
        b_sram = row_tiles * weight_bytes
        resident = weight_bytes <= config.scratch_bytes
        b_dram = weight_bytes if resident else b_sram
        layer_dram = a_total + b_dram
        load += layer_dram / config.bytes_per_cycle
        dram_operand += layer_dram
        sram_operand += a_total + b_sram
        macs += batch * weight_bytes
        out_bytes += batch * layer.out_dim
    return Features(compute, load, dram_operand, macs, out_bytes, sram_operand)


def fit_cost_model(points: list[Features], observed: list[float]) -> CostModel:
    if len(points) < MIN_FIT_POINTS or len(points) != len(observed):
        raise CalibrationError("need at least two paired training points")
    cc = sum(p.compute * p.compute for p in points)
    cl = sum(p.compute * p.load for p in points)
    ll = sum(p.load * p.load for p in points)
    cy = sum(p.compute * y for p, y in zip(points, observed, strict=True))
    ly = sum(p.load * y for p, y in zip(points, observed, strict=True))
    determinant = cc * ll - cl * cl
    if abs(determinant) <= SINGULAR_LIMIT * max(cc * ll, 1.0):
        raise CalibrationError("training points are collinear; coefficients are not identifiable")
    return CostModel((cy * ll - ly * cl) / determinant, (cc * ly - cl * cy) / determinant)


@dataclass(frozen=True, slots=True)
class ResidualPoint:
    label: str
    observed: float
    predicted: float
    residual: float
    abs_error: float
    relative_error: float


@dataclass(frozen=True, slots=True)
class CalibrationSummary:
    count: int
    max_relative_error: float
    mean_relative_error: float
    p95_relative_error: float
    mae: float
    rmse: float
    mean_signed_residual: float
    r2: float

    def to_dict(self) -> dict[str, float | int]:
        return {
            "count": self.count,
            "max_relative_error": self.max_relative_error,
            "mean_relative_error": self.mean_relative_error,
            "p95_relative_error": self.p95_relative_error,
            "mae": self.mae,
            "rmse": self.rmse,
            "mean_signed_residual": self.mean_signed_residual,
            "r2": self.r2,
        }


@dataclass(frozen=True, slots=True)
class GroupSensitivity:
    group: str
    count: int
    mean_relative_error: float
    max_relative_error: float
    mean_signed_residual: float
    mae: float

    def to_dict(self) -> dict[str, float | int | str]:
        return {
            "group": self.group,
            "count": self.count,
            "mean_relative_error": self.mean_relative_error,
            "max_relative_error": self.max_relative_error,
            "mean_signed_residual": self.mean_signed_residual,
            "mae": self.mae,
        }


def percentile(values: Sequence[float], q: float) -> float:
    if not values:
        raise CalibrationError("cannot compute percentile of empty sequence")
    if not 0.0 <= q <= 1.0:
        raise CalibrationError("percentile quantile must lie in [0, 1]")
    ordered = sorted(values)
    position = q * (len(ordered) - 1)
    low = math.floor(position)
    high = math.ceil(position)
    if low == high:
        return ordered[low]
    return ordered[low] + (position - low) * (ordered[high] - ordered[low])


def r2_score(observed: Sequence[float], predicted: Sequence[float]) -> float:
    if not observed or len(observed) != len(predicted):
        raise CalibrationError("observed and predicted must be non-empty and equal length")
    mean_obs = sum(observed) / len(observed)
    ss_tot = sum((y - mean_obs) ** 2 for y in observed)
    ss_res = sum((y - y_hat) ** 2 for y, y_hat in zip(observed, predicted, strict=True))
    if ss_tot == 0.0:
        return 1.0 if ss_res == 0.0 else 0.0
    return 1.0 - ss_res / ss_tot


def build_residuals(
    model: CostModel,
    points: Sequence[Features],
    observed: Sequence[float],
    labels: Sequence[str],
) -> list[ResidualPoint]:
    if not (len(points) == len(observed) == len(labels)):
        raise CalibrationError("points, observed and labels must have the same length")
    result: list[ResidualPoint] = []
    for feat, obs, label in zip(points, observed, labels, strict=True):
        if obs <= 0.0:
            raise CalibrationError("observed cycles must be positive")
        pred = model.predict(feat)
        residual = pred - obs
        abs_err = abs(residual)
        result.append(ResidualPoint(label, obs, pred, residual, abs_err, abs_err / obs))
    return result


def summarize_residuals(residuals: Sequence[ResidualPoint]) -> CalibrationSummary:
    if not residuals:
        raise CalibrationError("cannot summarize empty residual sequence")
    rel_errors = [r.relative_error for r in residuals]
    count = len(residuals)
    mae = sum(r.abs_error for r in residuals) / count
    rmse = math.sqrt(sum(r.residual * r.residual for r in residuals) / count)
    mean_signed = sum(r.residual for r in residuals) / count
    r2 = r2_score([r.observed for r in residuals], [r.predicted for r in residuals])
    return CalibrationSummary(
        count=count,
        max_relative_error=max(rel_errors),
        mean_relative_error=sum(rel_errors) / count,
        p95_relative_error=percentile(rel_errors, 0.95),
        mae=mae,
        rmse=rmse,
        mean_signed_residual=mean_signed,
        r2=r2,
    )


def group_sensitivity(
    residuals: Sequence[ResidualPoint], keys: Sequence[str]
) -> list[GroupSensitivity]:
    if len(residuals) != len(keys):
        raise CalibrationError("residuals and group keys must have the same length")
    buckets: dict[str, list[ResidualPoint]] = {}
    for item, key in zip(residuals, keys, strict=True):
        buckets.setdefault(key, []).append(item)
    groups: list[GroupSensitivity] = []
    for key, items in buckets.items():
        count = len(items)
        rel_errors = [r.relative_error for r in items]
        groups.append(
            GroupSensitivity(
                group=key,
                count=count,
                mean_relative_error=sum(rel_errors) / count,
                max_relative_error=max(rel_errors),
                mean_signed_residual=sum(r.residual for r in items) / count,
                mae=sum(r.abs_error for r in items) / count,
            )
        )
    return groups


def relative_errors(model: CostModel, points: list[Features], observed: list[float]) -> list[float]:
    return [abs(model.predict(p) - y) / y for p, y in zip(points, observed, strict=True)]


def estimate_area(config: ArrayConfig, assumptions: Assumptions = Assumptions()) -> float:
    pes = config.rows * config.cols
    return (
        pes * assumptions.area_per_pe
        + config.scratch_bytes * assumptions.area_per_scratch_byte
        + assumptions.area_control
    )


def model_energy_pj(
    config: ArrayConfig, result: NetworkResult, assumptions: Assumptions = Assumptions()
) -> float:
    idle = max(0, result.cycles * config.rows * config.cols - result.macs)
    return (
        result.macs * assumptions.mac_pj
        + result.sram_bytes * assumptions.sram_byte_pj
        + result.dram_bytes * assumptions.dram_byte_pj
        + idle * assumptions.idle_pe_cycle_pj
    )


def predicted_energy_pj(
    config: ArrayConfig,
    features: Features,
    cycles: float,
    assumptions: Assumptions = Assumptions(),
) -> float:
    idle = max(0.0, cycles * config.rows * config.cols - features.macs)
    sram_bytes = features.sram_bytes if features.sram_bytes > 0.0 else features.operand_bytes
    return (
        features.macs * assumptions.mac_pj
        + sram_bytes * assumptions.sram_byte_pj
        + (features.operand_bytes + features.out_bytes) * assumptions.dram_byte_pj
        + idle * assumptions.idle_pe_cycle_pj
    )
