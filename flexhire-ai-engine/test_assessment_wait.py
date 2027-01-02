import threading
import time
from collections import OrderedDict
from engine import assessment_wait, controller, resume
from test_controller import launch


def test_timeout_preserves_evidence_and_never_updates_later(monkeypatch):
    monkeypatch.setattr(resume,"rooms",OrderedDict())
    monkeypatch.setattr(resume,"attempts",OrderedDict())
    started=threading.Event()
    released=threading.Event()
    finished=threading.Event()
    def slow(task,data,*args,**kwargs):
        started.set()
        released.wait(2)
        data["answer"]="late result"
        finished.set()
        return {}
    monkeypatch.setattr(resume,"provider",lambda:"Mock")
    monkeypatch.setattr(resume,"generate",slow)
    monkeypatch.setattr(assessment_wait,"LIMIT",0.12)
    send,reports,_=launch(True)
    send("ready")
    answer="I built an index on our busiest table."
    before=time.monotonic()
    try:
        result=send("answer",answer=answer,eventId="slow").json()
        assert time.monotonic()-before<1 and started.is_set()
        assert result["turn"]==1
        assert send("answer",answer=answer,eventId="slow").json()==result
        send("ready",1)
        assert send("answer",1,answer="").json()["done"]
        saved=reports()[0]
        assert saved["responses"][0]["answer"]==answer
        assert "AI unavailable" in saved["responses"][0]["route"]
    finally:
        released.set()
    assert finished.wait(1)
    assert reports()[0]==saved


def test_exhausted_retry_budget_never_starts_work():
    marker=assessment_wait.deadline.set(time.monotonic()-1)
    try:
        assert assessment_wait.bounded(lambda:42) is None
    finally:
        assessment_wait.deadline.reset(marker)
    assert assessment_wait.bounded(lambda:42)==42


def test_contradictory_rating_reverts_to_review():
    answer="A JavaScript map always returns the length."
    review=controller.Assessment(questionId="q",evidenceId="T1",detail="",prior="",
        angle="none",outcome="incorrect",findings=[
            dict(axis="Correctness",rating="Met",quote=answer)])
    row={}
    controller.record_assessment(row,review,answer,resume.UNSAFE)
    assert not row["findings"]


def test_batch_labels_are_not_part_of_provider_input(monkeypatch):
    from benchmark_descriptive import dataset,evaluate
    question,rows=dataset()[0]
    def request(system,data,schema,limit,temperature):
        assert set(data)=={"question","responses"}
        assert list(data["responses"].values())==[text for text,_ in rows]
        return {key:"unclear" for key in data["responses"]}
    monkeypatch.setattr("engine.groq.request",request)
    assert evaluate(question,rows)==["unclear"]*40


def test_technical_address_space_does_not_block_memory_questions():
    assert not resume.UNSAFE.search("Processes use separate address spaces.")
    assert not resume.UNSAFE.search("Threads share an address space.")
    assert resume.UNSAFE.search("My home address is in Delhi.")
    assert resume.UNSAFE.search("Address space is shared. My email is private.")


def test_short_partial_answer_uses_candidate_words(monkeypatch):
    from benchmark_individual import assess
    def review(name,payload,schema):
        return schema(questionId=payload["questionId"],evidenceId=payload["evidenceId"],
                      findings=[],angle="none",outcome="partial",prior="",detail="")
    monkeypatch.setattr(resume,"model",review)
    question="Explain a cache hit and a miss."
    assert assess(question,"A cache hit returns the stored data.")["probe"]
    assert not assess(question,"The cache contains my email and phone.")["probe"]


def test_validation_retry_shares_live_deadline(monkeypatch):
    from engine import groq
    import httpx
    calls=[]
    class Stub:
        def post(self,*args,**kwargs):
            calls.append(kwargs["json"]["response_format"]["type"])
            return httpx.Response(400,text="json_validate_failed")
    monkeypatch.setattr(groq,"assessment_client",Stub)
    monkeypatch.setattr(groq,"key",lambda:"test")
    monkeypatch.setattr(groq,"reserve",lambda:None)
    def request():
        return groq.request("test",{},controller.Assessment.model_json_schema(),600,0)
    assert assessment_wait.bounded(request)=={}
    assert calls==["json_schema","json_object"]
    assert assessment_wait.bounded(request,0.5)=={}
    assert len(calls)==3
