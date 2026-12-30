"""Declarative interview tools. A proposal is never interpreted as executable UI."""
import json
import re
from typing import Annotated, Literal

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field, ValidationError

Tool = Literal["sheet", "chart", "calculator", "diagram", "email", "notes", "voice"]
Tools = Annotated[list[Tool], Field(max_length=7)]
Label = Annotated[str, Field(max_length=60)]
Value = Annotated[str, Field(max_length=22)]
Rows = Annotated[list[tuple[Label, Value]], Field(max_length=20)]
DECIMAL = re.compile(r"-?[0-9]{1,12}(?:\.[0-9]{1,8})?")


def reject(reason):
    raise HTTPException(422, reason)


def check_tools(tools):
    if len(set(tools)) != len(tools) or len(tools) < 2:
        reject("Select at least two different workspace tools.")
    if "chart" in tools and "sheet" not in tools:
        reject("Connect the chart to a spreadsheet.")


def check_rows(rows, partial=False):
    for label, value in rows:
        if not label.isprintable() or (not partial and not label.strip()):
            reject("Give each spreadsheet row a label.")
        if not DECIMAL.fullmatch(value) and not (partial and value in ("", "-")):
            reject("Use a decimal value with up to 12 whole and 8 fractional digits.")


def validate(q):
    check_tools(q.tools)
    if q.seedRows and "sheet" not in q.tools:
        reject("Add a spreadsheet before supplying starter data.")
    check_rows(q.seedRows)
    # Compare the exact layout reviewed in the authenticated builder, including order.
    # This is a freshness check. Authorization stays at the recruiter gateway.
    reviewed = json.dumps([q.text, q.outputHint, q.tools, q.seedRows],
                          ensure_ascii=False, separators=(",", ":"))
    if q.layoutApproval != reviewed:
        reject("Preview and approve this version of the workspace.")


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)


class Node(Strict):
    id: str = Field(pattern=r"^[a-zA-Z0-9-]{1,64}$")
    text: str = Field(min_length=1, max_length=80)
    type: Literal["Client", "Server", "Database", "Queue", "Box", "Circle"]
    x: int = Field(ge=0, le=700)
    y: int = Field(ge=0, le=420)


class Diagram(Strict):
    nodes: list[Node] = Field(max_length=40)
    edges: list[tuple[str, str]] = Field(max_length=200)


class Mail(Strict):
    subject: str = Field(max_length=200)
    message: str = Field(max_length=6000)


class Response(Strict):
    sheet: Rows | None = None
    chart: Literal["bar", "line"] | None = None
    diagram: Diagram | None = None
    email: Mail | None = None
    notes: str | None = Field(default=None, max_length=6000)
    voice: str | None = Field(default=None, max_length=6000)


def validate_answer(q, raw, partial, incomplete=False):
    if not raw:
        return ""  # explicit skip
    try:
        response = Response.model_validate_json(raw)
    except (ValidationError, ValueError, RecursionError):
        reject("Use the approved tools to submit this answer.")
    required = set(q.tools) - {"calculator"}
    if response.model_fields_set != required or any(getattr(response, k) is None for k in required):
        reject("Answer fields must match the approved tools.")
    if response.sheet is not None:
        check_rows(response.sheet, partial)
        if not partial and len(response.sheet) < (2 if response.chart else 1):
            reject("Complete the spreadsheet before submitting.")
    if response.diagram is not None:
        diagram = response.diagram
        ids = {n.id for n in diagram.nodes}
        if (not ids and not partial or len(ids) != len(diagram.nodes)
                or any(a == b or a not in ids or b not in ids for a, b in diagram.edges)):
            reject("Check the diagram and connections.")
    if not partial:
        for value in [None if incomplete else response.voice, response.notes] + (
                [response.email.subject, response.email.message] if response.email else []):
            if value is not None and not value.strip():
                reject("Complete all selected response tools.")
    return response.model_dump_json(exclude_none=True)
