from pathlib import Path
from typing import Literal
import json,re,subprocess,sys,threading
from fastapi import FastAPI,HTTPException, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware
from pydantic import BaseModel, Field, ConfigDict
from intelligence import public_repo, provider, questions, examples, generate, strings
from planner import extract, coding, spoken, BANK
from judge import parse

ROOT=Path(__file__).parent
from contextlib import asynccontextmanager, suppress
import asyncio
from engine import timing

@asynccontextmanager
async def lifespan(app):
    async def deadlines():
        while True:
            await asyncio.sleep(0.5)
            resume.sweep()
    resume.restore(Question)
    task=asyncio.create_task(deadlines())
    try:
        yield
    finally:
        task.cancel()
        with suppress(asyncio.CancelledError):
            await task

app=FastAPI(lifespan=lifespan,docs_url=None,redoc_url=None,openapi_url=None)
app.add_middleware(TrustedHostMiddleware,allowed_hosts=['localhost','127.0.0.1','testserver'])
slots=threading.BoundedSemaphore(2)

@app.middleware('http')
async def local_only(req:Request,next_handler):
    origin=req.headers.get('origin')
    if req.method=='POST' and ((origin and origin!=str(req.base_url).rstrip('/')) or
         req.headers.get('content-type','').split(';')[0]!='application/json' or
         not req.headers.get('content-length','').isdigit() or int(req.headers['content-length'])>300000):
        return JSONResponse({'detail':'Use this local planner with JSON under 300 KB.'},403)
    try:
        res=await next_handler(req)
    except ValueError:
        return JSONResponse({"detail":"Unable to complete this request. Retry or add questions manually."},422)
    if req.url.path=="/" and not req.cookies.get("studio_session"):
        res.set_cookie("studio_session",secrets.token_urlsafe(32),httponly=True,samesite="strict")
    res.headers['Content-Security-Policy']="default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'"
    if req.url.path=="/kernel.html":
        res.headers["Content-Security-Policy"]="default-src 'none'; script-src 'nonce-localKernel' blob: 'unsafe-eval'; worker-src blob:; frame-ancestors 'self'"
    res.headers['Referrer-Policy']='no-referrer'
    res.headers['Cache-Control']='no-store'
    return res

class Text(BaseModel):
    text:str=Field(min_length=1,max_length=3000)
    stage:Literal['role','count','build']='build'

class Case(BaseModel):
    input:str=Field(max_length=3000,min_length=1)
    expected:str=Field(max_length=3000,min_length=1)

class Run(BaseModel):
    tests:list[Case]=Field(min_length=1,max_length=12)
    code:str=Field(min_length=1,max_length=20000)

class Generate(BaseModel):
    role:str=Field(min_length=1,max_length=120)
    count:int=Field(ge=1,le=30)
    offset:int=Field(ge=0,le=30,default=0)
    brief:str=Field(max_length=3000,default='')
    previous:list[str]=Field(default=[],max_length=30)
    kind:Literal['voice','code']='voice'
    basic:bool=False

from engine import jd, resume, question_quality

app.post("/api/quality/outline")(question_quality.outline)
app.post("/api/quality/generate")(question_quality.build)
app.post("/api/quality/review")(question_quality.inspect_draft)

app.post('/api/jd/analyze')(jd.analyze)
app.post('/api/jd/questions')(jd.build)
app.post('/api/jd/map')(jd.map_questions)

from engine import formats
app.post('/api/formats/recommend')(formats.recommend)
app.get("/api/workspaces")(formats.capabilities)
app.post("/api/workspaces/hint")(formats.hint)
@app.get("/python/{asset}")
def python_asset(asset:str):
    from fastapi.responses import FileResponse
    if asset not in formats.ASSETS or "notebook" not in formats.capabilities():raise HTTPException(404)
    return FileResponse(formats.RUNTIME/asset)
app.post('/api/formats/choices')(formats.choices)
app.post('/api/formats/sql')(formats.query)

