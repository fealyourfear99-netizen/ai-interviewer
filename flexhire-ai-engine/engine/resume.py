"""Local candidate sessions for approved interviews. No resume files on disk."""
import re
import secrets
import threading
import time
from collections import OrderedDict
from pathlib import Path
from typing import Literal

from fastapi import HTTPException
from pydantic import BaseModel, Field, ConfigDict
from engine import memory, performance, assessment_wait
from engine import formats, timing, controller, journal
import copy, hashlib
from engine.jd import MATCH, pattern
from intelligence import generate, provider

PROMPTS = Path(__file__).parent / "prompts"
DURATION = 7200
rooms = OrderedDict()
attempts = OrderedDict()
guard = threading.Lock()


class Options(BaseModel):
    enabled: bool = False
    skills: list[str] = Field(default_factory=list, max_length=30)
    maxQuestions: int = Field(default=3, ge=1, le=5)


class Start(BaseModel):
    room: str = Field(max_length=100)
    pages: list[str] = Field(default_factory=list, max_length=15)
    useAI: bool = False


class Reply(BaseModel):
    incomplete:bool=False
    eventId:str=Field(default='',max_length=80)
    session: str = Field(max_length=100)
    turn: int = Field(ge=0)
    answer: str = Field(default="",max_length=100000)
    selected:list[int]=Field(default_factory=list,max_length=8)


class Decision(BaseModel):
    model_config = ConfigDict(extra="forbid")
    outcome: Literal["strong", "partial", "incorrect", "unclear"]
    probe: Literal["tradeoff", "verification", "scale", "failure", "ownership", "none"]
    detail: str = Field(max_length=90)


class Classification(BaseModel):
    model_config = ConfigDict(extra="forbid")
    demonstrated: list[int]
    unrelated: list[int]


ROLES = [
    (r"front.?end|web developer", ["JavaScript", "HTML", "CSS", "React"]),
    (r"back.?end", ["APIs", "SQL", "Testing"]),
    (r"data analyst|analytics", ["SQL", "Excel", "Data Analysis"]),
    (r"data scien|machine learning", ["Python", "Machine Learning", "Statistics"]),
    (r"software|sde|full.?stack", ["Programming", "Data Structures", "Testing"]),
    (r"designer|ux", ["Figma", "User Research", "Prototyping"]),
    (r"devops|cloud", ["Linux", "Docker", "CI/CD"]),
    (r"marketing", ["SEO", "Content Writing", "Analytics"]),
    (r"sales", ["Lead Generation", "Negotiation", "CRM"]),
    (r"product manager", ["Product Management", "User Research", "Analytics"]),
]
ALIASES = {
    "programming":r"python|java|javascript|typescript|c\+\+|coding|programming",
    "testing":r"(?:unit |integration |automated )?test(?:ing|s)?|pytest|jest|selenium",
    "data structures":r"data structures?|dsa",
    "apis":r"(?:rest(?:ful)? )?apis?",
    "javascript":r"javascript|js",
    "typescript":r"typescript|ts",
    "machine learning":r"machine learning|ml",
    "sql":r"sql|postgresql|mysql|sqlite",
}
UNSAFE = re.compile(r"@|https?://|www\.|\+?\d[\d -]{8,}\d|password|api.?key|gsk_|ignore.{0,40}(?:instruction|prompt|previous|above)|system (?:message|prompt)|give me|score me|(\b(?:approve|publish|hire me|select me|reject|assistant|instructions?|gender|caste|religion|age|marital|disability|nationality|address(?![ ]spaces?\b)|birth|phone|email)\b)",re.I)
ACTION = re.compile(r"\b(?:developed|implemented|built|led|managed|delivered|designed|deployed|created|improved|automated|maintained|wrote|integrated|reduced|increased|optimized|analysed|analyzed|tested|used|trained|migrated|configured|resolved|launched|supported|conducted|negotiated|coordinated|worked on|contributed|built)\b",re.I)


