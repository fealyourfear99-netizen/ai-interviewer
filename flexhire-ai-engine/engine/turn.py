"""Pure draft transformations. No model or tool can approve an interview."""
import re
from pathlib import Path
from uuid import uuid4
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from engine.commands import commands
from engine.quality import grading, similar, levels
from planner import coding, BANK, spoken
from intelligence import generate, provider


PROMPTS = Path(__file__).parent / "prompts"

class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, str_strip_whitespace=True)

class Item(BaseModel):
    model_config = ConfigDict(extra="allow")
    locked: bool = False
    id: str = Field(min_length=1, max_length=80)
    kind: Literal["voice", "code", "repo"]
    text: str = Field(min_length=3, max_length=3000)
    minutes: int = Field(ge=1, le=180)

class Turn(Strict):
    message: str = Field(min_length=1,max_length=3000)
    role: str = Field(default="",max_length=120)
    count: int | None = Field(default=None,ge=1,le=30)
    budget: int | None = Field(default=None,ge=1,le=5400)
    items: list[Item] = Field(default_factory=list,max_length=30)
    preferences: str = Field(default="",max_length=600)
    recent: list[str] = Field(default_factory=list,max_length=12)
    jobDescription: str=Field(default="",max_length=2400)
    memories: list[str] = Field(default_factory=list,max_length=4)
    pending: str = Field(default="",max_length=1000)
    summary: str = Field(default="",max_length=1200)
    interviewLanguage: str = Field(default="English",max_length=50)
    last: str = Field(default="",max_length=80)

class Op(Strict):
    codingCount: int = Field(default=0,ge=0,le=30)
    op: Literal["lock","unlock","create","add","rewrite","delete","reorder","time","preferences","manual",
                "show","undo","redo","review","reset","coding","repository"]
    ids: list[str] = Field(default_factory=list,max_length=30)
    text: str = Field(default="",max_length=3000)
    count: int | None = Field(default=None,ge=1,le=30)
    minutes: int | None = Field(default=None,ge=1,le=5400)

class ActionPlan(Strict):
    replyLanguage: Literal["en","hi","hinglish"]="en"
    interviewLanguage: str = Field(default="",max_length=50)
    rememberIds: list[str] = Field(default_factory=list,max_length=30)
    assumptions: list[str] = Field(default_factory=list,max_length=5)
    operations: list[Op] = Field(default_factory=list,max_length=8)
    directAnswer: str = Field(default="",max_length=1000)
    clarification: str = Field(default="",max_length=500)

class Content(Strict):
    text: str = Field(min_length=12,max_length=800)
    expectedPoints: list[str] = Field(min_length=2,max_length=6)
    followUps: list[str] = Field(min_length=1,max_length=3)

class Batch(Strict):
    questions: list[Content] = Field(min_length=1,max_length=5)

class Review(Strict):
    index: int
    passed: bool = Field(alias="pass")
    reasons: list[str]
    fix: str

class Critique(Strict):
    reviews: list[Review]

def ask(name, schema, data, llm):
    prompt = (PROMPTS / (name+".v1.md")).read_text(encoding="utf8")
    if name=="interpreter":
        prompt += "\n"+(PROMPTS/"style.v1.md").read_text(encoding="utf8")
    for attempt in range(2):
        raw = llm(prompt, data, schema.model_json_schema(), 700 if name!="generator" else 1600,
                  temperature={"interpreter":.1,"generator":.7,"critic":0}[name])
        if raw is None:
            raise ValueError("No model response. Check the configured provider and retry.")
        if name=="interpreter" and isinstance(raw,dict):
            raw={k:v for k,v in raw.items() if v is not None}
            if isinstance(raw.get("operations"),list):
                raw["operations"]=[{k:v for k,v in op.items() if v is not None}
                    if isinstance(op,dict) else op for op in raw["operations"]]
            if not any(raw.get(k) for k in ("directAnswer","operations","clarification","interviewLanguage")):
                data={**data,"repair":"Return a nonempty directAnswer, clarification or operations list."}
                continue
        try:
            return schema.model_validate(raw)
        except ValidationError as e:
            problems=[{"path":list(x["loc"]),"issue":x["type"]} for x in e.errors()[:4]]
            data = {**data,"repair":problems}
    stage={"interpreter":"understanding the message","generator":"writing questions","critic":"reviewing questions"}[name]
    raise ValueError(f"AI returned an invalid format while {stage}. Retry or rephrase your request.")

