from test_formats import question, publish, post

PARTS = [
    {"label": "Decision", "kind": "choice", "options": ["Approve", "Reject"]},
    {"label": "Estimate", "kind": "number"},
    {"label": "Reason", "kind": "long"},
]


def start(item):
    room = publish(item).json()["candidateRoom"]
    return dict(session=post("candidate/start", room=room).json()["session"], turn=0)


def test_recruiter_controls_fields():
    for parts in ([], PARTS[:1] * 2, [dict(kind="script", label="Code")],
                  [dict(kind="choice", label="Pick", options=["A", "a"])]):
        assert publish(question("custom", parts=parts)).status_code == 422
    turn = start(question("custom", parts=PARTS))
    ready = post("candidate/ready", **turn).json()
    assert "PRIVATE" not in str(ready)
    assert ready["question"]["parts"][0]["options"] == ["Approve", "Reject"]
    for bad in ('["Other","2","ok"]', '["Approve","NaN","ok"]', '["Reject"]', '{}', '["Approve","2",""]'):
        assert post("candidate/answer", **turn, answer=bad).status_code == 422
    assert post("candidate/checkpoint", **turn, revision=1, answer='["Approve","",""]').status_code == 200
    assert post("candidate/answer", **turn, answer='["Approve","42","Reviewed"]').json()["done"]


def test_roleplay_hidden_followup_and_shared_turn():
    turn = start(question("roleplay", reply="What will you do today?"))
    ready = post("candidate/ready", **turn).json()
    assert "What will you do today" not in str(ready)
    next_turn = post("candidate/answer", **turn, answer="I'll check.").json()
    assert next_turn["turn"] == 1
    turn.update(turn=1)
    follow = post("candidate/ready", **turn).json()
    assert follow["number"] == 1 and follow["total"] == 1
    assert follow["question"]["text"] == "What will you do today?"
    assert post("candidate/answer", **turn, answer="I'll call the courier now.").json()["done"]


def test_email_and_choice_limits():
    turn = start(question("email"))
    post("candidate/ready", **turn)
    assert post("candidate/answer", **turn, answer='["Subject",""]').status_code == 422
    assert post("candidate/answer", **turn, answer='["Update","Your package is on its way."]').json()["done"]


def test_unsafe_repository_names_rejected():
    for name in ("../outside", "/etc/example", "__proto__", "dir/../x.js"):
        item = question("repo", repo="https://github.com/demo/example/blob/"+"b"*40+"/x.js",files={name:"example"})
        assert publish(item).status_code == 422


def test_ai_proposal_uses_only_validated_fields(monkeypatch):
    from engine import formats
    monkeypatch.setattr(formats, "provider", lambda: "test")
    proposal = dict(mode="custom", parts=PARTS, reason="A refund decision", confidence="high")
    monkeypatch.setattr(formats, "generate", lambda *args: proposal)
    def recommend():
        return post("formats/recommend", text="Make a refund decision and estimate its cost.")
    assert recommend().json()["parts"][0] == PARTS[0]
    proposal.update(parts=[dict(label="Decide", kind="choice", options=["No", "no"])])
    assert recommend().status_code == 422
    proposal.update(parts=[dict(label="Decide", kind="html")])
    assert recommend().status_code == 503
    proposal.update(mode="roleplay", parts=[], reply="What is the next step?")
    assert recommend().json()["reply"] == proposal["reply"]
