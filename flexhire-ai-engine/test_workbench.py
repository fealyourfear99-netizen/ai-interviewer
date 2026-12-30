import json

import pytest
from engine import formats, resume
from test_formats import post, publish, question
from test_task_room import start


@pytest.fixture(autouse=True)
def isolated_rooms(monkeypatch):
    monkeypatch.setattr(resume, "rooms", {})
    monkeypatch.setattr(resume, "attempts", {})


def workspace(tools=None):
    q = question("workspace", tools=tools or ["sheet", "chart", "calculator", "voice"])
    q["layoutApproval"] = json.dumps([q["text"], "", q["tools"], []], separators=(",", ":"))
    return q


def test_approval_rejects_stale_invalid_or_untrusted_layout():
    q = workspace()
    for change in (dict(layoutApproval=""), dict(text="Changed prompt"),
                   dict(tools=["notes", "voice"]), dict(outputHint="Different answer"),
                   dict(seedRows=[["South", "42"]])):
        assert publish({**q, **change}).status_code == 422
    for tools in [["sheet"], ["chart", "voice"], ["notes", "notes"],
                  ["code", "notes"], ["iframe", "voice"], ["voice", {"html": "abc"}]]:
        assert publish(workspace(tools)).status_code == 422


def test_mixed_question_keeps_server_contract_and_saves_only_approved_tools():
    turn = start(workspace())
    public = post("candidate/ready", **turn).json()["question"]
    assert public["tools"] == ["sheet", "chart", "calculator", "voice"]
    assert "layoutApproval" not in public and "PRIVATE" not in str(public)
    payload = dict(sheet=[["Q1", "10"], ["Q2", "30"]], chart="bar", voice="Sales tripled.")
    for change in (dict(chart="external"), dict(sheet=[["Q1", "NaN"]]),
                   dict(voice=""), dict(extra=True), dict(calculator="1+1"),
                   dict(sheet=[["X", "0"]] * 21), dict(voice={"script": "abc"})):
        r = post("candidate/answer", **turn, answer=json.dumps({**payload, **change}))
        assert r.status_code == 422, r.text
    draft = json.dumps(dict(payload, voice=""))
    assert post("candidate/checkpoint", **turn, revision=1, answer=draft).status_code == 200
    assert post("candidate/ready", **turn).json()["draft"]["answer"] == draft
    assert post("candidate/answer", **turn, answer=json.dumps(payload)).json()["done"]


def test_board_requires_valid_connections_and_mail():
    turn = start(workspace(["email", "diagram", "notes"]))
    post("candidate/ready", **turn)
    node = dict(id="n1", x=55, y=60, type="Server", text="Server")
    payload = dict(email=dict(subject="Update", message="Ready"), notes="All good",
                   diagram=dict(nodes=[node], edges=[["n1", "n2"]]))
    assert post("candidate/answer", **turn, answer=json.dumps(payload)).status_code == 422
    payload["diagram"]["edges"] = []
    assert post("candidate/answer", **turn, answer=json.dumps(payload)).json()["done"]


def test_model_proposal_is_constrained(monkeypatch):
    monkeypatch.setattr(formats, "provider", lambda: "test")
    result = dict(mode="workspace", tools=["notes", "calculator"], confidence="medium", reason="Estimate")
    monkeypatch.setattr(formats, "generate", lambda *args: result)
    def propose():
        return post("formats/recommend", text="Estimate acquisition cost and report conclusions")
    assert propose().json()["tools"] == result["tools"]
    result["tools"] = ["voice", "chart"]
    assert propose().status_code == 422
    result["tools"] = ["javascript", "script"]
    assert propose().status_code == 503


def test_failed_speech_keeps_other_work_for_review():
    plan = publish(workspace(["notes", "voice"])).json()
    session = post("candidate/start", room=plan["candidateRoom"]).json()["session"]
    post("candidate/ready", session=session, turn=0)
    raw = json.dumps({"notes": "Active users increased", "voice": ""})
    assert post("candidate/answer", session=session, turn=0, answer=raw).status_code == 422
    result = post("candidate/answer", session=session, turn=0, answer=raw, incomplete=True)
    assert result.json()["done"]
    reports = post("resume/reports", room=plan["candidateRoom"], key=plan["reportKey"]).json()
    response = reports[0]["responses"][0]
    assert response["insufficient"] and response["auto"] is None
    assert json.loads(response["answer"])["notes"] == "Active users increased"
