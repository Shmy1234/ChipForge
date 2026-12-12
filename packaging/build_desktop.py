import shutil
import subprocess
import sys
import tomllib
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / "artifacts" / "pyinstaller"
RELEASE = ROOT / "artifacts" / "release"
HERE = Path(__file__).resolve().parent


def version() -> str:
    with (ROOT / "pyproject.toml").open("rb") as handle:
        return str(tomllib.load(handle)["project"]["version"])


def freeze() -> Path:
    shutil.rmtree(BUILD, ignore_errors=True)
    subprocess.run(
        [
            sys.executable,
            "-m",
            "PyInstaller",
            "--noconfirm",
            "--clean",
            "--onedir",
            "--name",
            "chipforge",
            "--collect-data",
            "chipforge",
            "--hidden-import",
            "chipforge.desktop",
            "--distpath",
            str(BUILD / "dist"),
            "--workpath",
            str(BUILD / "work"),
            "--specpath",
            str(BUILD),
            str(HERE / "chipforge_entry.py"),
        ],
        check=True,
    )
    return BUILD / "dist" / "chipforge"


def tcl_licenses(target: Path) -> None:
    base = Path(sys.base_prefix) / "tcl"
    for name, pattern in (
        ("TCL-LICENSE.txt", "tcl8*/license.terms"),
        ("TK-LICENSE.txt", "tk8*/license.terms"),
    ):
        found = sorted(base.glob(pattern))
        if found:
            shutil.copy(found[0], target / name)


def add_documents(app: Path) -> None:
    shutil.copy(ROOT / "LICENSE", app / "LICENSE")
    shutil.copy(HERE / "README-desktop.txt", app / "README.txt")
    shutil.copy(HERE / "NOTICES.txt", app / "NOTICES.txt")
    licenses = app / "licenses"
    licenses.mkdir(exist_ok=True)
    shutil.copy(Path(sys.base_prefix) / "LICENSE.txt", licenses / "PYTHON-LICENSE.txt")
    tcl_licenses(licenses)
    (app / "ChipForge Desktop.cmd").write_text(
        '@echo off\r\ncd /d "%~dp0"\r\n"%~dp0chipforge.exe" desktop %*\r\n',
        encoding="ascii",
        newline="",
    )


def archive(app: Path) -> Path:
    RELEASE.mkdir(parents=True, exist_ok=True)
    target = RELEASE / f"chipforge-desktop-{version()}-win64.zip"
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as bundle:
        for path in sorted(app.rglob("*")):
            if path.is_file():
                bundle.write(path, Path("chipforge") / path.relative_to(app))
    return target


def main() -> int:
    app = freeze()
    add_documents(app)
    print(archive(app))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