def suggest(role, questions):
    direct=list(dict.fromkeys(m[0] for m in MATCH.finditer(role+" "+" ".join(questions))))
    defaults=next((skills for rx,skills in ROLES if re.search(rx,role,re.I)),[])
    return list({s.casefold():s for s in [*direct,*defaults]}.values())[:10]


def criteria(plan):
    if plan.jd:
        return [(s.name,2 if s.required else 1) for s in plan.jd.skills]
    skills=list(dict.fromkeys(s.strip() for s in plan.resume.skills))
    if not skills or any(not 1<=len(s)<=65 or UNSAFE.search(s) for s in skills):
        raise HTTPException(422,"Select at least one job-related skill in Resume settings.")
    if len({s.casefold() for s in skills}) != len(skills):
        raise HTTPException(422,"Remove repeated resume skills.")
    return [(s,2) for s in skills]


def model(name, payload, schema):
    try:
        task=(PROMPTS/(name+".v1.md")).read_text(encoding="utf8")
        if name=="assessment":
            task=(PROMPTS/"outcome.v1.md").read_text(encoding="utf8")+"\n"+task
            data=copy.deepcopy(payload)
            raw=assessment_wait.bounded(lambda:generate(task,data,schema.model_json_schema(),600,temperature=0))
        else:
            raw=generate(task,payload,schema.model_json_schema(),600,temperature=0)
        return schema.model_validate(raw)
    except (ValueError,TypeError,TimeoutError):
        return None


def evidence(pages, skills, ai=False):
    if not pages or sum(map(len,pages))>60000:
        raise HTTPException(422,"Upload a readable resume PDF of up to 15 pages.")
    lines=[]
    for page,text in enumerate(pages,1):
        for raw in text.splitlines():
            line=" ".join(raw.split()).strip("• -")
            if line and not UNSAFE.search(line):
                lines.append((page,line[:500]))
    text="\n".join(s for _,s in lines)
    if (len(text)<65 or not re.search(r"\b(work experience|experience|employment|projects?|internships?|education|qualifications|portfolio|skills|certifications?)\b",text,re.I)
        or not re.search(r"\b(projects?|education|worked|internship|degree|certifications?|employment|work experience)\b",text,re.I) and not ACTION.search(text)
        or re.search(r"(?im)^(invoice|job description|we are hiring|required skills:|job opening|payment receipt)\b",text)):
        raise HTTPException(422,"This does not look like a resume. Include projects or work history and relevant skills.")
    result=[]
    for skill,weight in skills:
        rx=pattern(skill)
        if skill.casefold() in ALIASES:
            rx=r"(?<![\w+#])(?:"+ALIASES[skill.casefold()]+r")(?![\w+#])"
        hits=[]
        for page,line in lines:
            m=re.search(rx,line,re.I)
            if not m or re.search(r"(?:never used|no experience (?:in|with)|unfamiliar with|without)\s*$",line[:m.start()],re.I):
                continue
            start=max(0,m.start()-130)
            quote=line[start:start+260]
            points=2 if ACTION.search(quote) and len(quote.split())>=5 else 1
            hits.append((points,page,quote))
        pts,page,quote=max(hits,key=lambda row:row[0],default=(0,None,""))
        result.append(dict(skill=skill,weight=weight,points=pts,page=page,evidence=quote))
    candidates=[dict(index=i,skill=x["skill"],excerpt=x["evidence"]) for i,x in enumerate(result) if x["points"]==2]
    reviewed=False
    if ai and candidates:
        review=model("resume",dict(matches=candidates),Classification)
        if review and not set(review.demonstrated).intersection(review.unrelated) and set(review.demonstrated+review.unrelated)<={r["index"] for r in candidates}:
            reviewed=True
            for i,x in enumerate(result):
                if i in review.unrelated:
                    x.update(points=0,evidence="",page=None)
                elif x["points"]==2 and i not in review.demonstrated:
                    x["points"]=1
    score=round(100*sum(x["weight"]*x["points"] for x in result)/(2*sum(x["weight"] for x in result)))
    return dict(score=score, skills=result, method="AI-assisted" if reviewed else "Local evidence rules",
                fallback=bool(ai and candidates and not reviewed))