class Question(formats.Settings):
    model_config=ConfigDict(str_strip_whitespace=True)
    id:str=Field(min_length=1,max_length=80)
    text:str=Field(min_length=3,max_length=3000)
    minutes:int=Field(ge=1,le=180)
    section:str=Field(default="",max_length=50)
    kind:Literal['voice','code','repo']
    tests:list[Case]=Field(default=[],max_length=12)
    repo:str=Field(default='',max_length=600)
    starter:str=Field(default='',max_length=20000)
    language:Literal['javascript','']=''
    locked:bool=False
    verified:bool=False
    penalty:int=Field(default=0,ge=0,le=100,strict=True)
    expectedAnswer:str=Field(default="",max_length=3000)
    marks:int|None=Field(default=None,ge=6,le=100)
    difficulty:Literal["easy","medium","hard"]
    source:str=Field(default='',max_length=200)
    skillId:str=Field(default='',max_length=60)
    sourceFiles:list[str]=Field(default_factory=list,max_length=8)
    expectedPoints:list[str]=Field(default_factory=list,max_length=6)
    followUps:list[str]=Field(default_factory=list,max_length=3)
    hint:str=Field(default='',max_length=400)

from engine import review
app.post('/api/proposal')(review.propose)
from engine.jd import Brief as JDModel
ResumeOptions=resume.Options
TimePolicy=timing.Policy
class Plan(BaseModel):
    adaptive:bool=False
    topicLimit:int=Field(default=2,ge=1,le=3)
    timing:TimePolicy=Field(default_factory=timing.Policy)
    shuffle:bool=False
    resume:ResumeOptions=Field(default_factory=resume.Options)
    jd:JDModel|None=None
    role:str=Field(min_length=1,max_length=120)
    count:int=Field(ge=1,le=30)
    items:list[Question]=Field(min_length=1,max_length=30)
    budget:int|None=Field(default=None,ge=1,le=5400)

def check_cases(cases):
    try:
        if not cases:raise ValueError()
        for case in cases:
            parse(case.input)
            parse(case.expected)
    except (ValueError,RecursionError):
        raise HTTPException(422,'Provide JSON input and expected output for each test. Wrap strings in double quotes.')

@app.get('/api/status')
def status():
    return {'provider':provider()}

class Chat(BaseModel):
    text:str=Field(min_length=1,max_length=3000)
    role:str=Field(default='',max_length=120)
    history:list[tuple[Literal['user','ai'],str]]=Field(default=[],max_length=6)

@app.post('/api/chat')
def chat(request:Chat):
    if provider()=='Manual':
        return {'reply':None}
    result=generate('Answer the latest message as FlexHire AI. Reply in English or Hinglish to match the speaker. Use prior messages for context. Keep it short. You have read-only access and cannot make changes. Never claim an action was completed. If unclear, ask for clarification. Return {"reply":"..."}.',
        {'latest':request.text[:1400],'role':request.role,'recent':[(who,t[:350]) for who,t in request.history]},strings('reply'),180)
    reply=result.get('reply') if isinstance(result,dict) else None
    return {'reply':reply[:1000] if isinstance(reply,str) else None}

@app.post('/api/parse')
def interpret(request:Text):
    result=extract(request.text,request.stage)
    if result['kind']=='voice' and coding(request.text,strict=True) and not re.search(r'without|no compiler|no coding|explain only',request.text,re.I):
        result['kind']='code'
    return result

@app.post('/api/generate')
def create(g:Generate):
    result=[]
    prev=list(g.previous)
    if g.kind=='code':
        tasks=[entry[1] for entry in BANK if re.search(entry[0],g.brief,re.I)]
        for i in range(g.count):
            q=coding(tasks[i] if i<len(tasks) else '',g.offset+i)
            if q['text'] in prev:
                q=next((coding('',j) for j in range(len(BANK)) if coding('',j)['text'] not in prev),None)
            if not q:break
            prev.append(q['text'])
            result.append(dict(**q,source='Verified examples'))
    else:
        for start in range(0,g.count,5):
            size=min(g.count-start,5)
            generated=questions(g.role,('Beginner. ' if g.basic else '')+g.brief,size,prev)
            for i in range(size):
                q=generated[i] if i<len(generated) else None
                source=provider()
                if q:
                    prev.append(q)
                    result.append(dict(text=q,kind='voice',source=source))
    return result

@app.post('/api/catalog')
def catalog(request:Text):
    return coding(request.text,strict=True)

