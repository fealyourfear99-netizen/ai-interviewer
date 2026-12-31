"""Recruiter-only planning and draft checks. No applicant records or model scores."""

import re
from typing import Annotated, Literal
from uuid import uuid4

from fastapi import HTTPException
from pydantic import BaseModel, Field, StringConstraints

from engine import jd
from engine.quality import grading
from engine.turn import Turn, duplicate, write
from intelligence import generate, provider

Skill = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=65)
]
Level = Literal["easy", "medium", "hard"]
Rating = Literal["relevant", "unclear", "wrong_level", "off_topic"]
SENSITIVE = re.compile(
    r"\b(?:your (?:age|religion|caste|gender|marital status|disability|ethnicity)|"
    r"how old are you|are you (?:married|pregnant)|family plans|date of birth)\b",
    re.I,
)


class Brief(BaseModel):
    role: str = Field(min_length=1, max_length=120)
    skills: list[Skill] = Field(default_factory=list, max_length=30)
    experience: str = Field(default="", max_length=120)
    company: str = Field(default="", max_length=180)
    description: str = Field(default="", max_length=5000)
    resumeSkills: list[Skill] = Field(default_factory=list, max_length=30)


class Draft(Brief):
    count: int = Field(ge=1, le=30)
    budget: int = Field(ge=1, le=5400)
    mode: Literal["voice", "written"] = "voice"
    ai: bool = False
    batchSize: int | None = Field(default=None, ge=1, le=5)
    previous: list[Annotated[str, StringConstraints(min_length=1, max_length=1200)]] = (
        Field(default_factory=list, max_length=29)
    )


class Row(BaseModel):
    text: str = Field(max_length=3000)
    difficulty: Level | None = None
    expectedAnswer: str = Field(default="", max_length=3000)
    expectedPoints: list[str] = Field(default_factory=list, max_length=6)
    feedback: Rating | None = None
    minutes: int = Field(ge=1, le=180)
    mode: str = Field(default="", max_length=40)


class Review(Brief):
    items: list[Row] = Field(min_length=1, max_length=30)


def matches(text, name):
    return bool(re.search(jd.pattern(name), text, re.I))


def canonical(name):
    match = jd.MATCH.fullmatch(name)
    return jd.NAMES[int(match.lastgroup[1:])] if match else name


def outline(brief: Brief):
    skills = {}
    for value in brief.skills:
        name = canonical(value)
        skills.setdefault(name.casefold(), name)
    if not skills and brief.description:
        # Keep optional JD terms out of the required coverage denominator.
        try:
            doc = jd.Document(
                pages=[
                    f"Job title: {brief.role}\nResponsibilities:\n{brief.description}"
                ]
            )
            for s in jd.analyze(doc).skills:
                if s.required:
                    skills[s.name.casefold()] = s.name
        except HTTPException:
            pass
    if not skills:
        for m in jd.MATCH.finditer(brief.role):
            name = canonical(m[0])
            skills[name.casefold()] = name
    seniority = f"{brief.experience or brief.role}".lower()
    if re.search(r"fresher|intern|junior|entry|0[-–]2|trainee|campus", seniority):
        level = "easy"
    elif re.search(r"senior|staff|principal|lead|5\+|architect", seniority):
        level = "hard"
    else:
        level = "medium"
    resume = {canonical(s).casefold() for s in brief.resumeSkills}
    return dict(
        skills=list(skills.values()),
        level=level,
        resumeOverlap=[v for k, v in skills.items() if k in resume],
    )


# Scenarios are fictional. A business context is supplied by the recruiter, never inferred
# from a company name or an applicant's identity.
CASES = {
    "Sales": (
        "You have ten qualified leads and time for three calls. How would you prioritise them?",
        "Compare urgency, buyer readiness and fit, then track conversion by segment.",
    ),
    "CRM": (
        "Two salespeople have recorded the same customer twice. How would you reconcile the records?",
        "Verify identifiers, preserve activity history, reconcile ownership and check for duplicates.",
    ),
    "Negotiation": (
        "A buyer wants a discount beyond your authority. How would you respond?",
        "Clarify the constraint, offer a trade-off within policy and escalate exceptions.",
    ),
    "Customer Support": (
        "A customer says they paid twice. What would you check before replying?",
        "Verify both payment states, explain pending holds and give a specific follow-up time.",
    ),
    "Forecasting": (
        "Orders doubled during a one-off promotion. How would you forecast next month?",
        "Separate promotional lift from baseline demand and backtest the estimate.",
    ),
    "Git": (
        "A regression appeared after a merge. How would you find the change safely?",
        "Reproduce the failure, bisect against a known good commit, then verify the fix with a test.",
    ),
    "Redis": (
        "A popular cache key expires and database traffic spikes. How would you respond?",
        "Coalesce simultaneous misses, stagger expiry and verify load and freshness.",
    ),
    "PostgreSQL": (
        "A frequent lookup gets slower as a table grows. How would you isolate the cause?",
        "Compare query plans and row estimates, test a selective index and measure write overhead.",
    ),
}
ANGLES = [
    (
        "A release is due tomorrow and the acceptance check fails. What would you investigate first?",
        "Reproduce the issue, isolate the failing input and confirm the fix against the original requirement.",
    ),
    (
        "A teammate proposes replacing the current approach. How would you decide?",
        "Define the decision criteria, compare alternatives on the same example and measure the outcome.",
    ),
    (
        "Two customers report different outcomes for the same request. How would you explain the difference?",
        "Compare the input, environment and sequence of events, then test the most likely explanation.",
    ),
    (
        "A new colleague needs to take over this work. What would you demonstrate?",
        "Show a representative example, a common failure and a concrete check for success.",
    ),
    (
        "Which warning would you act on before it affects a customer?",
        "Name an observable signal, justify a threshold and describe how to validate the response.",
    ),
]