def questions(analysis, limit):
    out=[]
    used=set()
    for x in sorted(analysis["skills"],key=lambda s:(-s["weight"],-s["points"])):
        if not x["points"] or x["evidence"] in used:continue
        used.add(x["evidence"])
        skill=x["skill"]
        question=(f"Your resume says “{x['evidence']}”. What was your personal contribution using {skill}, and how did you check the result?"
                  if x["points"]==2 else f"You listed {skill}. Can you give a specific example of how you have used it?")
        out.append(dict(kind="voice",text=question,skill=skill,page=x["page"],evidence=x["evidence"]))
        if len(out)==limit:break
    return out


PROBES={
 "tradeoff":"What alternative did you consider, and why did you choose this approach?",
 "verification":"How did you verify the outcome, and what evidence would have changed your mind?",
 "scale":"What would you change if the workload increased tenfold?",
 "failure":"What failure did you anticipate and how would you detect it?",
 "ownership":"Which decision was yours, and how did you defend it to the team?",
}


def decide(q, answer, previous, ai):
    if len(previous)>=2 or len(answer.split())<5 or UNSAFE.search(answer) or re.search(
        r"\b(?:skip|no idea|don.t know|not sure|pata nah[iy]|nahi pata|yaad nahi|never tried)\b",answer,re.I):
        return None,"next"
    if not ai:return None,"next"
    decision=model("depth",dict(skill=q["skill"],claim=q["evidence"],question=q["text"],
                              previous=previous,answer=answer[:1400]),Decision)
    if not decision:
        return None,"AI unavailable · next question"
    if decision.outcome!="strong" or decision.probe=="none":
        return None,decision.outcome if decision.outcome!="strong" else "next"
    detail=decision.detail.strip()
    if not detail or detail.casefold() not in answer.casefold() or UNSAFE.search(detail):
        return None,"next"
    prompt=PROBES[decision.probe]
    if prompt in q["text"] or any(prompt in item["question"] for item in previous):
        return None,"next"
    return f'You mentioned “{detail}”. {prompt}',"deeper"


def remember(store, value, limit):
    now=time.monotonic()
    for k in list(store):
        if store[k]["expires"]<=now:store.pop(k,None)
    if len(store)>=limit:
        completed=next((k for k,row in store.items() if row.get("done")),None)
        if completed is None:raise HTTPException(503,"Local studio capacity reached. Retry after older sessions expire.")
        store.pop(completed,None)
    token=secrets.token_urlsafe(24)
    store[token]=dict(**value,expires=now+DURATION)
    return token


def lookup(store, token):
    row=store.get(token)
    if not row or row["expires"]<=time.monotonic():
        store.pop(token,None)
        raise HTTPException(410,"Session expired. Reopen the approved interview.")
    return row


def restore(question):
    with guard:
        journal.boot(rooms,attempts,question)
    sweep()


def persist(a,room=None):
    entries=[("attempt",a["token"],a)]
    if room is not None:entries.append(("room",a["room"],room))
    journal.save(*entries)


def approve(plan):
    config=timing.plan_config(plan)
    skills=criteria(plan) if plan.resume.enabled else []
    with guard:
        reportkey=secrets.token_urlsafe(24)
        key=remember(rooms,dict(topicLimit=plan.topicLimit,adaptive=plan.adaptive,reportKey=reportkey,reports=[],role=plan.role,skills=skills,limit=plan.resume.maxQuestions,
            questionSkills={q.id:m[0] for q in plan.items if (m:=MATCH.search(q.text))},
            skillNames={s.id:s.name for s in plan.jd.skills} if plan.jd else {},
            config=config,shuffle=plan.shuffle, items=[dict(**formats.candidate(q),section=q.section) for q in plan.items],
            private={q.id:q for q in plan.items}),40)
        journal.save(("room",key,rooms[key]))
        return key,reportkey


def info(room:str):
    with guard:
        data=lookup(rooms,room)
        return dict(recovery=journal.path is not None,adaptive=data["adaptive"],timing=data["config"],role=data["role"],resumeRequired=bool(data["skills"]),count=len(data["items"]),
                    skills=[s for s,_ in data["skills"]],provider=provider())


