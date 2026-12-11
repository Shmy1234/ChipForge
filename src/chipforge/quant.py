from chipforge.errors import QuantizationError

INT8_MIN = -128
INT8_MAX = 127
INT32_MIN = -(2**31)
INT32_MAX = 2**31 - 1
MAX_SHIFT = 62


def clamp_int8(value: int) -> int:
    return max(INT8_MIN, min(INT8_MAX, value))


def requantize(acc: int, multiplier: int, shift: int, relu: bool) -> int:
    if not 1 <= shift <= MAX_SHIFT:
        raise QuantizationError(f"shift {shift} outside 1..{MAX_SHIFT}")
    if not 0 <= multiplier <= INT32_MAX:
        raise QuantizationError(f"multiplier {multiplier} outside 0..{INT32_MAX}")
    scaled = (acc * multiplier + (1 << (shift - 1))) >> shift
    clamped = clamp_int8(scaled)
    return max(0, clamped) if relu else clamped
