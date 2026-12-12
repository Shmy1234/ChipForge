from chipforge.arraysim import run_tile
from chipforge.checks import CHECK_KINDS, RTL_BENCHES
from chipforge.vectors import ARRAY_DIM, ArrayTile, array_tiles, format_array_tile


def test_array_tiles_match_arraysim_outputs_and_cycles() -> None:
    tiles = array_tiles(1234)
    assert len(tiles) >= 20
    for tile in tiles:
        acc, cycles = run_tile(tile.a, tile.b, ARRAY_DIM, ARRAY_DIM)
        assert tile.acc == acc
        assert tile.cycles == cycles
        assert len(tile.schedule) == cycles - 1
    assert any(len(t.a) < ARRAY_DIM for t in tiles)
    assert any(all(v == -128 for row in t.a for v in row) for t in tiles)


def test_format_array_tile_layout() -> None:
    tile = array_tiles(1)[0]
    tokens = format_array_tile(tile).split()
    steps = int(tokens[0], 16)
    assert len(tokens) == 1 + steps * 2 * ARRAY_DIM + ARRAY_DIM * ARRAY_DIM + 1
    assert int(tokens[-1], 16) == tile.cycles


def test_array_is_a_check_kind() -> None:
    assert "array" in CHECK_KINDS
    assert RTL_BENCHES["array"] == ("pe_array.sv", "pe_array_tb.sv")
    assert isinstance(array_tiles(2)[0], ArrayTile)