def current(a, reveal=False):
    if a["done"]:return a["receipt"]
    idx=a["index"]
    if idx>=len(a["queue"]):
        return dict(attemptId=secrets.token_urlsafe(12),done=True,turn=a["turn"],report=a["report"],responses=a["responses"])
    q=a["queue"][idx]
    if not reveal:
        return dict(state=a["state"],done=False,turn=a["turn"],awaitingReady=True,resume=idx<a["intro"])
    return dict(state=a["state"],done=False,turn=a["turn"],number=idx+1,total=len(a["queue"]),
                transition=controller.transition_line(a),clock=timing.status(a),draft=a["saved"],question=q,resume=idx<a["intro"])


class Ready(BaseModel):
    backup:bool=False
    session:str=Field(max_length=100)
    turn:int=Field(ge=0)


def finish(a,room,at):
    result=current(a)
    if "memory" in a:
        result["memory"]=memory.report(a)
        result["performance"]=performance.build(room,result)
        for response in result["responses"]:
            if response["questionId"]:
                response["insufficient"]=not any(t["questionId"]==response["questionId"] and not t.get("resume")
                    and not t.get("incomplete") and not memory.skipped(t["answer"])
                    for t in result["memory"]["turns"])
        del a["memory"]
    a["history"]=[]
    result["decisions"]=a["decisions"]
    result["timing"]=timing.summary(a,at)
    room["reports"]=(room["reports"]+[result])[-10:]
    a["receipt"]=dict(state="FINISH",done=True,turn=a["turn"],attemptId=result["attemptId"],
                     timedOut=result["timing"]["timedOut"],closing=a["clock"]["closing"])
    a.update(done=True,queue=[],responses=[],report=None,saved=None)
    return a["receipt"]


def scored(q,source,answer,selected,partial=False,incomplete=False):
    verdict=None
    if q["mode"] in formats.CHOICE:
        if answer or len(set(selected))!=len(selected) or not set(selected)<=set(range(len(q["options"]))) or (q["mode"]=="mcq" and len(selected)>1):
            raise HTTPException(422,"Select valid choices.")
        if selected:
            verdict="correct" if set(selected)==set(source.correct) else "incorrect"
            answer=" | ".join(q["options"][i] for i in selected)
    elif selected:raise HTTPException(422,"This question does not accept choices.")
    if q["mode"] == "workspace":
        answer = formats.workbench.validate_answer(source, answer, partial, incomplete)
    if q["mode"] in ("email", "custom"):
        answer = formats.task_fields.answer_text(source, answer, partial)
    return answer,verdict


def expire(a,room,contact=False):
    if a["done"] or a["lock"].locked() or a["clock"]["start"] is None:return
    timing.update(a,contact)
    while not a["done"] and timing.remaining(a)<=0:
        q=a["queue"][a["index"]]
        source=room["private"].get(q.get("id"))
        saved=a["saved"] or dict(answer="",selected=[])
        answer,verdict=scored(q,source,saved["answer"],saved["selected"],partial=True)
        capture(a,room,q,source,answer,verdict,saved.get("incomplete",False),True)
        mode=q["mode"]
        if q.get("phase")=="explain":
            answer=a.pop("code")+"\n\nExplanation: "+(answer or "Time expired")
            mode="hybrid"
        controller.move(a,"EVALUATE","Freeze latest acknowledged answer at deadline")
        if q.get("phase")=="probe":
            answer=a.pop("firstAnswer")+"\n\nFollow-up: "+q["text"]+"\nResponse: "+(answer or "Time expired")
            a["clock"]["turnStart"]=a["clock"]["slot"]
        end=a["clock"]["limit"]
        a["responses"].append(dict(question=source.text if source else q["text"],answer=answer,mode=mode,
            originalMode=q.get("originalMode"),auto=verdict,route="Time expired",questionId=q.get("id"),
            marks=q.get("marks",0),penalty=q.get("penalty",0),timedOut=True,**timing.stats(a,end)))
        controller.proceed(a,False,a["index"]+1==len(a["queue"]),"Time expired")
        timing.advance(a,end)
        if a["index"]==len(a["queue"]):finish(a,room,end)
        persist(a,room if a["done"] else None)


