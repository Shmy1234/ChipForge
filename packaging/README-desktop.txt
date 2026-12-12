ChipForge portable desktop build (Windows x64)
================================================

Unzip anywhere. No installer, no admin rights, no network access needed.

Desktop workbench
  Double-click "ChipForge Desktop.cmd", or run:  chipforge.exe desktop
  The buttons run the design report, the C reference check and the RTL check.
  Output goes to .\artifacts under the current folder.

Command line
  chipforge.exe report                     simulated design-space report (report.json)
  chipforge.exe vectors                    write requantization boundary vectors
  chipforge.exe c-check --cc "zig cc"      C reference vs Python reference (bit-exact)
  chipforge.exe rtl-check                  RTL simulation vs Python reference (bit-exact)

External tools (not bundled)
  The report needs nothing extra. The checks need a C compiler and a Verilog simulator.
  If one is missing, the check exits with code 3 and names the missing tool.

  C compiler: any C99 compiler. Example with zig 0.13:
      chipforge.exe c-check --cc "C:\tools\zig\zig.exe cc"
  Verilog simulator: Icarus Verilog 11 or newer (iverilog and vvp).
      Native Windows: install an Icarus Verilog build and add it to PATH, or pass
          --iverilog "C:\iverilog\bin\iverilog.exe" --vvp "C:\iverilog\bin\vvp.exe"
      WSL: this Windows build cannot call Linux binaries directly. Run the Python
          package inside WSL instead (pip install the wheel there, apt install iverilog),
          then run "chipforge rtl-check" in WSL. That is how the RTL results in
          PROGRESS.md were produced.

Exit codes: 0 pass, 2 configuration error, 3 tool missing, 4 mismatch or tool failure.

All results are simulated or modeled. Nothing is measured on silicon.
See LICENSE (Apache-2.0) and NOTICES.txt for third-party components.
