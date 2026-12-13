$ErrorActionPreference = "Stop"
$triple = ((rustc -vV | Select-String '^host: ').Line -split ' ')[1]
& .venv/Scripts/python -m PyInstaller --clean --onefile --noconfirm --paths src --distpath desktop/binaries --specpath desktop --name "engine-$triple" desktop/engine.py
if ($LASTEXITCODE) { exit $LASTEXITCODE }
npm.cmd --prefix site run desktop
if ($LASTEXITCODE) { exit $LASTEXITCODE }
Set-Location desktop
& ../site/node_modules/.bin/tauri.cmd build --bundles nsis
exit $LASTEXITCODE
