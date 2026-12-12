from pathlib import Path

import pytest

from chipforge.checks import (
    CHECK_KINDS,
    CheckResult,
    c_sources,
    run_c_check,
    run_rtl_check,
)
from chipforge.quant import INT8_MAX, INT8_MIN, INT32_MAX, INT32_MIN, requantize
from chipforge.vectors import (
    MAC_LANES,
    MacVector,
    RtlToolMissingError,
    format_mac_vector,
    mac_vectors,
)


def test_mac_vectors_match_reference_and_hit_extremes() -> None:
    vectors = mac_vectors(1234)
    assert len(vectors) >= 100
    for v in vectors:
        assert len(v.a) == len(v.b) == MAC_LANES
        acc = sum(x * y for x, y in zip(v.a, v.b, strict=True)) + v.bias
        assert INT32_MIN <= acc <= INT32_MAX
        assert v.expected == requantize(acc, v.multiplier, v.shift, v.relu)
    assert {INT8_MIN, INT8_MAX, 0} <= {v.expected for v in vectors}
    assert any(all(x == INT8_MIN for x in v.a + v.b) for v in vectors)
    assert any(v.bias in (INT32_MIN, INT32_MAX - MAC_LANES * 128 * 128) for v in vectors)


def test_mac_vectors_are_seeded() -> None:
    assert mac_vectors(3) == mac_vectors(3)
    assert mac_vectors(3) != mac_vectors(4)


def test_format_mac_vector() -> None:
    v = MacVector(a=(-1,) * 8, b=(2,) * 8, bias=-5, multiplier=1, shift=1, relu=False, expected=-10)
    assert format_mac_vector(v) == " ".join(["ff"] * 8 + ["02"] * 8) + " fffffffb 00000001 01 0 f6"


def test_sources_are_packaged() -> None:
    assert [p.name for p in c_sources()] == ["cf_ref.c", "cf_check.c"]
    assert all(p.exists() for p in c_sources())
    assert (c_sources()[0].parent / "cf_ref.h").exists()


def test_check_result_passes_only_when_clean() -> None:
    assert CheckResult("c", "mac", 5, 0).passed
    assert not CheckResult("c", "mac", 5, 1).passed
    assert not CheckResult("c", "mac", 0, 0).passed
    assert CHECK_KINDS[:2] == ("requant", "mac")
    assert len(CHECK_KINDS) == 18


def test_missing_compiler_and_simulator_raise(tmp_path: Path) -> None:
    with pytest.raises(RtlToolMissingError, match="compiler not found"):
        run_c_check(tmp_path, 1, "no-such-cc")
    with pytest.raises(RtlToolMissingError, match="simulator not found"):
        run_rtl_check(tmp_path, 1, "no-such-iverilog", "no-such-vvp")