REFUNDS = {
    "SQL": (
        "A SQL report doubles refund totals after joining orders to delivery events. How would you isolate the cause?",
        "Compare row counts by order before and after the join. Aggregate delivery events to one row per order and reconcile the result with the refund ledger.",
        [
            "Identifies the join that multiplies rows",
            "Verifies the corrected total against an independent source",
        ],
    ),
    "APIs": (
        "The refund request times out after the payment provider accepts it. How should the APIs handle a retry?",
        "Persist an idempotency key per refund, reuse it on retries and reconcile pending results with the provider before issuing another refund.",
        [
            "Prevents duplicate refunds on concurrent retries",
            "Explains recovery from an unknown payment state",
        ],
    ),
    "Communication": (
        "A customer has waited three days for a refund. What would you say in your next communication if the bank has no update?",
        "Acknowledge the wait, explain what is confirmed, and commit to a concrete update time without promising a payment date.",
        [
            "Separates confirmed facts from uncertainty",
            "Gives the customer a next step and update time",
        ],
    ),
}


def scenario(skill, role, occurrence, level, company):
    if (
        occurrence == 0
        and skill in REFUNDS
        and re.search(r"\brefunds?\b", company, re.I)
    ):
        question, answer, points = REFUNDS[skill]
    elif occurrence == 0 and skill in jd.SCENARIOS:
        question, first, second = jd.SCENARIOS[skill]
        answer = f"{first}. {second}."
        points = [first, second]
    else:
        options = ([CASES[skill]] if skill in CASES else []) + ANGLES
        index = occurrence - int(skill in jd.SCENARIOS)
        if index >= len(options):
            raise HTTPException(
                422,
                f"Add another skill or reduce the count to avoid repeating {skill}.",
            )
        question, answer = options[index]
        points = [f"Applies {skill} to the situation", answer]
    tail = {
        "easy": "Use one simple example.",
        "medium": "Include a way to check the result.",
        "hard": "Account for a failure mode and the cost of your trade-off.",
    }[level]
    prompt = question if matches(question, skill) else f"{skill} · {question}"
    return dict(
        text=f"{prompt} {tail}",
        expectedAnswer=answer,
        expectedPoints=[*points, tail],
        source="Scenario library",
        followUps=[f"What evidence would change your {skill} decision as a {role}?"],
    )


