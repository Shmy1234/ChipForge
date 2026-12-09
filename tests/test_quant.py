import pytest
from hypothesis import given
from hypothesis import strategies as st

from chipforge.errors import QuantizationError
from chipforge.quant import INT8_MAX, INT8_MIN, clamp_int8, requantize


def test_clamp_limits() -> None:
    assert clamp_int8(500) == INT8_MAX
    assert clamp_int8(-500) == INT8_MIN
    assert clamp_int8(7) == 7


def test_rounds_half_up() -> None:
    assert requantize(acc=3, multiplier=1, shift=1, relu=False) == 2
    assert requantize(acc=-3, multiplier=1, shift=1, relu=False) == -1


def test_negative_floor_semantics() -> None:
    assert requantize(acc=-1, multiplier=1, shift=1, relu=False) == 0
    assert requantize(acc=-2, multiplier=1, shift=2, relu=False) == 0
    assert requantize(acc=-3, multiplier=1, shift=2, relu=False) == -1


def test_saturates() -> None:
    assert requantize(acc=2**30, multiplier=2**30, shift=10, relu=False) == INT8_MAX
    assert requantize(acc=-(2**30), multiplier=2**30, shift=10, relu=False) == INT8_MIN


def test_relu_zeroes_negative() -> None:
    assert requantize(acc=-100, multiplier=1, shift=1, relu=True) == 0
    assert requantize(acc=100, multiplier=1, shift=1, relu=True) == 50


@pytest.mark.parametrize("shift", [0, 63, -1])
def test_rejects_bad_shift(shift: int) -> None:
    with pytest.raises(QuantizationError):
        requantize(acc=1, multiplier=1, shift=shift, relu=False)


def test_rejects_bad_multiplier() -> None:
    with pytest.raises(QuantizationError):
        requantize(acc=1, multiplier=2**31, shift=4, relu=False)


@given(
    acc=st.integers(-(2**31), 2**31 - 1),
    multiplier=st.integers(0, 2**31 - 1),
    shift=st.integers(1, 62),
    relu=st.booleans(),
)
def test_output_is_int8(acc: int, multiplier: int, shift: int, relu: bool) -> None:
    out = requantize(acc=acc, multiplier=multiplier, shift=shift, relu=relu)
    assert INT8_MIN <= out <= INT8_MAX
    assert not relu or out >= 0