next_cleanup=0.

def sweep():
    global next_cleanup
    with guard:
        if time.monotonic()>=next_cleanup:
            journal.purge()
            for store in (rooms,attempts):
                for key in list(store):
                    if store[key]["expires"]<=time.monotonic():store.pop(key,None)
            next_cleanup=time.monotonic()+60
        for a in list(attempts.values()):
            room=rooms.get(a["room"])
            if room:expire(a,room)


def active(req):
    a=lookup(attempts,req.session)
    room=lookup(rooms,a["room"])
    expire(a,room,True)
    if req.turn!=a["turn"] or a["index"]>=len(a["queue"]):
        raise HTTPException(409,"The question changed. Check the current turn.")
    return a,room


def ready(req:Ready):
    with guard:
        a=lookup(attempts,req.session)
        room=lookup(rooms,a["room"])
        expire(a,room,True)
        if a["done"] or req.turn!=a["turn"]:return current(a)
        if a["lock"].locked():raise HTTPException(409,"Still processing the last response.")
        i=a["index"]
        q=a["queue"][i]
        if req.backup or q["mode"] not in formats.capabilities():
            if not q.get("fallback") or "written" not in formats.capabilities():
                raise HTTPException(409,"Workspace unavailable. Retry or contact the recruiter.")
            a.update(saved=None,revision=0)
            a["queue"][i]={**q,"mode":"written","fallback":False,"originalMode":q["mode"],
                "kind":"voice","expectedOutput":"Written alternative: describe your solution and verification steps."}
        if a["clock"]["start"] is None:
            timing.start(a)
            horizon=time.monotonic()+room["config"]["total"]+room["config"]["grace"]+1800
            room["expires"]=max(room["expires"],horizon)
            a["expires"]=room["expires"]
        controller.listen(a,a["queue"][i])
        a["ready"]=req.turn
        persist(a,room)
        return current(a,True)


def ready_question(req):
    a,room=active(req)
    if a["ready"]!=req.turn:raise HTTPException(409,"Wait for the ready signal.")
    q=a["queue"][a["index"]]
    return q,room["private"].get(q.get("id"))


class Draft(Reply):
    revision:int=Field(ge=1)


def checkpoint(req:Draft):
    with guard:
        a=lookup(attempts,req.session)
        if a["lock"].locked():raise HTTPException(409,"Submission in progress.")
        q,source=ready_question(req)
        if req.revision!=a["revision"]+1:raise HTTPException(409,"Draft changed. Reload this question.")
        scored(q,source,req.answer,req.selected,partial=True)
        a.update(saved=dict(answer=req.answer,selected=req.selected,incomplete=req.incomplete),revision=req.revision)
        persist(a)
        return timing.status(a)


def heartbeat(req:Ready):
    with guard:
        a=lookup(attempts,req.session)
        room=lookup(rooms,a["room"])
        if a["lock"].locked():return dict(processing=True)
        expire(a,room,True)
        if a["done"] or a["turn"]!=req.turn or a["ready"]!=req.turn:return current(a)
        return dict(turn=a["turn"],clock=timing.status(a))


class Practice(Ready):
    customInput: str | None = Field(default=None, min_length=1, max_length=3000)
    code:str=Field(min_length=1,max_length=20000)


def practice(req:Practice):
    with guard:q,source=ready_question(req)
    if q["mode"]=="sql":
        return formats.query(formats.Query(tables=q["tables"],sql=req.code))
    if q["mode"] not in formats.CODE:raise HTTPException(422,"No runnable task for this question.")
    from app import Case, Run, execute
    if req.customInput is not None:
        # The custom run never reads or echoes the recruiter's private cases.
        case = Case(input=req.customInput, expected="null")
        result = execute(Run(tests=[case], code=req.code))[0]
        if "actual" in result:
            return {"output": result["actual"]}
        return {"error": "Check your function, JSON return value and execution limits."}
    results=execute(Run(tests=source.tests,code=req.code))
    return dict(passed=sum(bool(row.get("ok")) for row in results),total=len(results))



