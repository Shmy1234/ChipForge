import json
import sys
from pathlib import Path

from chipforge.report import ReportSettings, build_report


def sweep(seed: int) -> list[dict[str, object]]:
    report = build_report(ReportSettings(seed=seed))
    calibration = report["calibration"]
    return [
        {
            **point,
            "id": f"{point['rows']}x{point['cols']}-{point['scratch_bytes']}",
            "bytes": point["scratch_bytes"],
            "seed": seed,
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
        (folder / "grid.json").write_text(json.dumps(sweep(1234), indent=2) + "\n", encoding="utf8")
    else:
        print(json.dumps(sweep(int(sys.argv[1]))))
