param(
    [Parameter(Mandatory)][string]$Portable,
    [Parameter(Mandatory)][string]$Cli
)

$ErrorActionPreference = 'Stop'
$app = (Resolve-Path "$Portable/chipforge.exe").Path
$reference = (Resolve-Path $Cli).Path
$work = Join-Path ([IO.Path]::GetTempPath()) ("ChipForge blocked output " + [guid]::NewGuid())
New-Item -ItemType Directory $work | Out-Null
Write-Output "Tk recovery evidence in $work"

if (-not ('TkProbe' -as [type])) {
    Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;

public static class TkProbe {
    delegate bool Visit(IntPtr window, IntPtr data);
    [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr root, Visit visit, IntPtr data);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr window, uint msg, int key, uint flags);

    public static List<IntPtr> Visible(IntPtr root) {
        var result = new List<IntPtr>();
        EnumChildWindows(root, (window, data) => {
            if (IsWindowVisible(window)) result.Add(window);
            return true;
        }, IntPtr.Zero);
        return result;
    }

    public static void RunReport(IntPtr root) {
        if (!PostMessage(root, 256, 32, 0x390001) || !PostMessage(root, 257, 32, 0xc0390001))
            throw new InvalidOperationException("Cannot send Space to the workbench");
    }
}
'@
}

function Wait-Workbench([scriptblock]$Ready, [string]$Failure) {
    $timer = [Diagnostics.Stopwatch]::StartNew()
    do {
        $process.Refresh()
        if ($process.HasExited) { throw "Workbench exited with $($process.ExitCode)" }
        if (& $Ready) { return }
        Start-Sleep -Milliseconds 150
    } while ($timer.Elapsed.TotalSeconds -lt 60)
    throw $Failure
}

function Start-Workbench([int]$Seed, [string]$Out) {
    $start = New-Object Diagnostics.ProcessStartInfo
    $start.FileName = $app
    $start.Arguments = "desktop --seed $Seed --out `"$out`""
    $start.WorkingDirectory = $work
    $start.UseShellExecute = $false
    $start.CreateNoWindow = $true
    $start.RedirectStandardError = $true
    return [Diagnostics.Process]::Start($start)
}

function Test-BlockedReport([int]$Seed) {
    $out = "$work/Tk $Seed"
    New-Item -ItemType Directory $out | Out-Null
    Set-Content -LiteralPath "$out/report" -Value "Keep this file $Seed"
    $original = (Get-FileHash "$out/report").Hash
    $process = Start-Workbench $Seed $out
    $errors = $process.StandardError.ReadToEndAsync()
    try {
        Wait-Workbench { $process.MainWindowTitle -like "*workbench (seed $Seed)*" } 'No Tk window'
        $window = $process.MainWindowHandle
        Wait-Workbench { [TkProbe]::Visible($window).Count -ge 8 } 'Missing Tk controls'
        $before = [TkProbe]::Visible($window)
        [TkProbe]::RunReport($window)
        Wait-Workbench {
            $after = [TkProbe]::Visible($window)
            ($after | Where-Object { $_ -notin $before }) -and ($before | Where-Object { $_ -notin $after })
        } 'Blocked report did not replace the empty state with the log'
        if ((Get-FileHash "$out/report").Hash -ne $original) { throw 'Blocker changed' }
        Move-Item -LiteralPath "$out/report" -Destination "$out/preserved"
        [TkProbe]::RunReport($window)
        Wait-Workbench {
            (Test-Path "$out/report/report.json") -and
            (Get-FileHash "$out/report/report.json").Hash -eq $expected
        } 'Same-window retry did not match CLI'
        if ((Get-FileHash "$out/preserved").Hash -ne $original) { throw 'Lost blocker' }
    } finally {
        if (!$process.HasExited) {
            $null = $process.CloseMainWindow()
            if (!$process.WaitForExit(5000)) { $process.Kill() }
        }
        $errors.Result | Set-Content "$out/stderr.txt"
    }
    if ($errors.Result -or $process.ExitCode) { throw "Tk failure in $out" }
    Write-Output "Seed $Seed preserved blocker and matched CLI on retry"
}

$originalPath = $env:Path
$originalPythonPath = $env:PYTHONPATH
Push-Location $work
try {
    $env:Path = "$env:SystemRoot\System32;$env:SystemRoot"
    $env:PYTHONPATH = ''
    foreach ($seed in 1234, 7) {
        & $reference report --seed $seed --out "wheel $seed"
        if ($LASTEXITCODE) { throw "CLI failed for $seed" }
        $expected = (Get-FileHash "$work/wheel $seed/report.json").Hash
        Test-BlockedReport $seed
    }
} finally {
    Pop-Location
    $env:Path = $originalPath
    $env:PYTHONPATH = $originalPythonPath
}
