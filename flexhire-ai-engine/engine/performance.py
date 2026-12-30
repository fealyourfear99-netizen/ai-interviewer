"""Grounded observations. No hiring decision or integrity signal enters this module."""
import hashlib
import re
from engine import memory
from engine.quality import grading

AXES = ("Correctness", "Reasoning", "Trade-offs")
RATINGS = ("Met", "Partial", "Needs work", "Review", "Insufficient evidence")


def criteria(q):
    points = [p["criterion"] for p in grading(q.model_dump())["rubric"]]
    return {
        "Correctness": "Address the approved requirements: " + " / ".join(points),
        "Reasoning": "Explain why the approach works with a concrete example or test.",
        "Trade-offs": "Compare alternatives, costs or limitations in this situation."
    }


def related(items, role, level, query, exclude="", rank=True):
    """Small approved catalog only. Never return a reference answer or a rating."""
    rows = [x for x in items if x["role"].strip().casefold()==role.strip().casefold()
            and x["difficulty"]==level and x["id"]!=exclude]
    if rank:
        v = memory.vector(query)
        rows = [x for x in rows if memory.similarity(v, memory.vector(x["text"]))>=.1]
        rows = sorted(rows, key=lambda x: memory.similarity(v, memory.vector(x["text"])), reverse=True)
    return [x["id"] for x in rows[:3]]


def inspect_code(source, text, revision, run=True):
    from app import execute, Run
    from fastapi import HTTPException
    clean = re.sub(r'//[^\n]*|/\*.*?\*/|"(?:\\.|[^"\\])*"|[‘\x27\x60][^\x27\x60]*[\x27\x60]', ' ', text, flags=re.S)
    structures = [name for name, pat in (("Map",r"\bMap\s*\("),("Set",r"\bSet\s*\("),
                   ("array",r"\bArray\b|\[|\.push\("),("sort",r"\.sort\s*\("),
                   ("recursion",r"\bsolve\s*\(.*\bsolve\s*\(")) if re.search(pat, clean,re.S)]
    result = dict(language=source.language, revision=revision, sha256=hashlib.sha256(text.encode()).hexdigest(),
                  signals=structures, total=len(source.tests), passed=None, failed=[], cases=[],
                  complexity="Not measured. Review growth with the candidate.")
    loops=len(re.findall(r"\b(?:for|while)\s*\(|\.(?:map|reduce|filter|forEach)\(",clean))
    if "sort" in structures:
        result["complexity"]="Sorting detected. Check the comparator and sorting cost before accepting a linear bound."
    elif "recursion" in structures:
        result["complexity"]="Recursive call detected. Review branching, depth and stack space."
    elif loops>1:
        result["complexity"]="Multiple iterations detected. Check whether loops are nested or sequential."
    elif loops:
        result["complexity"]="Iteration detected. Check the number of visits per input and auxiliary storage."
    if run and len(text)<=20000:
        try:
            rows=execute(Run(code=text,tests=source.tests))
            for i,(test,row) in enumerate(zip(source.tests,rows),1):
                ok=bool(row.get("ok"))
                result["cases"].append(dict(number=i,passed=ok,input=test.input,expected=test.expected,
                                            actual=row.get("actual"),error=row.get("error")))
                if not ok: result["failed"].append(i)
            if len(rows)==len(source.tests):
                result["passed"]=len(rows)-len(result["failed"])
        except (HTTPException,ValueError,OSError):
            pass
    return result


def focus(code):
    if code["failed"]:
        return "Case "+str(code["failed"][0])+" did not pass. Which edge condition would you check first?"
    if code["signals"]:
        return "Why did you choose "+code["signals"][0]+", and which input could challenge that choice?"
    return "Which boundary case would you use to check this implementation?"


def runtime(code, text):
    if re.search(r"\b(?:not|never|didn.t|failed)\b",text,re.I):return None
    if not re.search(r"\b(?:all (?:the )?(?:tests|cases) pass(?:ed)?|passed all (?:tests|cases)|no failed tests)\b",text,re.I):
        return None
    if code["passed"] is None: return "Test claim unverified"
    return "Matches approved tests" if not code["failed"] else "Check claim against failed cases"


