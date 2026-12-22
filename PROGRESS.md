# ChipForge progress

Issue #18 on `work/18-offline-desktop` verifies the installed wheel, Tk ZIP and production Tauri binaries outside the checkout. [Reproduction and evidence](docs/offline-windows.md) cover two seeds, three selections, missing tools and recovery. Tk reports file errors in the window. Editing the Tauri seed clears stale results.

The installed CLI and Tk reports matched byte for byte. Both 48-point engine sweeps and the selected WebView2 metrics matched the CLI. NSIS installation and online services remain untested. Owner review is next.

[Array validation](docs/array-validation.md) remains unchanged. RTL simulation and FPGA mapping provide no physical timing or power measurements.