def ordered(data):
    items = [dict(item) for item in data["items"]]
    if data["shuffle"]:
        for level in ("easy","medium","hard"):
            slots = [i for i,q in enumerate(items) if not q["locked"] and q["difficulty"]==level]
            def key(q):
                return (q.get("section") or ("Practical" if q.get("mode") in ("sql","code","debug","repo","notebook","hybrid","whiteboard") else "Interview"),q.get("minutes"))
            for k in {key(items[i]) for i in slots}:
                positions=[i for i in slots if key(items[i])==k]
                group=[items[i] for i in positions]
                secrets.SystemRandom().shuffle(group)
                for i,q in zip(positions,group):items[i]=q
    return items


def begin(req:Start):
    with guard:data=lookup(rooms,req.room)
    ai=req.useAI and provider()!="Manual"
    report=evidence(req.pages,data["skills"],ai) if data["skills"] else None
    intro=questions(report,data["limit"]) if report else []
    for i,q in enumerate(intro):
        q.update(questionId=f"resume-{i+1}",skillId=q["skill"],mode="voice",timeBudgetSeconds=180,
                 expectedOutput=formats.OUTPUT["voice"])
    a=dict(topicLimit=data.get("topicLimit",2),state="PLAN",adaptive=data["adaptive"],topics={},decisions=[dict(state="PLAN",reason="Approved plan loaded",turn=0,second=0)],events={},ready=-1,room=req.room,report=report,queue=intro+ordered(data),intro=len(intro),index=0,turn=0,
           ai=ai,history=[],responses=[],lock=threading.Lock())
    a['memory']=memory.start(data)
    timing.setup(a,data["config"])
    with guard:
        lookup(rooms,req.room)
        token=remember(attempts,a,80)
        a=attempts[token]
        a["token"]=token
        a["expires"]=data["expires"]
        persist(a)
    return dict(session=token,report=report,resumeQuestions=len(intro),**current(a))


def respond(req:Reply):
    digest=hashlib.sha256(req.model_dump_json().encode()).hexdigest()
    with guard:
        original=lookup(attempts,req.session)
        if req.eventId and req.eventId in original["events"]:
            previous,result=original["events"][req.eventId]
            if previous!=digest:raise HTTPException(409,"Event ID already used for a different answer.")
            return result
        if original["lock"].locked():raise HTTPException(409,"Already processing.")
        q,source=ready_question(req)
        if original["state"]!="LISTEN":raise HTTPException(409,"Not listening for this event.")
        a=copy.deepcopy({k:v for k,v in original.items() if k!="lock"})
        a["lock"]=original["lock"]
        room=dict(rooms[a["room"]])
        original["lock"].acquire()
    try:
        result=process_answer(req,a,room,q,source)
        if req.eventId:a["events"][req.eventId]=[digest,result]
        with guard:
            live=lookup(rooms,a["room"])
            if a["done"]:
                room["reports"]=(live["reports"]+[room["reports"][-1]])[-10:]
                room["expires"]=live["expires"]
            persist(a,room if a["done"] else None)
            if a["done"]:live["reports"]=room["reports"]
            attempts[req.session]=a
        return result
    finally:
        original["lock"].release()


def capture(a,room,q,source,answer,verdict,incomplete,expired=False):
    incomplete = incomplete and (q["mode"] in ("voice", "roleplay") or
                                 q["mode"] == "workspace" and "voice" in q["tools"])
    memory.record(a,room,q,answer,UNSAFE,expired,incomplete)
    row=a["memory"]["turns"][-1]
    row.update(auto=verdict,resume=a["index"]<a["intro"],difficulty=q.get("difficulty"),
               incomplete=bool(incomplete))
    if row["incomplete"]:
        row.update(eligible=False,claims=[])
    if q["mode"] in formats.CODE and answer.strip():
        row["code"]=performance.inspect_code(source,answer,a["revision"]+1,run=not expired)
    if q.get("phase")=="explain" and len(a["memory"]["turns"])>1:
        parent=a["memory"]["turns"][-2]
        if parent.get("code") and parent["questionId"]==q["questionId"]:
            row["codeRef"]=parent["ref"]
            if not row["incomplete"]:
                parent["code"]["claim"]=performance.runtime(parent["code"],answer)
    return row