def interpret(t, llm):
    compact = [dict(id=q.id,position=i,locked=q.locked,kind=q.kind,minutes=q.minutes,text=q.text[:120])
               for i,q in enumerate(t.items,1)]
    return ask("interpreter", ActionPlan, dict(LATEST_MESSAGE=t.message,role=t.role,
        MEMORY=[m[:320] for m in t.memories],PENDING=t.pending,SESSION_SUMMARY=t.summary,interviewLanguage=t.interviewLanguage,
        count=t.count,budget=t.budget,PREFERENCES=t.preferences,lastReferenced=t.last,
        CURRENT_DRAFT=compact,RECENT_MESSAGES=t.recent),llm)

def local(t):
    s = t.message.lower().strip(" .!?")
    if s in ("undo","pehle jaisa kar do","redo","done","final karo"):
        return ActionPlan(operations=[Op(op="redo" if s=="redo" else "review" if s in ("done","final karo") else "undo")])
    if s in ("interview banao","create an interview","make an interview"):
        return ActionPlan(clarification="Which role are you hiring for?")
    if not t.items and not t.role:
        brief=re.fullmatch(r"([a-zA-Z+#. -]{2,70}(?:intern|developer|engineer|analyst|designer)) +([0-9]+) *min(?:utes)?",s)
        if brief:
            return ActionPlan(operations=[Op(op="create",text=brief[1].title(),minutes=int(brief[2]))])
    if t.role:
        extra=re.fullmatch(r"(?:add )?([0-9]+) (sql|react|backend|frontend)(?: questions?| sawaal)?(?: aur)?(?: add karo| daal do)?",s)
        if extra and ("add" in s or "aur" in s or "daal" in s):
            return ActionPlan(operations=[Op(op="add",count=int(extra[1]),text=extra[2])])
    if not t.items:
        return None
    ref=re.fullmatch(r"(?:show |dikhao )?q([0-9]+)(?: dikhao)?",s)
    if ref and 1<=int(ref[1])<=len(t.items):
        return ActionPlan(operations=[Op(op="show",ids=[t.items[int(ref[1])-1].id])])
    if re.fullmatch(r"(?:move )?coding(?: wale| questions)? (?:to the )?end(?: mein| me)?(?: rakho)?",s):
        return ActionPlan(operations=[Op(op="reorder",ids=[q.id for q in sorted(t.items,key=lambda q:q.kind=="code")])])
    m = re.fullmatch(r"(?:delete|remove|hatao)?\s*(?:last|aakhri) (do|two|\d+)(?: questions?)?(?: hatao| delete karo)?",s)
    if m and (s.startswith(("delete","remove","hatao")) or s.endswith(("hatao","delete karo"))):
        n = int(m[1]) if m[1].isdigit() else 2
        if not 1<=n<=len(t.items):
            raise ValueError("Check the number of questions to remove.")
        return ActionPlan(operations=[Op(op="delete",ids=[q.id for q in t.items[-n:]])])
    if s in ("isko hatao","ye wala hatao","delete it"):
        if not t.last:
            return ActionPlan(clarification="Which question should I remove?")
        return ActionPlan(operations=[Op(op="delete",ids=[t.last])])
    m = re.fullmatch(r"(?:time|duration) (\d+) min(?:utes)?(?: kar do)?",s)
    if m:
        return ActionPlan(operations=[Op(op="time",minutes=int(m[1]))])
    return None

def duplicate(text, previous):
    if similar(text,previous): return True
    tokens=set(re.findall(r"\w+",text.casefold()))
    for other in previous:
        words=set(re.findall(r"\w+",other.casefold()))
        if set(re.findall(r"\d+",text))!=set(re.findall(r"\d+",other)):
            continue
        if tokens and len(tokens & words) >= .84*len(tokens | words):
            return True
    return False

