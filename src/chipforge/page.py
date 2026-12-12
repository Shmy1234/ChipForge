import json
from importlib.resources import files
from typing import Any

PLACEHOLDERS = ("/*STYLE*/", "/*REPORT*/", "/*SCRIPT*/")


def asset(name: str) -> str:
    return files("chipforge").joinpath("web", name).read_text(encoding="utf-8")


def embed_json(report: dict[str, Any]) -> str:
    return (
        json.dumps(report, sort_keys=True)
        .replace("<", "\\u003c")
        .replace(">", "\\u003e")
        .replace("&", "\\u0026")
    )


def render_page(report: dict[str, Any]) -> str:
    page = asset("index.html")
    page = page.replace(PLACEHOLDERS[0], asset("style.css"))
    page = page.replace(PLACEHOLDERS[1], embed_json(report))
    script = "\n".join((asset("array.js"), asset("app.js")))
    return page.replace(PLACEHOLDERS[2], script)
