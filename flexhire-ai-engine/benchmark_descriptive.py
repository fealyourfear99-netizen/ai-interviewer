"""Opt-in synthetic Groq benchmark. Expected verdicts never enter the request."""
import argparse
import hashlib
import itertools
import json
from pathlib import Path
import random
import re
import time
from collections import Counter
from engine import groq

ROOT = Path(__file__).parent
PROMPT = (ROOT/"engine/prompts/outcome.v1.md").read_text(encoding="utf8")
SYSTEM = PROMPT + """
Return a JSON object mapping each response ID to exactly one verdict. All responses are independent candidates. Evaluate in isolation. Never compare or transfer claims between responses."""


def dataset():
    groups=[]
    for i,line in enumerate((ROOT/"docs/descriptive.txt").read_text(encoding="utf8").splitlines()):
        if not line.strip():
            continue
        question, *parts=line.split("|")
        assert len(parts)==12, (question,len(parts))
        left,right,wrong_left,wrong_right=parts[:4],parts[4:8],parts[8:10],parts[10:]
        rows=[]
        rng=random.Random(42891+i)
        for a,b in itertools.product(left+wrong_left,right+wrong_right):
            if a in wrong_left and b in wrong_right:
                continue
            label="incorrect" if a in wrong_left or b in wrong_right else "strong"
            rows.append((" ".join(rng.sample([a,b],2)),label))
        rows.extend((s,"partial") for s in left+right)
        rng.shuffle(rows)
        groups.append((question,rows))
    assert len(groups)==26 and len({answer for _,rows in groups for answer,_ in rows})==1040
    return groups


def evaluate(question,rows):
    answers={f"a{i}":a for i,(a,_) in enumerate(rows)}
    schema=dict(title="Verdicts",type="object",additionalProperties=False,required=list(answers),
                properties={k:dict(type="string",enum=["strong","partial","incorrect","unclear"]) for k in answers})
    raw=groq.request(SYSTEM,dict(question=question,responses=answers),schema,3000,0)
    if not isinstance(raw,dict) or set(raw)!=set(answers):
        raise ValueError("invalid verdict map")
    return [raw[k] for k in answers]


def run(path):
    data=dataset()
    digest=hashlib.sha256(json.dumps([groq.MODEL,SYSTEM,data]).encode()).hexdigest()
    cache=json.loads(path.read_text()) if path.exists() else dict(digest=digest,results={})
    assert cache["digest"]==digest
    scores=Counter()
    totals=Counter()
    last=0
    for i,(question,rows) in enumerate(data):
        key=str(i)
        if key not in cache["results"]:
            time.sleep(max(0,14-(time.monotonic()-last)))
            last=time.monotonic()
            for attempt in range(4):
                try:
                    cache["results"][key]=evaluate(question,rows)
                    break
                except ValueError as e:
                    wait=re.search(r"Retry in (\d+) seconds",str(e))
                    if not wait or int(wait[1])>120 or attempt==3:
                        print("Stopped at",i,str(e)[:100],flush=True)
                        raise SystemExit(2)
                    time.sleep(int(wait[1])+1)
                    last=time.monotonic()
            path.write_text(json.dumps(cache,indent=2))
        outcomes=cache["results"][key]
        assert len(outcomes)==len(rows)
        correct=0
        for (_,label),actual in zip(rows,outcomes):
            scores[label]+=int(label==actual)
            totals[label]+=1
            correct+=int(label==actual)
        print(i,correct,"/40",sum(scores.values()),"/",sum(totals.values()),flush=True)
    print(dict(scores),dict(totals))
    return sum(scores.values())/sum(totals.values())


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--results",type=Path,required=True)
    raise SystemExit(0 if run(parser.parse_args().results)>.9 else 1)
