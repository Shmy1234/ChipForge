# ChipForge progress

25 December 2026: the [architecture](docs/architecture.md) described the CLI, report, C reference and RTL as proposals. It now matches the code, workflow and results. No code change.

Issue #22 documents the edge-5 regression, the limits of the [independent checks](docs/array-validation.md) and the [offline Windows retry](docs/offline-windows.md). The [reproduction guide](docs/reproduction.md) retains the synthetic workloads, CPU checks and build instructions.

A clean Python 3.11 install produced 48 configurations and 17 front points at seed 1234. The unaligned workload reached 1.03% maximum held-out error. The desktop and CLI share the report model. Hardware and packaged UI observations come from the existing records. No physical measurements were made.
