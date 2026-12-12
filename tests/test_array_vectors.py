from pathlib import Path

from chipforge.arraysim import run_tile
from chipforge.checks import CHECK_KINDS, rtl_compile_args, write_array_tiles, write_check_vectors
from chipforge.vectors import ARRAY_SIZES, array_kinds, array_shape, array_tiles, format_array_tile


def test_array_tiles_match_arraysim_for_every_size() -> None:
    for kind in array_kinds():
        rows, cols = array_shape(kind)
        tiles = array_tiles(1234, rows, cols)
        assert len(tiles) >= 8
        for tile in tiles:
            acc, cycles = run_tile(tile.a, tile.b, rows, cols)
            assert tile.acc == acc
            assert tile.cycles == cycles
            assert len(tile.schedule) == cycles - 1
            assert all(len(a) == rows and len(b) == cols for a, b in tile.schedule)
        assert any(all(v == -128 for row in t.a for v in row) for t in tiles)


def test_every_report_sweep_size_is_checked() -> None:
    assert len(array_kinds()) == len(ARRAY_SIZES) ** 2
    assert {array_shape(k) for k in array_kinds()} >= {(2, 2), (2, 16), (16, 2), (16, 16)}
    assert set(array_kinds()) <= set(CHECK_KINDS)


def test_format_array_tile_layout() -> None:
    tile = array_tiles(1, 2, 8)[0]
    tokens = format_array_tile(tile).split()
    steps = int(tokens[0], 16)
    assert len(tokens) == 1 + steps * (2 + 8) + 2 * 8 + 1
    assert int(tokens[-1], 16) == tile.cycles


def test_rtl_compile_args_set_array_parameters() -> None:
    params, bench = rtl_compile_args("array_8x16")
    assert params == ["-Ppe_array_tb.ROWS=8", "-Ppe_array_tb.COLS=16"]
    assert bench == ("pe_array.sv", "pe_array_tb.sv")
    assert rtl_compile_args("mac")[0] == []


def test_check_vectors_written_per_size(tmp_path: Path) -> None:
    files = write_check_vectors(tmp_path, 3)
    assert set(files) == set(CHECK_KINDS)
    assert all(p.exists() for p in files.values())


def test_checker_counts_unpadded_loads(tmp_path: Path) -> None:

    lines = iter(write_array_tiles(tmp_path, 1, "array_2x8").read_text().splitlines())
    for tile, moved, waits in zip(array_tiles(1, 2, 8)[:3], (80, 80, 2), (10, 10, 1), strict=True):
        assert int(next(lines), 16) == len(tile.schedule)
        for _ in tile.schedule:
            next(lines)
        assert int(next(lines).split()[-1], 16) == tile.cycles
        assert [int(x, 16) for x in next(lines).split()] == [moved, tile.cycles + waits]
