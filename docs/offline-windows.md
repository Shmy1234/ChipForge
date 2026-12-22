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

## Selection and recovery regression (#20)

A seed edit or submission clears the live sweep. Workbench stays mounted so its Rows, Columns and Scratchpad values survive. An empty sweep hides the panel. A successful response with no points also reports that no configurations are available. If a partial sweep lacks the selected tuple, the selectors remain available with an explicit warning and no evidence or Library action. The web version still selects by workload from the static grid.

Run the site checks and the two extracted packages from an interactive Windows desktop. Use the fresh paths from the build above. To test a known stale package separately, set `$staleZip` to its path and extract it into another fresh directory. Never overwrite a previous build or run the harness against an untrusted archive.

```powershell
npm.cmd --prefix site test
npm.cmd --prefix site run types
$cli = "$lab/installed/Scripts/chipforge.exe"
./packaging/verify_tk.ps1 -Portable "$lab/Portable Tk/chipforge" -Cli $cli
node site/native/verify.mjs "$lab/Tauri package" $cli
Get-FileHash "$lab/Tauri.zip", "$lab/Tauri package/*.exe", "artifacts/release/*.zip", "$lab/packages/*.whl"
if ((Get-FileHash $staleZip).Hash -ne 'BF928FCC9C0C47DEB4FB1F2F31AA88C3A75A0D23A3FE89DC3C845A7978326AE1') { throw 'Unexpected control' }
Expand-Archive $staleZip "$lab/stale Tk"
./packaging/verify_tk.ps1 -Portable "$lab/stale Tk/chipforge" -Cli $cli
```

The last invocation should fail. The Tk probe sends Space to the initially focused report button with a file blocking the report directory. It checks that the visible child windows change from empty state to log, hashes and renames the blocker, then retries in the same window. It checks report bytes, the preserved file and stderr. It does not read the exact Tk label text. The stale ZIP kept the empty state and raised an uncaught FileExistsError (WinError 183) on seed 1234. The prior release and fresh rebuild passed for 1234 and 7. The fresh build also passed `verify_wheel.ps1`, including both missing-tool checks.

The Tauri probe copies both executables to a fresh temporary folder. It checks disabled seed and run controls and absent metrics and Library action during simulation. The old ZIP returned Rows 2 instead of 8 on seed 7. The rebuild retained 8 x 16 / 512 B (259 simulated cycles) through the change and a failed rerun with the copied engine renamed. Restoring it and retrying worked in the same window. A subsequent 4 x 8 / 256 B rerun retained 524 simulated cycles. Both 48-point sweeps and all seven displayed metrics at the checked selections matched the installed CLI. Partial sweeps are covered by a component test since the production engine returns the full grid.

### Local package identities

The paths below are relative to the Windows temporary directory. A denotes `ChipForge 18 Offline` and B denotes `ChipForge 20 Offline A`. The Tk archives all have the name `chipforge-desktop-0.1.0-win64.zip`. These SHA-256 values identify this exercise only. Rebuilding can change archive metadata.

| Package | SHA-256 |
| --- | --- |
| A/fixed Tk, stale | `BF928FCC9C0C47DEB4FB1F2F31AA88C3A75A0D23A3FE89DC3C845A7978326AE1` |
| A/release Tk, prior good | `52C3ADB47E3CAA149AB9C5A82572D60720E2C3C2926473B962B3FFFE301C4669` |
| B/tk build/artifacts/release Tk, rebuilt | `48D64641F231A202093BC652F1C2FFB0C6EBA9B6207AF9C03DE1E6BB6591D7B1` |
| A/fixed/chipforge-0.1.0-py3-none-any.whl | `0E74A2BD92F85580FED9CFDF51FCD021109AA5651932CA652858D3B2EFC49B90` |
| A/Tauri.zip, reset reproduced | `341C0C22E82B46105FDB15480D9EF767813212897D32C1863B89535974405373` |
| B/Tauri.zip, rebuilt | `E239EA1192842E61540C8266FFE035312E0467B936A418393453DB85EF61FA6D` |
| B/new Tauri/chipforge-desktop.exe | `2E1EDA6D0EEC47D7C9BC9A7465153018B74F0265338E29E10723B90FE31D8BCF` |
| engine.exe in both Tauri packages | `F4781D1BE40A33B3D666CFFB10C9488F36AABE8FDB1144F49A940E5738EDD3BC` |

For this run the base was `780e03197baba240f710323de95e9ac060c228cc` plus the desktop and Workbench changes in this PR. The installed CLI came from A/installed wheel. All 27 package files in the wheel matched both that environment and A/final builder byte for byte. The latter ran `packaging/build_desktop.py` from B/tk build with copies of packaging, LICENSE and pyproject.toml. No Python source changed. The Tauri build used a scratch copy of desktop with its Cargo cache and existing frozen engine, `npm.cmd --prefix site run desktop -- --outDir "$lab/desktop/web"`, then the locked offline Tauri build above from that copy. The tests used fresh extractions under B and Windows-only child PATHs. No installer, account connection or upload was exercised.