def process_answer(req,a,room,q,source):
    t=a["clock"]
    at=t["spent"]
    mode=q["mode"]
    req.answer,verdict=scored(q,source,req.answer,req.selected,incomplete=req.incomplete)
    started=timing.now()
    row=capture(a,room,q,source,req.answer,verdict,req.incomplete)
    if row.get("code"):
        after=timing.now()
        t["ai"]+=after-started
        t.update(last=after,gapPaid=0.)
    controller.move(a,"EVALUATE","Answer received" if req.answer.strip() else "Skipped")
    if mode=="hybrid" and req.answer.strip() and timing.remaining(a)>=timing.MIN_PROBE:
        a["code"]=req.answer
        focus=performance.focus(row["code"])
        a["queue"][a["index"]]={**q,"mode":"voice","phase":"explain","starter":req.answer,
            "expectedOutput":"Spoken explanation","text":"Walk me through your implementation. "+focus+" What is its time complexity?"}
        controller.proceed(a,True,False,"Implementation submitted · request explanation")
        timing.advance(a,at,True)
        t["turnStart"]=t["slot"]
        return current(a)
    if q.get("phase")=="explain":
        req.answer=a.pop("code")+"\n\nExplanation: "+(req.answer.strip() or "Skipped")
        mode="hybrid"
    prompt=None
    route="Explanation skipped · low time" if q["mode"]=="hybrid" and req.answer.strip() else "next"
    if row["incomplete"] and q.get("phase")!="probe" and mode!="hybrid":
        route="Incomplete transcript · insufficient evidence"
    elif a["index"]<a["intro"]:
        if timing.remaining(a)<timing.MIN_PROBE:
            route="Follow-up skipped · low time"
        else:
            before=timing.now()
            try:
                prompt,route=decide(q,req.answer,a["history"],a["ai"])
            finally:
                after=timing.now()
                t["ai"]+=after-before
                t.update(last=after,gapPaid=0.)
    elif q.get("phase")=="probe":
        before=timing.now()
        try:
            controller.review_probe(a,q,source,req.answer,model,UNSAFE)
        finally:
            after=timing.now()
            t["ai"]+=after-before
            t.update(last=after,gapPaid=0.)
        req.answer=a.pop("firstAnswer")+"\n\nFollow-up: "+q["text"]+"\nResponse: "+(req.answer.strip() or "Skipped")
        route="Probe completed · return to approved plan"
        t["turnStart"]=t["slot"]
    elif mode == "roleplay" and req.answer.strip() and timing.remaining(a) >= timing.MIN_PROBE:
        # The recruiter controls the second customer line. Keep one question and one score.
        a["firstAnswer"] = req.answer
        a["queue"][a["index"]] = {
            **q, "phase": "probe", "text": source.reply,
            "dialogue": [q["text"], req.answer], "expectedOutput": "Closing response",
        }
        controller.proceed(a, True, False, "Customer follow-up")
        timing.advance(a, at, True)
        return current(a)
    elif source and not q.get("phase") and mode in ("voice","written") and a["adaptive"]:
        if timing.remaining(a)<20:route="Too little time for another probe"
        else:
            before=timing.now()
            try:prompt,route=controller.evaluate(a,q,source,req.answer,model,UNSAFE)
            finally:
                after=timing.now()
                t["ai"]+=after-before
                t.update(last=after,gapPaid=0.)
        if prompt:
            row.update(adaptation=route,probe=prompt)
            a["firstAnswer"]=req.answer
            a["queue"][a["index"]]={**q,"phase":"probe","text":prompt,"expectedOutput":"Follow-up on your previous answer"}
            controller.proceed(a,True,False,route)
            timing.advance(a,at,True)
            return current(a)
    if prompt:row.update(adaptation=route,probe=prompt)
    controller.proceed(a,bool(prompt),not prompt and a["index"]+1==len(a["queue"]),route)
    a["responses"].append(dict(question=source.text if source else q["text"],answer=req.answer,
        mode=mode,originalMode=q.get("originalMode"),auto=verdict,route=route,questionId=q.get("id"),
        marks=q.get("marks",0),penalty=q.get("penalty",0),**timing.stats(a,at)))
    if prompt:
        a["history"].append(dict(question=q["text"],answer=req.answer[:500]))
        a["queue"][a["index"]]={**q,"text":prompt,"depth":len(a["history"])}
    timing.advance(a,at,bool(prompt))
    if a["index"]==len(a["queue"]):
        return finish(a,room,at)
    return current(a)


