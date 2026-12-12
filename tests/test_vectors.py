from pathlib import Path

import pytest

from chipforge.checks import package_files, parse_result, run_rtl_check
from chipforge.quant import INT8_MAX, INT8_MIN, INT32_MAX, INT32_MIN, requantize
from chipforge.vectors import RtlToolMissingError, Vector, boundary_vectors, format_vector


def test_vectors_match_reference_and_cover_boundaries() -> None:
    vectors = boundary_vectors(1234)
    assert len(vectors) >= 200
    for v in vectors:
        assert v.expected == requantize(v.acc, v.multiplier, v.shift, v.relu)
    expected = {v.expected for v in vectors}
    assert {INT8_MIN, INT8_MAX, 0, -1, 1} <= expected
    accs = {v.acc for v in vectors}
    assert {INT32_MIN, INT32_MAX} <= accs
    halves = [v for v in vectors if (v.acc * v.multiplier) % (1 << v.shift) == 1 << (v.shift - 1)]
    assert any(v.acc < 0 for v in halves)
    assert any(v.acc > 0 for v in halves)


def test_vectors_are_deterministic_per_seed() -> None:
    assert boundary_vectors(7) == boundary_vectors(7)
    assert boundary_vectors(7) != boundary_vectors(8)


def test_format_vector_uses_twos_complement_hex() -> None:
    line = format_vector(Vector(acc=-1, multiplier=3, shift=1, relu=True, expected=-2))
    assert line == "ffffffff 00000003 01 1 fe"


def test_parse_result() -> None:
    assert parse_result("x\nRESULT total=5 mismatches=0\n") == (5, 0)
    with pytest.raises(ValueError, match="no RESULT"):
        parse_result("garbage")


def test_rtl_sources_are_packaged() -> None:
    for source in package_files("rtl", ("requant.sv", "requant_tb.sv", "mac_requant.sv")):
        assert source.exists()
        assert source.suffix == ".sv"


def test_missing_simulator_is_reported(tmp_path: Path) -> None:
    with pytest.raises(RtlToolMissingError, match="simulator"):
        run_rtl_check(tmp_path, 1, str(tmp_path / "nope"), str(tmp_path / "nope"))


def test_bounds_are_int32() -> None:
    for v in boundary_vectors(1):
        assert INT32_MIN <= v.acc <= INT32_MAX
        assert 0 <= v.multiplier <= INT32_MAX
