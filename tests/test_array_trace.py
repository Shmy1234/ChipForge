import pytest
from scripts.array_trace import stimulus, trace
from scripts.validate_array import check


@pytest.mark.parametrize(("rows", "cols"), [(4, 4), (2, 4), (4, 2)])
def test_stimulus_probes_both_forwarding_paths_after_clear(rows: int, cols: int) -> None:
    pins = list(stimulus(rows, cols, 15))
    assert pins[3][:2] == (1, 1)
    assert pins[4] == (0, 1, int("03" * rows, 16), int("05" * cols, 16))
    assert pins[5 : 4 + rows + cols] == [(0, 1, 0, 0)] * (rows + cols - 1)
    assert pins[4 + rows + cols][0] == 1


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