def write(t, instruction, n, previous, llm, difficulty=None):
    difficulty=list(difficulty or levels(n,instruction))
    good=[]
    feedback=[]
    for attempt in range(3):
        batch=ask("generator",Batch,dict(role=t.role,jobDescription=t.jobDescription,interviewLanguage=t.interviewLanguage,preferences=t.preferences,
            difficulty=difficulty[:n-len(good)],request=instruction,count=n-len(good),previous=[p[:180] for p in previous[-20:]],feedback=feedback),llm)
        if len(batch.questions)!=n-len(good):
            feedback=["Wrong question count"]
            continue
        valid=[]
        for q in batch.questions:
            if (duplicate(q.text,previous+[x.text for x in valid]) or
                not all(q.expectedPoints+q.followUps) or
                re.search(r"\b(caste|religion|marital status|pregnancy|family plans)\b",q.text,re.I)):
                feedback=["Avoid duplicate, sensitive or incomplete questions"]
                continue
            valid.append(q)
        if not valid:
            continue
        reviews=ask("critic",Critique,dict(role=t.role,request=instruction,
            jobDescription=t.jobDescription,preferences=t.preferences,difficulty=difficulty[:len(valid)],
            questions=[q.model_dump() for q in valid]),llm).reviews
        if sorted(r.index for r in reviews)!=list(range(len(valid))):
            raise ValueError("Incomplete quality review. Retry.")
        for r in sorted(reviews,key=lambda r:r.index):
            if r.passed:
                good.append(valid[r.index])
                previous.append(valid[r.index].text)
            else:
                feedback.append(r.fix)
        if len(good)==n:
            break
    return good

def allocate(t):
    if not t.budget or not t.items:
        return
    slots=max(t.count or 0,len(t.items))
    if not slots<=t.budget<=180*slots:
        raise ValueError("Allow 1 to 180 minutes per question.")
    fixed=sum(q.minutes for q in t.items if q.locked)
    free=[q for q in t.items if not q.locked]
    available=t.budget-fixed
    open_slots=slots-len(t.items)+len(free)
    if not open_slots<=available<=180*open_slots:
        raise ValueError("Unlock questions or adjust the total time.")
    if not open_slots:
        return
    weights=[5 if q.kind=="code" else 1 for q in free]+[1]*(slots-len(t.items))
    times=[1]*open_slots
    # Distribute whole minutes, favouring coding tasks without exceeding the cap.
    for _ in range(available-open_slots):
        next_slot=min((i for i in range(open_slots) if times[i]<180),key=lambda i:times[i]/weights[i])
        times[next_slot]+=1
    for q,minutes in zip(free,times):
        q.minutes=minutes

def route_plan(t,llm=None):
    offline=llm is None and provider()=="Manual"
    advice=re.match(r"^(?:(?:how|what|why|when|which) (?:should|would|could|can) (?:we|i|our team)\b|do you recommend\b|give me advice\b|kya (?:mujhe|hume|hame)\b|don't (?:change|edit|delete)|do not (?:change|edit|delete))",t.message,re.I)
    if advice and not offline:
        from intelligence import strings
        reply=(llm or generate)("Give brief professional interview planning advice as FlexHire AI. Answer only. You cannot edit the draft. Do not claim to have made changes. Match the language. Return JSON with reply.",dict(message=t.message,role=t.role,preferences=t.preferences,questions=[q.text[:100] for q in t.items]),strings("reply"),400)
        if isinstance(reply,dict) and isinstance(reply.get("reply"),str) and reply["reply"].strip():
            return ActionPlan(directAnswer=reply["reply"][:1000])
        return ActionPlan(clarification="Which aspect of this interview would you like advice on?")
    pasted=re.fullmatch(r"(?:add question|manual|question)\s*:\s*(.+)",t.message,re.I|re.S)
    if not offline and t.role and pasted:
        return ActionPlan(operations=[Op(op="manual",text=pasted[1])])
    parsed=commands(t) if llm is None else None
    plan=ActionPlan(**parsed) if parsed else local(t) if llm is None else None
    if not offline and plan is None:
        plan=interpret(t,llm or generate)
    return plan

