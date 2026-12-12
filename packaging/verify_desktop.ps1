param([string]$Zig)
$ErrorActionPreference = 'Stop'
$archive = Get-Item "$PSScriptRoot/../artifacts/release/chipforge-desktop-*-win64.zip"
$work = Join-Path ([IO.Path]::GetTempPath()) ("ChipForge smoke " + [guid]::NewGuid())
$originalPath = $env:Path
try {
    Expand-Archive -LiteralPath $archive.FullName -DestinationPath $work
    $app = Join-Path $work chipforge
    foreach ($file in 'LICENSE','README.txt','NOTICES.txt','licenses/PYTHON-LICENSE.txt',
        'licenses/TK-LICENSE.txt','ChipForge Desktop.cmd',
        '_internal/chipforge/c/cf_check.c','_internal/chipforge/rtl/pe_array.sv') {
        if (!(Test-Path -LiteralPath (Join-Path $app $file))) { throw "Missing $file" }
    }
    $env:Path = "$env:SystemRoot\System32;$env:SystemRoot"
    $exe = Join-Path $app chipforge.exe
    & $exe report --out "$work/report"
    if ($LASTEXITCODE -ne 0) { throw 'Report failed' }
    if ((Get-Content "$work/report/report.json" -Raw | ConvertFrom-Json).seed -ne 1234) {
        throw 'Unexpected report seed'
    }
    & $exe vectors --out "$work/vectors.hex"
    if ($LASTEXITCODE -ne 0 -or (Get-Content "$work/vectors.hex").Count -ne 484) {
        throw 'Vector export failed'
    }
    foreach ($check in 'c-check','rtl-check') {
        & $exe $check --out "$work/$check"
        if ($LASTEXITCODE -ne 3) { throw "Unexpected missing tool status for $check" }
    }
    if ($Zig) {
        $env:Path += ";" + (Split-Path -Parent $Zig)
        & $exe c-check --cc 'zig cc' --out "$work/c"
        if ($LASTEXITCODE -ne 0) { throw 'C check failed' }
    }
    Get-FileHash -LiteralPath $archive.FullName | Format-List
} finally {
    $env:Path = $originalPath
    if (Test-Path -LiteralPath $work) {
        Remove-Item -LiteralPath $work -Recurse -Force
    }
}
exit 0