@app.post('/api/examples')
def test_cases(request:Text):
    known=next((coding('',i) for i,b in enumerate(BANK) if request.text.strip().lower() in [b[1].lower(),b[2].lower()]),None)
    if known:return {'tests':known['tests'],'source':'Verified examples','prompt':known['text']}
    try:
        tests=[Case(**row) for row in examples(request.text)]
        if not 1<=len(tests)<=12:raise ValueError()
        check_cases(tests)
    except (TypeError,ValueError,HTTPException):
        raise HTTPException(422,'No valid examples available. Add JSON cases manually or retry with your input and output format.')
    return {'tests':tests,'source':provider()+' • review outputs'}

@app.post('/api/repository')
def repository(request:Text):
    try:return public_repo(request.text)
    except ValueError as e:raise HTTPException(422,str(e)[:200])
    except Exception:raise HTTPException(502,'GitHub could not be reached. Check your connection and retry.')

@app.post('/api/run')
def execute(request:Run):
    check_cases(request.tests)
    if not slots.acquire(blocking=False): raise HTTPException(429,'Runner busy. Try again.')
    try:
        payload=json.dumps(request.model_dump()).encode()
        proc=subprocess.run([sys.executable,'-I',str(ROOT/'judge.py')],input=payload,capture_output=True,timeout=6)
        return json.loads(proc.stdout)
    except (subprocess.TimeoutExpired,ValueError):
        raise HTTPException(422,'Runner stopped. Check time, recursion and memory use.')
    finally:slots.release()

@app.post('/api/approve')
def approve(plan:Plan):
    if not plan.role.strip() or len(plan.items)!=plan.count or len({q.id for q in plan.items})!=plan.count:
        raise HTTPException(422,'Finish the role and all questions first.')
    review.validate(plan.items)
    if plan.jd:jd.approved(plan.jd,plan.role,plan.items)
    for i,q in enumerate(plan.items,1):
        if question_quality.SENSITIVE.search(q.text):
            raise HTTPException(422, f"Remove personal questions unrelated to the job from Q{i}.")
        formats.validate(q)
        if q.kind=='code':
            check_cases(q.tests)
            if q.language!='javascript' or not q.starter:raise HTTPException(422,f'Check the compiler for Q{i}.')
        if q.kind=='repo' and q.repo == 'sample:invoice':
            if not q.files.get('src/cart.js') or (q.reviewPatch and 'subtotal + discount' not in q.files['src/cart.js']):
                raise HTTPException(422, f'Check the invoice sample files for Q{i}.')
        elif q.kind=='repo' and not re.fullmatch(r'https://github\.com/[\w.-]+/[\w.-]+/blob/[0-9a-f]{40}/[\w./-]+',q.repo):
            raise HTTPException(422,f'Analyze a public GitHub repository for Q{i}.')
    total=sum(q.minutes for q in plan.items)
    if plan.budget and total!=plan.budget:raise HTTPException(422,'Adjust the question times to match your total budget.')
    from engine.quality import grading
    data=plan.model_dump()
    for item,question in zip(data["items"],plan.items):
        item.update(formats.contract(question))
        item.update(grading(item))
        if item["kind"]=="code":
            item["verified"]=is_checked(item)
    policy=timing.plan_config(plan)
    data["timing"]={k:v for k,v in policy.items() if k!="total"}
    timing.allocate(data["items"],total*60-policy["resume"]-policy["closing"],[q.minutes for q in plan.items])
    data['candidateRoom'],data['reportKey']=resume.approve(plan)
    return dict(version=5,durationMinutes=total,totalMarks=sum(q["marks"] for q in data["items"]),**data)

from engine.turn import Turn
from engine.session import get_session
import secrets

@app.post("/api/turn")
def turn(request: Turn, http: Request):
    session_id=http.cookies.get("studio_session")
    message_id=http.headers.get("X-Message-Id","")
    if len(message_id)>80:
        raise HTTPException(422,"Invalid message ID.")
    try:
        return get_session(session_id or "local").run(request,message_id)
    except ValueError as exc:
        raise HTTPException(422, str(exc) if type(exc) is ValueError else "Unable to validate the requested edit.")

from engine.extras import install, is_checked
install(app)
resume.install(app)
app.mount('/', StaticFiles(directory=ROOT/'static',html=True))
