import pytest
from scripts.array_trace import trace
from scripts.validate_array import check


def test_signed_wavefront_stall_and_clear() -> None:
    pins = [
        (1, 0, 0, 0),
        (0, 1, 0x02FF, 0x0380),
        (0, 0, 0xFFFF, 0xFFFF),
        (0, 1, 0x0405, 0x067F),
        (0, 1, 0, 0),
        (1, 1, 1, 1),
        (0, 1, 0, 0),
    ]
    zero = (0, 0, 0, 0)
    assert list(trace(2, 2, pins)) == [
        zero,
        (128, 0, 0, 0),
        (128, 0, 0, 0),
        (763, -6, -512, 6),
        (763, -6, -512, 30),
        zero,
        zero,
    ]


def test_rejects_incomplete_and_incorrect_simulator_output() -> None:

    with pytest.raises(ValueError, match="edge count"):
        check("", [0])
    with pytest.raises(ValueError, match="edge 2"):
        check("ACC 0\nACC 1", [0, 2])
