"""Deterministic interview transitions. Models suggest probes, never move the cursor."""
from typing import Literal
from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field
from engine import memory as recall, timing, performance, assessment_wait
from engine.quality import similar
import re
from time import monotonic

EDGES = {
    "PLAN":{"ASK","EVALUATE"}, "ASK":{"LISTEN"}, "LISTEN":{"EVALUATE"},
    "EVALUATE":{"PLAN","FOLLOW_UP","FINISH"}, "FOLLOW_UP":{"ASK","EVALUATE"}, "FINISH":set()
}


def move(a,state,reason):
    old=a["state"]
    if old==state:return
    if state not in EDGES[old]:
        raise HTTPException(409,"This interview has already moved to a different step.")
    a["state"]=state
    a["decisions"].append(dict(turn=a["turn"],state=state,reason=reason,second=round(a["clock"]["spent"],2)))


def listen(a,q):
    if a["state"]=="LISTEN":return
    if not q["text"].strip() or not q.get("questionId"):
        raise HTTPException(409,"Question unavailable. Contact the recruiter.")
    move(a,"ASK","Approved workspace ready")
    move(a,"LISTEN","Awaiting response")


def proceed(a,same,end,reason):
    move(a,"FINISH" if end else "FOLLOW_UP" if same else "PLAN",reason)


class Finding(BaseModel):
    model_config=ConfigDict(extra="forbid")
    axis:Literal["Correctness","Reasoning","Trade-offs"]
    rating:Literal["Met","Partial","Needs work"]
    quote:str=Field(min_length=8,max_length=240)


class Assessment(BaseModel):
    findings:list[Finding]=Field(max_length=3)
    model_config=ConfigDict(extra="forbid")
    questionId:str
    evidenceId:str
    outcome:Literal["strong","partial","incorrect","unclear","conflict"]
    detail:str=Field(max_length=90)
    prior:str=Field(max_length=90)
    angle:Literal["tradeoff","scale","verification","failure","none"]


PROBES={
 "tradeoff":"What alternative did you rule out, and why?",
 "scale":"What assumption would fail first at a much larger scale?",
 "verification":"What result would convince you this approach works?",
 "failure":"How would you detect and recover from a failure?"
}


def clarification(a, detail, answer, angle):
    previous = [t.get("probe","") for t in a["memory"]["turns"][:-1]]
    concrete = len(answer.split()) >= 25 or re.search(r"\d+|for example|for instance|jaise",answer,re.I)
    if not concrete and not any("one concrete example" in p for p in previous):
        return f'Could you give one concrete example of what you meant by “{detail}”?'
    gaps = {
        "verification": r"\b(measured|verified|tested|benchmarked|regression test|compared)\b",
        "tradeoff": r"\b(but|instead|versus|trade.?off|alternative|however|rather than)\b",
        "failure": r"\b(rollback|failover|recover|fallback)\b",
        "scale": r"\b(tenfold|10x|at scale|larger scale)\b",
    }
    for key in dict.fromkeys([angle, *gaps]):
        if key not in gaps or re.search(gaps[key],answer,re.I):
            continue
        if not any(PROBES[key] in p for p in previous):
            return f'You mentioned “{detail}”. '+PROBES[key]
    return None


def record_assessment(row,review,answer,unsafe):
    if review.outcome in ("unclear","conflict"):
        return
    findings=performance.grounded(review.findings,answer[:1600],unsafe)
    # A contradictory model suggestion must not look like verified correctness.
    if review.outcome=="incorrect" and findings.get("Correctness",{}).get("rating")=="Met":
        del findings["Correctness"]
    row["findings"]=findings


def review_probe(a,q,source,answer,model,unsafe):
    row=a["memory"]["turns"][-1]
    if not (a["adaptive"] and a["ai"] and row.get("eligible")) or len(answer.split())<5:
        return
    first=a["firstAnswer"]
    if unsafe.search(first) or unsafe.search(answer) or unsafe.search(source.text):
        return
    payload=dict(questionId=q["questionId"], evidenceId=row["ref"], question=source.text[:1500],
                 firstAnswer=first[:1600], followUp=q["text"][:500], answer=answer[:1600],
                 criteria=performance.criteria(source),previous=[],secondsRemaining=int(timing.remaining(a)))
    try:
        review=model("assessment",payload,Assessment)
    except (TimeoutError,ValueError):
        return
    if review and review.questionId==q["questionId"] and review.evidenceId==row["ref"]:
        record_assessment(row,review,answer,unsafe)