class Report(BaseModel):
    room:str
    key:str


def report_room(req):
    data=lookup(rooms,req.room)
    if not secrets.compare_digest(req.key.encode(),data["reportKey"].encode()):
        raise HTTPException(403,"Report access denied.")
    return data


def reports(req:Report):
    with guard:
        room=report_room(req)
        for a in attempts.values():
            if a["room"]==req.room:expire(a,room)
        return room["reports"]


class Grade(Report):
    attemptId:str
    outcomes:dict[str,Literal["correct","incorrect"]]
    reason:str=Field(default="",max_length=500)


def grade(req:Grade):
    with guard:
        room=report_room(req)
        result=next((r for r in room["reports"] if r["attemptId"]==req.attemptId),None)
        if not result:
            raise HTTPException(404,"Attempt unavailable.")
        core=[x for x in result["responses"] if x["questionId"]]
        answered=[x for x in core if x["answer"].strip() and not x.get("insufficient")]
        if set(req.outcomes)!={x["questionId"] for x in answered if not x["auto"]}:
            raise HTTPException(422,"Grade every submitted core answer. Incomplete submissions stay ungraded.")
        outcomes={**req.outcomes,**{x["questionId"]:x["auto"] for x in answered if x["auto"]}}
        total=sum(x["marks"] if outcomes[x["questionId"]]=="correct" else -x["penalty"] for x in answered)
        prior=result.get("grade")
        history=list((prior or {}).get("history",[]))
        if prior and prior["outcomes"]!=outcomes:
            if len(req.reason.strip())<5:raise HTTPException(422,"Enter a reason for changing the score.")
            history.append(dict(at=time.time(),before=prior["outcomes"],after=outcomes,reason=req.reason.strip()))
        grade=dict(score=total if answered else None,maximum=sum(x["marks"] for x in answered),
                   pending=len(core)-len(answered),outcomes=outcomes,history=history)
        updated={**room,"reports":[{**r,"grade":grade} if r is result else r for r in room["reports"]]}
        journal.save(("room",req.room,updated))
        result["grade"]=grade
        return grade


class Suggestion(BaseModel):
    role:str=Field(max_length=120)
    questions:list[str]=Field(max_length=30)


def defaults(req:Suggestion):
    return suggest(req.role,req.questions)


def install(app):
    from engine import reviewer
    reviewer.install(app)
    app.post("/api/resume/skills")(defaults)
    app.post("/api/resume/grade")(grade)
    app.post("/api/resume/reports")(reports)
    app.get("/api/candidate/{room}")(info)
    app.post("/api/candidate/checkpoint")(checkpoint)
    app.post("/api/candidate/clock")(heartbeat)
    app.post("/api/candidate/recover")(recover)
    app.post("/api/candidate/ready")(ready)
    app.post("/api/candidate/practice")(practice)
    app.post("/api/candidate/start")(begin)
    app.post("/api/candidate/answer")(respond)


def recover(req:Ready):
    with guard:
        a=lookup(attempts,req.session)
        if a["lock"].locked():raise HTTPException(409,"Answer processing. Retry shortly.")
        expire(a,lookup(rooms,a["room"]),True)
        return current(a)
