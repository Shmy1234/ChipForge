from hypothesis import given
from hypothesis import strategies as st

from chipforge.pareto import dominates, pareto_indices


def test_dominates_requires_strict_improvement() -> None:
    assert dominates((1.0, 1.0), (2.0, 2.0))
    assert dominates((1.0, 2.0), (2.0, 2.0))
    assert not dominates((1.0, 1.0), (1.0, 1.0))
    assert not dominates((1.0, 3.0), (2.0, 2.0))


def test_front_of_small_set() -> None:
    points = [(1.0, 5.0), (2.0, 2.0), (3.0, 3.0), (5.0, 1.0), (2.0, 2.0)]
    assert pareto_indices(points) == [0, 1, 3, 4]


def test_empty_front() -> None:
    assert pareto_indices([]) == []


@given(
    st.lists(
        st.tuples(st.integers(0, 20), st.integers(0, 20), st.integers(0, 20)),
        min_size=1,
        max_size=25,
    )
)
def test_front_members_are_undominated_and_cover_the_rest(raw: list[tuple[int, int, int]]) -> None:
    points = [tuple(float(v) for v in p) for p in raw]
    front = set(pareto_indices(points))
    assert front
    for i, p in enumerate(points):
        dominated = any(dominates(q, p) for q in points)
        assert (i in front) == (not dominated)


def test_single_point_is_always_on_front() -> None:
    assert pareto_indices([(42.0, 100.0, 5.0)]) == [0]


def test_identical_points_all_remain_on_front() -> None:
    points = [(5.0, 5.0, 5.0), (5.0, 5.0, 5.0), (6.0, 5.0, 5.0)]
    assert pareto_indices(points) == [0, 1]


def test_pareto_invariant_under_positive_scaling() -> None:
    points = [(10.0, 4.0, 100.0), (5.0, 8.0, 120.0), (12.0, 9.0, 150.0), (7.0, 6.0, 80.0)]
    scaled = [(a * 3.5, b * 0.25, c * 10.0) for a, b, c in points]
    assert pareto_indices(points) == pareto_indices(scaled)


def test_pareto_handles_negative_and_zero_objectives() -> None:
    points = [(0.0, 0.0), (-2.0, 1.0), (-1.0, 2.0), (1.0, -1.0)]
    assert pareto_indices(points) == [0, 1, 3]
