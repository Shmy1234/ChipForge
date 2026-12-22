# Offline Windows exploration

Use a writable path with spaces outside the checkout. No site, sign-in, device code or upload is needed. The installed CLI requires Python. The portable Tk ZIP carries Python and Tcl/Tk. Tauri needs the WebView2 runtime and its sibling `engine.exe`. Neither desktop package supplies a C compiler, Icarus or an FPGA toolchain.

## Reproduce the packages

From PowerShell at a clean checkout, use x64 Python 3.11 with Tk, Node and npm, the Rust MSVC toolchain, Visual Studio C++ Build Tools and the Windows SDK. The commands assume populated npm and Cargo caches and a local wheelhouse containing setuptools, wheel, PyInstaller and their dependencies. Set `$wheelhouse` to that directory. Use a fresh working directory for build outputs.

```powershell
$lab = Join-Path $env:TEMP ("ChipForge offline " + [guid]::NewGuid())
$env:PIP_NO_INDEX = '1'
$env:CARGO_NET_OFFLINE = 'true'
py -3.11 -m venv "$lab/builder" "$lab/installed"
$py = "$lab/builder/Scripts/python.exe"
& $py -m pip install --find-links $wheelhouse 'setuptools>=68' wheel pyinstaller
& $py -m pip wheel --no-build-isolation . -w "$lab/packages"
& $py -m pip install --find-links "$lab/packages" chipforge
& "$lab/installed/Scripts/python.exe" -m pip install --find-links "$lab/packages" chipforge
& $py packaging/build_desktop.py
Expand-Archive (Get-Item artifacts/release/chipforge-desktop-*-win64.zip).FullName "$lab/Portable Tk"
./packaging/verify_wheel.ps1 -Python "$lab/installed/Scripts/python.exe" -Portable "$lab/Portable Tk/chipforge"
```

The comparison runs from a fresh temporary directory with a Windows-only PATH. It checks the installed package location and hashes the type marker, three C files and six RTL files against the checkout. It retains both sets of reports and expects exit 3 from both missing-tool commands. The original ZIP smoke check remains available in `packaging/verify_desktop.ps1`.

```powershell
$triple = ((rustc -vV | Select-String '^host: ').Line -split ' ')[1]
& $py -m PyInstaller --onefile --paths src --distpath desktop/binaries --specpath desktop --name "engine-$triple" desktop/engine.py
npm.cmd --prefix site ci --offline --no-audit --no-fund
npm.cmd --prefix site run desktop
Push-Location desktop
& ../site/node_modules/.bin/tauri.cmd build --no-bundle -- --locked --offline
Pop-Location
Compress-Archive desktop/target/release/chipforge-desktop.exe,desktop/target/release/engine.exe "$lab/Tauri.zip"
Expand-Archive "$lab/Tauri.zip" "$lab/Tauri package"
node site/native/verify.mjs "$lab/Tauri package" "$lab/installed/Scripts/chipforge.exe"
```

The Tauri CLI can reformat two dependency entries with empty feature lists. No dependency change is needed. The local ZIP stages the production executable with its frozen sidecar. This procedure exercises the binaries without running the NSIS installer. The test uses the existing Playwright dependency and a fresh WebView2 profile with a temporary loopback debugging port. It checks every point against the CLI before driving the packaged UI. The app, engine and CLI children receive only Windows directories on PATH. Keep the temporary output and profile local.

## Check the controls

1. Launch `chipforge.exe desktop --seed 1234 --out "Tk run"` from the extracted Tk folder with PATH limited to Windows and System32. Press Space on the first button. Compare `Tk run/report/report.json` with the wheel report for that seed using `Get-FileHash`. Tab and press Space on each check button. With no compiler or simulator each should show exit 3. Tab back and run the report again. Repeat with seed 7 and a fresh directory. An existing file in place of the report directory should produce exit 2 in the log. Preserve it under another name and retry in the same window.
2. In Tauri choose **Run locally** with seed 1234. Change Rows, Columns and Scratchpad. Clearing or editing the seed should hide the previous result and its Library button. Empty, negative, fractional and above-uint32 values should block submission. Enter 7, rerun and select another configuration. Leave account controls untouched.

## Evidence and limits

Windows x64 build 26300, Python 3.11.9, PyInstaller 6.22.3, Node 26.13.1, Rust 1.100.1 and WebView2 159. The Tk button runs and retries matched the installed CLI report bytes for each seed. The portable CLI exported 484 vectors. Each engine sweep matched all 48 CLI points. In the production WebView2 window, all seven displayed metrics matched at the three selections below. Clearing the seed or entering -1, 1.5 or 4294967296 hid stale results and blocked submission. Seed 7 succeeded in the same window. The default workload has dimensions 16, 24 and 10 with batch 8. The seed affects the synthetic fixture and calibration split. Changing the seed alone need not change simulated cycles.

| Seed | Rows x columns | Scratchpad bytes | Simulated cycles |
| --- | --- | --- | --- |
| 1234 | 2 x 2 | 128 | 2076 |
| 1234 | 8 x 16 | 512 | 259 |
| 7 | 4 x 8 | 256 | 524 |

This is shared-model parity. The displayed energy and area are estimates. [Separate hardware evidence](array-validation.md) covers RTL simulation, schedule comparison and FPGA synthesis. No physical timing, power, placement or board result follows from these checks. NSIS installation, signing, online features and other platforms were outside this exercise.
