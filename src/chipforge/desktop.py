import argparse
import tkinter as tk
from collections.abc import Callable
from functools import partial
from pathlib import Path
from tkinter import ttk

from chipforge.errors import ChipForgeError
from chipforge.workflow import run_check, write_report

Action = Callable[[], tuple[int, list[str]]]


def report_action(out: Path, seed: int) -> tuple[int, list[str]]:
    try:
        return 0, write_report(out, seed)
    except ChipForgeError as exc:
        return 2, [f"chipforge: {exc}"]


def build_actions(out: Path, seed: int, tools: argparse.Namespace) -> dict[str, Action]:
    return {
        "Run design report (simulated)": partial(report_action, out / "report", seed),
        "Run C reference check": partial(run_check, "c", out / "c", seed, tools),
        "Run RTL check (simulated)": partial(run_check, "rtl", out / "rtl", seed, tools),
    }


def describe(name: str, code: int, lines: list[str]) -> str:
    status = "ok" if code == 0 else f"exit {code}"
    return f"== {name}: {status}\n" + "\n".join(lines) + "\n"


class Workbench:
    def __init__(self, root: tk.Tk, actions: dict[str, Action], seed: int) -> None:
        self.root = root
        root.title(f"ChipForge workbench (seed {seed})")
        frame = ttk.Frame(root, padding=8)
        frame.pack(fill="both", expand=True)
        self.buttons = []
        for name, action in actions.items():
            button = ttk.Button(frame, text=name, command=partial(self.run, name, action))
            button.pack(fill="x", pady=2)
            self.buttons.append(button)
        self.status = ttk.Label(frame, text="Ready", relief="sunken", anchor="w")
        self.status.pack(fill="x", pady=4)
        self.log = tk.Text(frame, height=20, width=90, wrap="word")
        self.log.pack(fill="both", expand=True)
        self.log.configure(state="disabled")
        if self.buttons:
            self.buttons[0].focus_set()

    def run(self, name: str, action: Action) -> str:
        self.status.configure(text=f"Running: {name}")
        self.root.update_idletasks()
        code, lines = action()
        text = describe(name, code, lines)
        self.log.configure(state="normal")
        self.log.insert("end", text)
        self.log.see("end")
        self.log.configure(state="disabled")
        self.status.configure(text=f"{name}: {'ok' if code == 0 else f'failed (exit {code})'}")
        return text


def launch(out: Path, seed: int, tools: argparse.Namespace) -> int:
    root = tk.Tk()
    Workbench(root, build_actions(out, seed, tools), seed)
    root.mainloop()
    return 0
