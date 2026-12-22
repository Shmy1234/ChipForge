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


PALETTE = {
    "background": "#EAECE9",
    "text": "#252B2A",
    "secondary": "#5D6765",
    "accent": "#BD541F",
    "accent_text": "#FFFFFF",
    "surface": "#F7F8F5",
    "divider": "#CED3CE",
}
EMPTY_STATE = (
    "No results yet.\n\n"
    "Choose Run design report (simulated) to sweep the simulated configurations "
    "and write report.json. The C and RTL checks need their external tools."
)


def apply_theme(root: tk.Tk) -> None:
    colors = PALETTE
    style = ttk.Style(root)
    style.theme_use("clam")
    root.configure(background=colors["background"])
    font = ("Segoe UI", 10)
    style.configure(".", background=colors["background"], foreground=colors["text"], font=font)
    style.configure("TFrame", background=colors["background"])
    style.configure("Surface.TFrame", background=colors["surface"])
    style.configure("TLabel", background=colors["background"], foreground=colors["text"])
    style.configure("Status.TLabel", foreground=colors["secondary"], padding=(0, 6, 0, 0))
    style.configure(
        "Empty.TLabel",
        background=colors["surface"],
        foreground=colors["secondary"],
        font=("Segoe UI", 11),
        padding=24,
        wraplength=520,
    )
    style.configure("TSeparator", background=colors["divider"])
    style.configure(
        "TButton",
        background=colors["surface"],
        foreground=colors["text"],
        bordercolor=colors["divider"],
        lightcolor=colors["surface"],
        darkcolor=colors["surface"],
        focuscolor=colors["accent"],
        padding=(12, 6),
    )
    style.map("TButton", background=[("active", colors["divider"])])
    style.configure(
        "Accent.TButton",
        background=colors["accent"],
        foreground=colors["accent_text"],
        bordercolor=colors["accent"],
        lightcolor=colors["accent"],
        darkcolor=colors["accent"],
    )
    style.map("Accent.TButton", background=[("active", "#9E4417")])


class Workbench:
    def __init__(self, root: tk.Tk, actions: dict[str, Action], seed: int) -> None:
        self.root = root
        root.title(f"ChipForge workbench (seed {seed})")
        root.minsize(640, 420)
        root.geometry("820x520")
        apply_theme(root)
        frame = ttk.Frame(root, padding=16)
        frame.pack(fill="both", expand=True)
        bar = ttk.Frame(frame)
        bar.pack(fill="x")
        self.buttons = []
        for index, (name, action) in enumerate(actions.items()):
            style = "Accent.TButton" if index == 0 else "TButton"
            button = ttk.Button(
                bar, text=name, style=style, command=partial(self.run, name, action)
            )
            button.pack(side="left", padx=(0, 8))
            self.buttons.append(button)
        ttk.Separator(frame).pack(fill="x", pady=12)
        self.status = ttk.Label(frame, text="Ready", style="Status.TLabel", anchor="w")
        self.status.pack(side="bottom", fill="x")
        body = ttk.Frame(frame, style="Surface.TFrame")
        body.pack(fill="both", expand=True)
        self.empty = ttk.Label(
            body, text=EMPTY_STATE, style="Empty.TLabel", anchor="nw", justify="left"
        )
        self.empty.pack(fill="both", expand=True)
        self.log = tk.Text(
            body,
            height=20,
            width=90,
            wrap="word",
            font=("Consolas", 10),
            background=PALETTE["surface"],
            foreground=PALETTE["text"],
            relief="flat",
            borderwidth=0,
            padx=12,
            pady=10,
            highlightthickness=0,
        )
        self.log.configure(state="disabled")
        if self.buttons:
            self.buttons[0].focus_set()

    def run(self, name: str, action: Action) -> str:
        self.status.configure(text=f"Running: {name}")
        self.root.update_idletasks()
        try:
            code, lines = action()
        except OSError as exc:
            code, lines = 2, [f"chipforge: {exc.strerror} ({exc.filename or name})"]
        if self.empty.winfo_manager():
            self.empty.pack_forget()
            self.log.pack(fill="both", expand=True)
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
