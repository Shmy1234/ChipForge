import json
import sys
from pathlib import Path

from chipforge.report import ReportSettings, build_report

WORKLOADS = {
    "mlp-s": (16, 24, 10),
    "mlp-m": (32, 64, 16),
    "deep": (64, 32, 32, 10),
    "bottleneck": (8, 128, 8),
}


def sweep(seed: int, workload: str = "mlp-s") -> list[dict[str, object]]:
    report = build_report(ReportSettings(seed=seed, dims=WORKLOADS[workload]))
    calibration = report["calibration"]
    suffix = "" if workload == "mlp-s" else f"-{workload}"
    return [
        {
            **point,
            "id": f"{point['rows']}x{point['cols']}-{point['scratch_bytes']}{suffix}",
            "bytes": point["scratch_bytes"],
            "seed": seed,
            "workload": workload,
            "dims": report["workload"]["dims"],
            "gate": calibration["gate"],
            "limit": calibration["limit"],
            "error": calibration["held_out_max_error"],
            "coarse": calibration["baseline_coarse"]["held_out_max_error"],
        }
        for point in report["points"]
    ]


if __name__ == "__main__":
    if sys.argv[1:] == ["seed"] and not getattr(sys, "frozen", False):
        folder = Path(__file__).resolve().parents[1] / "site/data/runs"
        folder.mkdir(parents=True, exist_ok=True)
        runs = [run for name in WORKLOADS for run in sweep(1234, name)]
        (folder / "grid.json").write_text(json.dumps(runs) + "\n", encoding="utf8")
    else:
        print(json.dumps(sweep(int(sys.argv[1]))))
