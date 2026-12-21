# ChipForge progress

Issue #15 on `work/15-array-validation` adds independent edge checks, Xilinx 7-series mapping and SCALE-Sim schedule comparison. The synthesizable array is unchanged. Both simulators matched 605 edges each. See [reproduction and limitations](docs/array-validation.md).

The hardware workflow retains the 16-shape sweep and desktop packaging. Owner review with the protected-change label is next. Physical timing, power and pin fit remain unverified.
