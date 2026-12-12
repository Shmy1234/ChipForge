import json
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import Any

from chipforge.vectors import ARRAY_SIZES

ROOT = Path(__file__).resolve().parents[1]


def estimate(rows: int, cols: int) -> dict[str, Any]:
    commands = (
        "read_verilog -sv pe_array.sv; "
        f"chparam -set ROWS {rows} -set COLS {cols} pe_array; "
        "hierarchy -check -top pe_array; proc; opt; check -assert; "
        "tee -o stats.json stat -json -width"
    )
    with TemporaryDirectory() as directory:
        work = Path(directory)
        source = ROOT / "src/chipforge/rtl/pe_array.sv"
        (work / source.name).write_bytes(source.read_bytes())
        subprocess.run(["yosys", "-q", "-p", commands], cwd=work, check=True, timeout=120)
        stats = json.loads((work / "stats.json").read_text(encoding="utf-8"))
    cells = stats["modules"]["\\pe_array"]["num_cells_by_type"]
    pes = rows * cols
    expected = {
        "$mul_16": pes,
        "$add_32": pes,
        "$sdffe_32": pes,
        "$sdffe_8": 2 * pes - rows - cols,
    }
    if cells != expected:
        raise ValueError(f"{rows}x{cols}: expected {expected}, got {cells}")
    return {
        "rows": rows,
        "cols": cols,
        "yosys": stats["creator"],
        "generic_cells": cells,
        "register_bits": 32 * cells["$sdffe_32"] + 8 * cells["$sdffe_8"],
    }


def main() -> None:
    results = [estimate(r, c) for r in ARRAY_SIZES for c in ARRAY_SIZES]
    output = ROOT / "artifacts/synthesis/pe_array.json"
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(results, indent=2) + "\n", encoding="utf-8")
    print(f"{len(results)} generic PE array estimates verified in {output}")


if __name__ == "__main__":
    main()