def evaluate(a,q,source,answer,model,unsafe):
    if not a["adaptive"] or not a["ai"]:return None,"Standard interview"
    if q.get("phase") or q.get("originalMode") or q["mode"] not in ("voice","written"):return None,"Recruiter review"
    if not answer.strip():return None,"Skipped"
    if len(answer.split())<5 or unsafe.search(answer) or re.search(r"\b(no idea|don.t know|pata nahi|nahi pata|skip)\b",answer,re.I):
        return None,"Insufficient evidence for a probe"
    topic=q.get("skillId","core")
    if topic=="core":topic=a["memory"]["turns"][-1]["skill"]
    memory=recall.context(a,q["text"],answer)
    ref=a["memory"]["turns"][-1]["ref"]
    payload=dict(questionId=q["questionId"],evidenceId=ref,question=q["text"][:1500],skill=topic,
                 criteria=performance.criteria(source),secondsRemaining=int(timing.remaining(a)),
                 difficulty=q.get("difficulty"),answer=answer[:1600],previous=memory)
    deadline=assessment_wait.deadline.set(monotonic()+assessment_wait.LIMIT)
    try:
        for attempt in range(2):
            try:review=model("assessment",payload,Assessment)
            except (TimeoutError,ValueError):review=None
            if review is None:return None,"AI unavailable · recruiter review"
            if review.questionId==q["questionId"] and review.evidenceId==ref:break
        else:return None,"Unverified reference ID · recruiter review"
    finally:
        assessment_wait.deadline.reset(deadline)
    record_assessment(a["memory"]["turns"][-1],review,answer,unsafe)
    if review.outcome=="incorrect":return None,"incorrect · move on"
    if a["topics"].get(topic,0)>=a.get("topicLimit",2):return None,"Topic depth limit"
    detail=review.detail.strip()
    if len(detail)<3 or detail.casefold() not in answer[:1600].casefold() or unsafe.search(detail):
        # Only fill a missing reference. Reject any fabricated quote.
        if detail or review.outcome!="partial" or len(answer.strip())>90:
            return None,"Unverified reference · move on"
        detail=answer.strip()
    earlier=None
    revisit=recall.revisit(a,answer) if review.outcome=="strong" else None
    if revisit:
        prompt=f'How does this example relate to your earlier point about “{revisit["detail"]}”?'
        reason="Revisit pending clarification"
    elif review.outcome=="conflict":
        prior=review.prior.strip()
        if len(prior)<3 or not any(prior in m["answer"] for m in memory) or unsafe.search(prior) or prior.casefold()==detail.casefold():
            return None,"No verified earlier reference"
        earlier=next(m["ref"] for m in memory if prior in m["answer"])
        prompt=f'Earlier you mentioned “{prior}”, and now “{detail}”. Were these different situations?'
        reason="Possible inconsistency · clarify without penalty"
    elif review.outcome in ("partial","unclear"):
        prompt=clarification(a,detail,answer,review.angle)
        if not prompt:return None,"No new clarification needed"
        reason="Partial evidence · targeted clarification"
    elif review.angle in PROBES:
        covered={"tradeoff":r"trade.?off|instead of|versus|alternative|rather than",
                 "scale":r"at scale|tenfold|larger scale|10x",
                 "verification":r"verif(?:y|ied)|tested|benchmark|measured",
                 "failure":r"recover|failover|failure|rollback"}
        if re.search(covered[review.angle],answer,re.I):
            return None,"Reasoning already addressed · move on"
        prompt=f'You mentioned “{detail}”. '+PROBES[review.angle]
        reason="Strong evidence · deeper "+review.angle
    else:return None,"No useful probe"
    seen=[x["question"] for x in a["responses"]]+[x["text"] for x in a["queue"]]
    if any(detail.casefold() in x.get("probe","").casefold() for x in a["memory"]["turns"][:-1]) and not revisit:
        return None,"Claim already probed"
    if (not revisit and similar(prompt,seen)) or any(prompt.split("”. ")[-1] in x for x in seen):
        return None,"Repeated probe suppressed"
    if revisit:
        revisit.update(revisited=True,awaiting="T"+str(a["turn"]+2))
    elif review.outcome in ("conflict","partial","unclear"):
        recall.flag(a,detail,earlier,review.outcome)
    a["topics"][topic]=a["topics"].get(topic,0)+1
    return prompt,reason


def transition_line(a):
    if a["queue"][a["index"]].get("phase"):return "Let’s look at that a little more closely."
    if not a["responses"]:return "Let’s begin."
    last=a["responses"][-1]
    if last.get("timedOut"):return "Time is up for that part. Let’s move on."
    if not last["answer"]:return "We can move on."
    if last["section"]!=a["queue"][a["index"]]["section"]:return "Thanks. Let’s switch topics."
    return ["Thank you. Here’s the next question.","Let’s continue.","Thanks for walking me through that."][a["index"]%3]
