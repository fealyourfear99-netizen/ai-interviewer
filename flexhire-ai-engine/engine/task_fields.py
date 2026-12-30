"""Only built-in field types can be used for recruiter-defined workspaces."""
import json
import re
from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field
from typing import Literal


class Part(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    label: str = Field(min_length=1, max_length=90, pattern=r"^[^\r\n]+$")
    kind: Literal["short", "long", "number", "choice"]
    options: list[str] = Field(default_factory=list, max_length=8)


EMAIL = [Part(label="Subject", kind="short"), Part(label="Message", kind="long")]


def reject(message):
    raise HTTPException(422, message)


def validate(q):
    if q.mode == "roleplay" and not q.reply.strip():
        reject("Add the second line of dialogue before publishing.")
    if q.mode == "repo":
        for path in q.files:
            if (path.startswith("/") or "\\" in path or not path.isprintable() or
                    any(p in ("", ".", "..", "__proto__", "constructor", "prototype") for p in path.split("/"))):
                reject("Use relative filenames within the exercise.")
    if q.mode != "custom":
        return
    if not q.parts or len({p.label.casefold() for p in q.parts}) != len(q.parts):
        reject("Add distinct labels for each answer field.")
    for part in q.parts:
        if part.kind == "choice":
            options = {x.casefold() for x in part.options}
            if (len(options) < 2 or len(options) != len(part.options) or
                    any(not x or not x.isprintable() or len(x) > 100 for x in options)):
                reject("Provide 2–8 different choices.")
        elif part.options:
            reject("Only choice fields can include options.")


def fields(q):
    return EMAIL if q.mode == "email" else q.parts


def answer_text(source, raw, partial=False):
    if not raw:
        return ""
    try:
        values = json.loads(raw)
    except (ValueError, RecursionError):
        reject("Use the fields provided for this task.")
    parts = fields(source)
    if not isinstance(values, list) or len(values) != len(parts):
        reject("Check the number of answers.")
    lines = []
    for part, value in zip(parts, values):
        if not isinstance(value, str):
            reject("Enter text in each field.")
        value = value.strip()
        if not value and partial:
            continue
        if (not value or len(value) > (6000 if part.kind == "long" else 200)
                or (part.kind != "long" and not value.isprintable())):
            reject("Check the value for " + part.label)
        if part.kind == "choice" and value not in part.options:
            reject("Choose an available option.")
        if part.kind == "number" and not re.fullmatch(r"-?[0-9]+(?:[.][0-9]+)?", value):
            reject("Enter a decimal number.")
        lines.append(f"{part.label}: {value}")
    return "\n\n".join(lines)
