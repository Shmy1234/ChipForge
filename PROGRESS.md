# ChipForge progress

Issue #15 on `work/15-array-validation` adds independent edge checks, Xilinx 7-series mapping and SCALE-Sim schedule comparison. The synthesizable array is unchanged. Both simulators matched 605 edges each. See [reproduction and limitations](docs/array-validation.md).

Issue #17 replaces the first zero drain after simultaneous clear and enable with nonzero operands. Icarus detected each retained forwarding register at edge 5 on all three shapes. The trace lengths are unchanged.

The hardware workflow retains the 16-shape sweep and desktop packaging. Owner review with the protected-change label is next. Physical timing, power and pin fit remain unverified.
