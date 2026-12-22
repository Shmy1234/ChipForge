param(
    [Parameter(Mandatory)][string]$Python,
    [Parameter(Mandatory)][string]$Portable
)

$ErrorActionPreference = 'Stop'
$pythonPath = (Resolve-Path $Python).Path
$app = (Resolve-Path $Portable).Path
$work = Join-Path ([IO.Path]::GetTempPath()) ("ChipForge comparison " + [guid]::NewGuid())
$originalPath = $env:Path
$originalPythonPath = $env:PYTHONPATH
New-Item -ItemType Directory $work | Out-Null
Push-Location $work
try {
    $env:Path = "$env:SystemRoot\System32;$env:SystemRoot"
    $env:PYTHONPATH = ''
    $installed = & $pythonPath -I -c 'import chipforge, pathlib, sys; p = pathlib.Path(chipforge.__file__).parent; assert p.is_relative_to(sys.prefix); print(p)'
    if ($LASTEXITCODE) { throw 'Expected ChipForge installed in the virtual environment' }
    $assets = @('py.typed', 'c/cf_ref.h', 'c/cf_ref.c', 'c/cf_check.c',
        'rtl/requant.sv', 'rtl/requant_tb.sv', 'rtl/mac_requant.sv', 'rtl/mac_requant_tb.sv',
        'rtl/pe_array.sv', 'rtl/pe_array_tb.sv')
    foreach ($asset in $assets) {
        $source = (Get-FileHash "$PSScriptRoot/../src/chipforge/$asset").Hash
        foreach ($folder in $installed, "$app/_internal/chipforge") {
            if ((Get-FileHash "$folder/$asset").Hash -ne $source) { throw "Mismatch in $folder/$asset" }
        }
    }
    $cli = Join-Path (Split-Path $pythonPath) chipforge.exe
    foreach ($seed in 1234, 7) {
        & $cli report --seed $seed --out "wheel $seed"
        if ($LASTEXITCODE) { throw "Wheel report failed for $seed" }
        & "$app/chipforge.exe" report --seed $seed --out "portable $seed"
        if ($LASTEXITCODE) { throw "Portable report failed for $seed" }
        $reference = Get-Content "wheel $seed/report.json" -Raw | ConvertFrom-Json
        if ($reference.seed -ne $seed -or $reference.points.Count -ne 48) { throw 'Invalid sweep' }
        if ((Get-FileHash "wheel $seed/report.json").Hash -ne (Get-FileHash "portable $seed/report.json").Hash) {
            throw "Report mismatch for $seed"
        }
    }
    foreach ($exe in $cli, "$app/chipforge.exe") {
        foreach ($check in 'c-check', 'rtl-check') {
            & $exe $check
            if ($LASTEXITCODE -ne 3) { throw "$exe $check expected missing tool" }
        }
    }
    Write-Output "Wheel and portable checks passed in $work"
} finally {
    Pop-Location
    $env:Path = $originalPath
    $env:PYTHONPATH = $originalPythonPath
}