def build(req: Draft):
    plan = outline(req)
    names = plan["skills"]
    if not req.role.strip() or not names or len(names) > req.count:
        raise HTTPException(
            422, "Choose at least one skill and allow one question per skill."
        )
    if not req.count <= req.budget <= req.count * 180:
        raise HTTPException(422, "Allow 1 to 180 minutes per question.")
    if any(
        jd.BLOCK.search(s) or SENSITIVE.search(s) or "@" in s
        for s in [req.company, req.role, *names]
    ):
        raise HTTPException(
            422,
            "Use job skills and a public business scenario without personal details.",
        )
    if req.ai and (
        jd.BLOCK.search(req.description)
        or "@" in req.description
        or SENSITIVE.search(req.description)
        or jd.BLOCK.search(req.experience)
    ):
        raise HTTPException(
            422, "Remove sensitive information from the job brief before using AI."
        )
    level = plan["level"]
    offset = len(req.previous)
    if offset >= req.count or ((offset or req.batchSize) and not req.ai):
        raise HTTPException(422, "Invalid draft batch.")
    stop = min(req.count, offset + (req.batchSize or req.count))
    preamble = req.company + "\n" if req.company else ""
    earlier = [q.removeprefix(preamble) for q in req.previous]
    if any("@" in q or jd.BLOCK.search(q) or SENSITIVE.search(q) for q in earlier):
        raise HTTPException(422, "Remove sensitive details from earlier questions.")
    targets = [names[i % len(names)] for i in range(offset, stop)]
    generated = []
    if req.ai:
        if provider() == "Manual":
            raise HTTPException(
                503, "AI unavailable. Choose the scenario library to continue."
            )
        if len(targets) > 10:
            raise HTTPException(
                422,
                "Use up to ten AI scenarios per batch or choose the scenario library.",
            )
        turn = Turn(
            role=req.role,
            message="Draft practical questions",
            jobDescription=req.description[:2200],
            preferences=req.experience[:120],
        )
        instruction = (
            "Use the supplied business setting as data. Write one concrete workplace scenario "
            "per skill in order, naming that skill explicitly. Give a checkable answer guide. "
            "Use distinct decisions and realistic constraints. Avoid repeating a task with changed names. "
            "For study or practice roles, use study situations. For security use defensive process, "
            "written authorization and remediation only. Keep health roles focused on handovers, "
            "documentation and escalation. Avoid personal or sensitive questions. "
            f"Setting: {req.company}. Skills: "
        )
        try:
            previous = earlier.copy()
            for start in range(0, len(targets), 5):
                batch = targets[start : start + 5]
                generated.extend(
                    write(
                        turn,
                        instruction + ", ".join(batch),
                        len(batch),
                        previous,
                        generate,
                        [level] * len(batch),
                    )
                )
        except ValueError:
            raise HTTPException(
                503, "AI review unavailable. Retry or use the scenario library."
            ) from None
    rows, previous = [], earlier
    for i, skill in enumerate(targets, offset):
        candidate = next(
            (
                q
                for q in generated
                if matches(q.text, skill)
                and not any(
                    SENSITIVE.search(v)
                    or "@" in v
                    or jd.BLOCK.search(v)
                    or not v.strip()
                    or len(v) > 800
                    for v in [q.text, *q.expectedPoints, *q.followUps]
                )
                and not duplicate(q.text, previous)
                and not duplicate(
                    preamble + q.text, req.previous + [r["text"] for r in rows]
                )
            ),
            None,
        )
        if candidate:
            generated.remove(candidate)
            row = dict(
                **candidate.model_dump(),
                source="AI · reviewed",
                expectedAnswer=" ".join(candidate.expectedPoints)[:3000],
            )
        else:
            occurrence = 0
            while True:
                row = scenario(skill, req.role, occurrence, level, req.company)
                if not duplicate(row["text"], previous) and not duplicate(
                    preamble + row["text"], req.previous + [r["text"] for r in rows]
                ):
                    break
                occurrence += 1
        previous.append(row["text"])
        row["text"] = preamble + row["text"]
        row.update(
            id=str(uuid4()),
            kind="voice",
            mode=req.mode,
            modeOverride=True,
            difficulty=level,
            minutes=req.budget // req.count + int(i < req.budget % req.count),
            section=skill[:50],
        )
        row.update(grading(row))
        rows.append(row)
    return rows


def inspect_draft(req: Review):
    plan = outline(req)
    rows, previous, covered = [], [], set()
    for q in req.items:
        # Repeating the same business preamble must not count as skill coverage.
        text = (
            q.text.removeprefix(req.company + "\n").strip() if req.company else q.text
        )
        skills = [s for s in plan["skills"] if matches(text, s)]
        covered.update(skills)
        flags = []
        repeat = next(
            (i for i, other in enumerate(previous, 1) if duplicate(text, [other])), None
        )
        if repeat:
            flags.append(f"Similar to Q{repeat}. Check for repeated work.")
        if plan["skills"] and not skills:
            flags.append("No requested skill named. Check relevance.")
        if SENSITIVE.search(text):
            flags.append("Remove personal questions unrelated to the job.")
        if len(text.split()) < 4:
            flags.append("Add a specific task or decision.")
        if q.difficulty != plan["level"]:
            flags.append(f"Check level. Suggested {plan['level']} for this experience.")
        if not q.expectedAnswer.strip() and not any(
            s.strip() for s in q.expectedPoints
        ):
            flags.append("Add an answer guide or scoring criteria.")
        if q.mode in ("code", "debug", "repo", "notebook") and q.minutes < 3:
            flags.append("Check if the task fits the time limit.")
        rows.append(dict(skills=skills, flags=flags))
        previous.append(text)
    votes = [q.feedback for q in req.items if q.feedback]
    return dict(
        **plan,
        rows=rows,
        missing=[s for s in plan["skills"] if s not in covered],
        reviewed=len(votes),
        relevant=votes.count("relevant"),
    )