def grounded(findings,answer,unsafe):
    accepted={}
    for f in findings:
        quote=f.quote.strip()
        if quote not in answer or unsafe.search(quote) or len(quote.split())<3:continue
        if f.axis=="Reasoning" and not re.search(r"\b(because|therefore|since|so that|kyunki|isliye|hence)\b|क्योंकि",quote,re.I):continue
        if f.axis=="Trade-offs" and not re.search(r"\b(but|instead|although|versus|trade.?off|however|lekin|rather|cost)\b|लेकिन",quote,re.I):continue
        if f.axis in accepted:continue
        accepted[f.axis]=dict(quote=quote,rating=f.rating)
    return accepted


def observation(axis, rows):
    usable=[r for r in rows if not r.get("incomplete") and not memory.skipped(r["answer"])]
    if not usable:return "Insufficient evidence","No complete submission available.",[]
    base=usable[0]
    if axis=="Correctness":
        if base.get("auto"):
            ok=base["auto"]=="correct"
            return ("Met" if ok else "Needs work"),("Matches" if ok else "Differs from")+" approved choices.",[base["ref"]]
        code=base.get("code")
        if code and code["passed"] is not None:
            n,total=code["passed"],code["total"]
            return ("Met" if n==total else "Partial" if n else "Needs work"),f"{n}/{total} approved tests passed. Limited to tested inputs.",[base["ref"]]
    else:
        usable=[r for r in usable if r["mode"] in ("voice","written","roleplay","email","custom","workspace","repo","notebook","whiteboard")]
    if not usable:return "Insufficient evidence","No explanation submitted.",[]
    finding=base.get("findings",{}).get(axis)
    if finding:
        return "Review","Provisional · "+finding["rating"]+" · compare with criterion: “"+finding["quote"]+"”",[base["ref"]]
    return "Review","Compare the original response with the approved criterion.",[x["ref"] for x in usable]


def refresh(report):
    items=report["criteria"]
    report["strengths"]=[x["id"] for x in items if x["rating"]=="Met"]
    report["improvements"]=[x["id"] for x in items if x["rating"] in ("Partial","Needs work")]
    report["unresolved"]=[x["id"] for x in items if x["rating"] in ("Review","Insufficient evidence")]
    report["skills"]={skill:{r:sum(x["skill"]==skill and x["rating"]==r for x in items)
                     for r in RATINGS} for skill in dict.fromkeys(x["skill"] for x in items)}
    return report


def build(room, result):
    turns=result["memory"]["turns"]
    items=[]
    for index,q in enumerate(room["private"].values(),1):
        rows=[x for x in turns if x["questionId"]==q.id and not x.get("resume")]
        if not rows:continue
        base=rows[0]
        for i,(axis,criterion) in enumerate(criteria(q).items(),1):
            rating,reason,refs=observation(axis,rows)
            items.append(dict(id=f"Q{index}.{i}", questionId=q.id,skill=base["skill"],axis=axis,
                              criterion=criterion,rating=rating,reason=reason,refs=refs,
                              sources=[x["ref"] for x in rows],origin="AI suggestion" if reason.startswith("Provisional") else "Rule"))
    for t in turns:
        if not t.get("resume") or t["phase"]!="resume":continue
        group=[x for x in turns if x.get("resume") and x["questionId"]==t["questionId"]]
        skipped=t.get("incomplete") or memory.skipped(t["answer"])
        items.append(dict(id="CV."+t["ref"],questionId=t["questionId"],skill=t["skill"],axis="Resume evidence",
            criterion="Check the candidate's contribution against the resume claim.",
            rating="Insufficient evidence" if skipped else "Review",
            reason="Review this response independently of the core score.",refs=[] if skipped else [t["ref"]],
            sources=[x["ref"] for x in group],origin="Rule"))
    return refresh(dict(criteria=items,history=[],version=0,role=room["role"]))