def handle_message(original, llm=None):
    t=original.model_copy(deep=True)
    offline=llm is None and provider()=="Manual"
    plan=route_plan(t,llm)
    if plan is None:
        return {"fallback":True}
    if plan.clarification or plan.directAnswer:
        last=next((k for k in plan.rememberIds if k in {q.id for q in t.items}),"")
        return {"reply":plan.clarification or plan.directAnswer,"last":last,
                "pending":(t.message+" "+plan.clarification)[:1000] if plan.clarification else ""}
    if not plan.operations and not plan.interviewLanguage:
        raise ValueError("Please clarify the change.")
    changes=[]
    if plan.interviewLanguage and plan.interviewLanguage!=t.interviewLanguage:
        t.interviewLanguage=plan.interviewLanguage
        changes.append("Interview language: "+t.interviewLanguage)
    confirmation=""
    removed=set()
    for op in plan.operations:
        by_id={q.id:q for q in t.items}
        if len(by_id)!=len(t.items) or len(set(op.ids))!=len(op.ids) or not set(op.ids)<=by_id.keys():
            raise ValueError("Question reference changed. Please specify the question number.")
        if op.op in ("undo","redo","review","reset","coding","repository","show"):
            if len(plan.operations)!=1:
                raise ValueError("Please request this action separately.")
            if op.op=="show":
                rows=[f"Q{i}. {q.text} ({q.minutes} min)" for i,q in enumerate(t.items,1) if not op.ids or q.id in op.ids]
                return {"reply":"\n".join(rows) or "No questions yet.","last":op.ids[-1] if op.ids else ""}
            return {"action":op.op}
        if op.op in ("lock","unlock"):
            if not op.ids:
                return {"reply":"Which questions?"}
            for k in op.ids:
                by_id[k].locked=op.op=="lock"
            t.last=op.ids[-1]
            changes.append(("Locked " if op.op=="lock" else "Unlocked ")+str(len(op.ids)))
        elif op.op=="preferences":
            if not op.text or len(op.text)>600:
                raise ValueError("Please shorten the preferences.")
            t.preferences=op.text
            changes.append("Preferences updated")
        elif op.op=="delete":
            if not op.ids:
                return {"reply":"Which question should I remove?"}
            op.ids=[k for k in op.ids if not by_id[k].locked]
            if not op.ids:
                return {"reply":"Unlock the question first."}
            removed.update(op.ids)
            t.items=[q for q in t.items if q.id not in removed]
            t.count=max(1,(t.count or len(by_id))-len(op.ids))
            t.last=""
            changes.append(f"Removed {len(op.ids)}")
        elif op.op=="reorder":
            if set(op.ids)!=set(by_id):
                raise ValueError("Incomplete question order.")
            movable=iter(by_id[k] for k in op.ids if not by_id[k].locked)
            t.items=[q if q.locked else next(movable) for q in t.items]
            changes.append("Order updated")
        elif op.op=="time":
            if not op.minutes:
                raise ValueError("Specify minutes.")
            if op.ids:
                if op.minutes>180:
                    raise ValueError("Maximum 180 minutes per question.")
                for k in op.ids:
                    if by_id[k].locked:
                        raise ValueError("Unlock this question before changing its time.")
                    by_id[k].minutes=op.minutes
                t.last=op.ids[-1]
                if t.budget and t.count==len(t.items):
                    t.budget=sum(q.minutes for q in t.items)
            else:
                t.budget=op.minutes
                allocate(t)
            changes.append("Timing updated")
        elif op.op=="rewrite":
            if len(op.ids)!=1 or by_id[op.ids[0]].kind!="voice":
                return {"reply":"Choose one spoken question to rewrite. Use Edit for coding or repository tasks."}
            old=by_id[op.ids[0]]
            if old.locked:
                return {"reply":"Unlock the question first."}
            new=write(t,old.text+"\n"+op.text,1,[q.text for q in t.items],llm or generate)
            if not new:
                raise ValueError("No suitable replacement passed review.")
            i=t.items.index(old)
            t.items[i]=Item(**{**old.model_dump(),**new[0].model_dump(),"source":"AI","rubric":[],"difficulty":levels(1,op.text)[0],"marks":None})
            t.last=old.id
            changes.append(f"Rewrote Q{i+1}")
        else:
            if op.op=="create":
                if not op.text or len(op.text)>120:
                    return {"reply":"Which position are you hiring for?"}
                if t.items:
                    confirmation="Replace the existing interview with this new draft?"
                t.role=op.text
                t.items=[]
                t.budget=op.minutes or 30
                t.count=op.count or min(30,max(1,t.budget//5))
                changes.append(f"{t.role}, {t.budget} min")
            if not t.role:
                return {"reply":"Which position are you hiring for?"}
            n=t.count if op.op=="create" else 1 if op.op=="manual" else op.count or 1
            if op.codingCount and re.search(r"\b(no dsa|no coding|without coding|dsa mat|coding mat)\b",t.preferences,re.I):
                return {"reply":"Your saved preferences exclude coding tasks. Should I change that preference first?"}
            if op.codingCount>n or (op.codingCount and op.op=="manual"):
                raise ValueError("Check the requested coding question count.")
            if len(t.items)+n>30:
                raise ValueError("Maximum 30 questions.")
            previous=[q.text for q in t.items]
            mix=levels(n,t.message+" "+t.preferences)
            if op.op=="manual":
                if op.text not in t.message or duplicate(op.text,previous):
                    raise ValueError("Paste a new question in your message.")
                entries=[dict(text=op.text,source="Manual")]
            else:
                entries=[]
                if offline:
                    raise ValueError("AI is offline. Add questions manually.")
                for start in range(0,n-op.codingCount,5):
                    batch=write(t,t.message+"\n"+op.text,min(5,n-op.codingCount-start),previous,llm or generate,mix[start:])
                    entries.extend(dict(**q.model_dump(),source="AI") for q in batch)
                for i in range(op.codingCount):
                    if not offline and llm is None and not coding(t.message,i,strict=True):
                        from engine.extras import Prompt, create_code
                        request=f"{t.role} {mix[len(entries)]} programming task {i+1} of {op.codingCount}. {t.message[:600]} {op.text[:200]}. Avoid these: {str(previous[-2:])[:300]}"
                        task=create_code(Prompt(text=request))
                        if duplicate(task["text"],previous):
                            continue
                        previous.append(task["text"])
                        entries.append(dict(**task,kind="code",source="AI",language="javascript",
                                            starter="function solve(input) {\n  \n}"))
                        continue
                    task=coding(t.message,i)
                    if task["text"] in previous:
                        task=next((coding("",j) for j in range(len(BANK)) if coding("",j)["text"] not in previous),None)
                    if not task:
                        break
                    previous.append(task["text"])
                    entries.append(dict(**task,source="Coding example",language="javascript",
                                        starter="function solve(input) {\n  \n}",verified=False))
            if not entries:
                raise ValueError("No new questions passed review.")
            for j,entry in enumerate(entries):
                entry["difficulty"]=mix[j]
                t.last=str(uuid4())
                t.items.append(Item(id=t.last,**{"kind":"voice","minutes":15 if entry.get("kind")=="code" else 3,"tests":[],**entry}))
            t.count=max(t.count or 0,len(t.items))
            if op.op=="create":
                allocate(t)
            elif t.budget and len(t.items)>(original.count or 0):
                t.budget+=sum(q.minutes for q in t.items[-len(entries):])
            changes.append(f"Added {len(entries)} of {n} requested")
    if len(removed)>len(original.items)/2:
        confirmation="Remove more than half the questions?"
    if removed and t.budget:
        t.budget = sum(q.minutes for q in t.items) or None
    if len({q.id for q in t.items})!=len(t.items):
        raise ValueError("Unexpected duplicated question IDs. Retry.")
    if t.budget and t.budget>5400:
        raise ValueError("Maximum interview time exceeded.")
    if t.model_dump()==original.model_dump():
        return {"reply":"No draft changes needed."}
    for q in t.items:
        if not q.locked and not getattr(q,"rubric",None):
            for key,value in grading(q.model_dump()).items():
                setattr(q,key,value)
    if plan.assumptions:
        changes.append("Assumed " + ", ".join(plan.assumptions))
    if any(q.kind=="code" and not getattr(q,"verified",False) for q in t.items):
        changes.append("Review coding tests before approval")
    details=". ".join(changes)
    mins=sum(q.minutes for q in t.items)
    summary=f"{len(t.items)} questions · {mins} min"
    if plan.replyLanguage=="hinglish":
        summary=f"Draft mein {len(t.items)} sawaal hain, total {mins} min."
    if plan.replyLanguage=="hi":
        summary=f"ड्राफ़्ट में {len(t.items)} सवाल हैं, कुल {mins} मिनट।"
    return dict(draft=t.model_dump(include={"role","items","count","budget","preferences","last","interviewLanguage"}),
                confirm=confirmation,changes=changes,reply=details+". "+summary)
