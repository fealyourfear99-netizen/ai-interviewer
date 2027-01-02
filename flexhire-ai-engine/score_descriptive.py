"""Recompute the confusion matrix from saved synthetic data without API calls."""
import json
import hashlib
from collections import Counter
from statistics import median

from benchmark_descriptive import ROOT, SYSTEM, dataset, groq


def summary():
    dataset_rows=dataset()
    result=json.loads((ROOT/"docs/descriptive-outcomes.json").read_text())
    expected_hash=hashlib.sha256(json.dumps([groq.MODEL,SYSTEM,dataset_rows]).encode()).hexdigest()
    if result["digest"]!=expected_hash:
        raise ValueError("Input version does not match saved predictions")
    matrix=Counter()
    topics=[]
    for i,(q,rows) in enumerate(dataset_rows):
        predicted=result["results"][str(i)]
        if len(predicted)!=len(rows):
            raise ValueError("Incomplete response list")
        matched=0
        for (_,expected),actual in zip(rows,predicted):
            matrix[expected,actual]+=1
            matched+=int(expected==actual)
        topics.append((matched,q))
    labels=["strong","partial","incorrect"]
    n=sum(matrix.values())
    correct=sum(matrix[x,x] for x in labels)
    print(f"Grouped verdict agreement {correct}/{n} ({correct/n:.2%})")
    print("Expected vs predicted",*labels,"unclear")
    for x in labels:
        print(x,*[matrix[x,y] for y in labels+["unclear"]])
    for matched,question in sorted(topics):
        if matched<36:
            print(f"{matched}/40 {question}")
    single=json.loads((ROOT/"docs/individual-outcomes.json").read_text())
    if len(single)!=15 or len({(row["case"],row["expected"]) for row in single})!=15:
        raise ValueError("Incomplete individual checks")
    hits=sum(row["expected"]==row["outcome"] for row in single)
    times=[row["ms"] for row in single]
    print(f"Individual agreement {hits}/15 ({hits/15:.2%}), median {median(times)} ms, max {max(times)} ms")
    return correct/n>.90 and hits/15>.90


if __name__=="__main__":
    raise SystemExit(0 if summary() else 1)
