"""Fresh single-turn checks through the same controller used during an interview."""
import argparse
import json
import random
import time
from pathlib import Path

from app import Question
from engine import controller, groq, resume
from intelligence import provider

CASES = [
    ("Explain what a database transaction does and what rollback means.",
     "A transaction groups operations into an atomic unit. Rollback discards its uncommitted changes.",
     "A transaction groups multiple operations into an atomic unit.",
     "A transaction groups writes together. Rollback permanently commits those changes."),
    ("What is a cache hit and what is a cache miss?",
     "A hit means the requested entry is available in cache. A miss means the entry is absent or unusable.",
     "A hit means the requested data is already in cache.",
     "A hit means the data is missing. A miss means the cache served the requested value."),
    ("How do you remove duplicate rows in a SQL query result and sort by price highest first?",
     "I use SELECT DISTINCT to remove duplicates and ORDER BY price DESC to put the highest price first.",
     "I use SELECT DISTINCT to remove duplicate output rows.",
     "I use SELECT DISTINCT for duplicates and ORDER BY price ASC to show highest prices first."),
    ("Explain how a minimum heap is ordered and where its smallest value sits.",
     "Every parent is no greater than its children. The root contains a minimum value.",
     "The smallest element sits at the root.",
     "Every parent must be greater than both children and the largest value is at the root."),
    ("What is the difference between a process and a thread in terms of memory?",
     "Processes normally have separate address spaces. Threads within one process share its address space.",
     "Separate processes normally have independent virtual address spaces.",
     "Every thread always has an independent private address space while unrelated processes share a single heap."),
]


def assess(question,answer):
    source=Question(id="q1",text=question,kind="voice",minutes=3,difficulty="medium")
    q=dict(questionId=source.id,mode="voice",text=question,difficulty="medium")
    a=dict(ai=True,adaptive=True,clock=dict(spent=0,limit=180),turn=0,topics={},queue=[q],
           responses=[],memory=dict(turns=[dict(ref="T1",skill="Engineering")],doubts=[]))
    observations=[]
    def observe(name,payload,schema):
        result=resume.model(name,payload,schema)
        if result and result.questionId==payload["questionId"] and result.evidenceId==payload["evidenceId"]:
            observations.append(result.outcome)
        return result
    start=time.monotonic()
    probe,reason=controller.evaluate(a,q,source,answer,observe,resume.UNSAFE)
    return dict(outcome=observations[-1] if observations else "unavailable",probe=bool(probe),
                ms=round((time.monotonic()-start)*1000),route=reason)


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--results",type=Path,required=True)
    path=parser.parse_args().results
    if provider()!=groq.LABEL or path.exists():
        raise SystemExit("Need Groq and a new results path")
    rows=[(i,q,text,label) for i,(q,*answers) in enumerate(CASES)
          for text,label in zip(answers,("strong","partial","incorrect"))]
    random.Random(661).shuffle(rows)
    results=[]
    for i,q,text,label in rows:
        if results:
            time.sleep(6.1)
        result=assess(q,text)
        results.append(dict(case=i,expected=label,**result))
        path.write_text(json.dumps(results,indent=2))
        print(i,label,result["outcome"],result["ms"],flush=True)
    matched=sum(r["expected"]==r["outcome"] for r in results)
    print(matched,"/",len(results))
    raise SystemExit(0 if matched/len(results)>.9 else 1)
