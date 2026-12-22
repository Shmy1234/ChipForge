# ChipForge progress

Issue #20 on `work/20-desktop-selection` keeps the selected design through seed edits, failures and reruns. Clearing results hides evidence and Library actions. A missing design in a partial sweep leaves the controls available with a warning.

[Windows reproduction and package hashes](docs/offline-windows.md) record the reset in the prior Tauri ZIP and the uncaught filesystem error in the stale Tk ZIP. Both rebuilds passed recovery checks for the installed offline workflow. Engine sweeps matched 96 CLI points. Tk retries preserved the blocker and matched CLI report bytes. No installation, sign-in or upload was tested.

[Array validation](docs/array-validation.md) is unchanged. Package comparisons use a shared model. No physical measurements were made. Owner review is next.
