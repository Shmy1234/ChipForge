import json
from importlib import import_module
from importlib.metadata import version
from pathlib import Path

from chipforge.arraysim import pad, run_tile, skew_schedule
from chipforge.model import Matrix


def addresses(rows: int, cols: int) -> Matrix:
    return tuple(tuple(i * cols + j + 1 for j in range(cols)) for i in range(rows))


def compare(m: int, k: int, n: int) -> dict[str, object]:
    np = import_module("numpy")
    config = import_module("scalesim.scale_config").scale_config()
    config.set_arr_dims(4, 4)
    config.set_dataflow("os")
    config.force_valid()
    model = import_module("scalesim.compute.systolic_compute_os").systolic_compute_os()
    a, b = addresses(m, k), addresses(k, n)
    model.set_params(config, np.array(a), np.array(addresses(m, n)), np.array(b))
    left, top, output = model.get_demand_matrices()
    schedule = skew_schedule(pad(a, 4, k), pad(b, k, 4), 4, 4)
    for step, (x, y, expected) in enumerate(zip(left, top, schedule, strict=True)):
        actual = tuple(tuple(max(0, int(v)) for v in row) for row in (x, y))
        if actual != expected:
            raise ValueError(f"{m, k, n} step {step}: {actual} != {expected}")
    _, cycles = run_tile(a, b, 4, 4)
    if cycles != len(left) + 1 or (output >= 0).sum() != m * n:
        raise ValueError(f"{m, k, n}: inconsistent demand length or output count")
    return {"mkn": [m, k, n], "scale_demand_steps": len(left), "chipforge_including_clear": cycles}


def main() -> None:
    report = {
        "scalesim": version("scalesim"),
        "numpy": version("numpy"),
        "os_4x4_matching_inputs": [compare(4, 8, 4), compare(3, 13, 3), compare(1, 1, 1)],
    }
    path = Path(__file__).resolve().parents[1] / "artifacts/array/scale.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(report, indent=2) + "\n")
    print(path.read_text())


if __name__ == "__main__":
    main()
