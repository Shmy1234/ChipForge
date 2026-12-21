import json
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

from scripts.array_trace import pack, stimulus, trace

ROOT = Path(__file__).resolve().parents[1]
RTL = ROOT / "src/chipforge/rtl/pe_array.sv"
BENCH = ROOT / "tests/array_trace_tb.sv"
OUT = ROOT / "artifacts/array"
SEEDS = (15, 2026, 65537)


def run(work: Path, *args: str) -> str:
    return subprocess.run(
        args, cwd=work, check=True, timeout=180, stdout=subprocess.PIPE, text=True
    ).stdout


def check(output: str, expected: list[int]) -> None:
    actual = [int(line[4:], 16) for line in output.splitlines() if line.startswith("ACC ")]
    if len(actual) != len(expected):
        raise ValueError(f"edge count {len(actual)}, expected {len(expected)}")
    for edge, (got, want) in enumerate(zip(actual, expected, strict=True), 1):
        if got != want:
            raise ValueError(f"edge {edge}: got {got:x}, expected {want:x}")


def simulate(work: Path, rows: int, cols: int) -> dict[str, int]:
    pins = [p for seed in SEEDS for p in stimulus(rows, cols, seed)]
    name = f"{rows}x{cols}"
    data = "".join(f"{c} {e} {a:x} {b:x}\n" for c, e, a, b in pins)
    (work / "pins.hex").write_text(data)
    (OUT / f"{name}.hex").write_text(data)
    expected = [pack(values, 32) for values in trace(rows, cols, pins)]
    sources = str(RTL), str(BENCH)
    top = "array_trace_tb"
    run(
        work,
        "iverilog",
        "-g2012",
        "-s",
        top,
        f"-P{top}.ROWS={rows}",
        f"-P{top}.COLS={cols}",
        *sources,
    )
    check(run(work, "vvp", "a.out"), expected)
    run(
        work,
        "verilator",
        "--binary",
        "-Wall",
        "--timing",
        "-j",
        "4",
        "--top-module",
        top,
        f"-GROWS={rows}",
        f"-GCOLS={cols}",
        *sources,
    )
    check(run(work, f"./obj_dir/V{top}"), expected)
    return dict(
        rows=rows,
        cols=cols,
        edges=len(pins),
        stalls=pins_count(pins, 0, 0),
        clears=sum(p[0] for p in pins),
    )


def pins_count(pins: list[tuple[int, int, int, int]], clear: int, enable: int) -> int:
    return sum(p[:2] == (clear, enable) for p in pins)


def synthesize() -> dict[str, int]:
    commands = (
        "read_verilog -sv src/chipforge/rtl/pe_array.sv; "
        "synth_xilinx -family xc7 -top pe_array; check -assert; "
        "tee -o artifacts/array/stat.json stat -json"
    )
    (OUT / "yosys.log").write_text(run(ROOT, "yosys", "-Q", "-p", commands))
    stats = json.loads((OUT / "stat.json").read_text())
    cells: dict[str, int] = stats["modules"]["\\pe_array"]["num_cells_by_type"]
    if cells.get("DSP48E1") != 16:
        raise ValueError(f"unexpected DSP mapping: {cells}")
    return cells


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    simulations = []
    for rows, cols in [(4, 4), (2, 4), (4, 2)]:
        with TemporaryDirectory() as directory:
            simulations.append(simulate(Path(directory), rows, cols))
    report = {
        "seeds": SEEDS,
        "verilator": run(ROOT, "verilator", "--version").splitlines()[0],
        "icarus": run(ROOT, "iverilog", "-V").splitlines()[0],
        "both_simulators_passed": simulations,
        "yosys": run(ROOT, "yosys", "-V").strip(),
        "xc7_4x4": synthesize(),
    }
    summary = json.dumps(report, indent=2)
    (OUT / "summary.json").write_text(summary + "\n")
    print(summary)


if __name__ == "__main__":
    main()
