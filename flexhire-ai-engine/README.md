# FlexHire AI Engine

Independent local recruiter studio and candidate interview engine covering handbook points 01 through 16. It opens directly in the prompt builder. The Create interview control also exposes Make interview via prompt. There is no login, production API, billing, Supabase connection, or public candidate link here.

## Local use

Run from this directory in PowerShell using the existing virtual environment.

```powershell
.\.venv\Scripts\python.exe start.py
```

Open [the local studio](http://127.0.0.1:8176). Keep the server on loopback. Stop with Ctrl+C. Offline mode supports manual entry and JD skill drafts. Browser speech preview depends on available device voices. Drafts and the most recently approved JSON snapshot live in the browser on this device. Clear site data to remove them. Edit brief updates future questions. Review plan exports the approved snapshot even if later edits change the draft.

1. Enter a role such as Backend Developer.
2. Enter five questions in 25 minutes or paanch sawaal. A total time is divided over remaining slots. Each question can be retimed.
3. Choose manual or AI drafting, a coding task or a public repository. Try Two Sum compiler 15 minutes. Use Outline to edit, reorder or remove. In chat try Q1 10 minutes.
4. For a coding task use a JavaScript solve(input) function with one JSON input and a JSON return value. Add cases manually or select Generate tests. Known tasks get deterministic cases. Review all model-generated cases before using them. Run tests uses separate, time-limited QuickJS contexts without host bindings in a local child process. This preview runner is for trusted local use. A public deployment needs dedicated sandboxing, authentication and quotas.
5. For a public GitHub URL the API reads the file tree and one eligible source file. The task links to a pinned revision. The assistant supplies two high-level hints. It does not clone, execute, grade, or modify a repository.
6. Review and approve the plan. The export is recruiter-only. It contains expected outputs.

## Model settings

No automatic model downloads or installs. Default startup leaves inference off. After explicit operator approval the optional Windows launcher accepts --qwen with the local models folder. It sets a Windows Job Object hard cap of 8 percent before starting the model, limits inference and batch processing to one thread, and refuses to start without a verified cap. The short local test did not produce a complete answer within about one minute. Model output quality is unverified. For slow or unavailable generation, the UI labels fallback content. The local model runtime and weights are excluded from version control. The original Python llama binding is unused.

If separately configured, --ollama uses the operator's existing local Ollama service and OLLAMA_MODEL. An external Ollama process does not inherit the Windows CPU cap. Leave this off under a CPU budget.

## Checks

```powershell
.\.venv\Scripts\python.exe -m pytest -q test_studio.py
.\.venv\Scripts\python.exe ui_check.py
```

Browser checks use an isolated headless Chrome profile and require the running model-off studio. Screenshots are written to the Windows temporary directory. These tests cover functionality, not AI evaluation accuracy.

## Groq chat
Use a Groq Free Plan project. Set STUDIO_GROQ_KEY in the ignored .env and refresh the page.
The studio uses GPT-OSS 120B when this key exists. Groq receives messages, context and generation requests.
Confirm your plan in the console. The API key does not identify billing tier.
Clear the setting and refresh to switch back. STUDIO_OFFLINE=1 disables both cloud adapters.
The manual check_provider.py makes real synthetic requests. For offline tests set STUDIO_OFFLINE=1 before starting the server and test process.

## Question review and local publishing

Confirm minutes and level for generated questions. Manual questions use the editor. Use All levels for drag and drop or the move buttons. Lock protects an item from direct edits and shuffling. AI suggestions go into the editor for review. Always recheck coding tests after rephrasing.

Publish & export creates a temporary local room and a JSON file containing private recruiter material. Share only the candidate view in a separate browser profile. This prototype has no separate authenticated recruiter accounts. Room data is in process memory for up to two hours of access or until restart. The latest room is linked from the draft. Use the menu for up to ten locally saved versions, subject to browser storage. Restoring a version changes the draft only.

A recruiter marks answered core questions correct or incorrect under Reports. Incorrect answers deduct the configured amount. Skips earn zero. Resume questions stay outside the core score. Time allocations follow the approved timing policy.

## Point 05 / Answer formats

Automatic detection runs locally on the expected output and wording. Check format with AI sends the question and output hint to the configured provider. Confirm suggestions before accepting. Confidence labels are heuristic. Enter only candidate-visible instructions in the output hint. Keep model answers private. Multi-select requires all and only the correct choices. Review generated answer keys before publishing.

Local readiness contract for a future client, not connected to the main app. Start and answer return an opaque session (at start), a turn number and awaitingReady. The local client calls POST /api/candidate/ready with session and turn after mounting the workspace. A future client must wait for its own ready event before this call. Repeat for every turn, including hybrid explanations. Answer with selected (zero-based indices) for choices or answer (string) for other modes. Empty means skip. Candidate practice uses only the active question and accepts code, session and turn. SQL runs against small read-only SQLite sample tables, JavaScript uses solve(input). Practice results are advisory. Spoken, written, SQL, repository and programming work require recruiter grading. The time budget is shared by both hybrid stages.

## Point 06 / Standalone workspaces

Use STUDIO_SUPPORTED_MODES as a comma-separated local capability list. Default includes available built-ins. The host can later supply its own list through this adapter. Unsupported modes require a recruiter-approved written backup or publishing fails. Use only synthetic or authorised data. Same-tab storage recovers current edits while the local room and browser session survive. Closing the tab, clearing storage or restarting the server can lose progress.

Python uses the pinned npm runtime under runtime/ (npm ci --ignore-scripts in that directory on another machine). An opaque sandbox iframe starts a worker with local assets on Run all. Standard library, csv, statistics and chart(labels,values) are available. Cells run sequentially in a fresh environment. No pip, host files or network. The worker has a wall timeout but no dedicated browser memory quota. The repository workspace edits filtered excerpts, never runs imported repositories or writes to GitHub. Candidate-provided work and outputs require recruiter review. SQL uses in-memory tables. Approach hints select from fixed coaching prompts. This is a local pilot, not an isolation boundary for untrusted public hosting.

## Point 07 / Interview timing

Review the timing policy at Finish interview. Minutes are relative weights within the approved total. By default closing reserves 5% up to 30 seconds. Resume questions reserve 20% up to five minutes when enabled. If no relevant claims are found their reserve goes back to the core. Adjacent questions with the same section label share a deadline in section mode. In flexible mode unused time carries forward. Strict mode discards it. Resume probes and hybrid explanations share the parent deadline, and are skipped with less than 15 seconds left.

The first ready request starts the server monotonic clock. AI follow-up processing pauses it. The optional network allowance applies to heartbeat gaps beyond eight seconds, capped across the whole attempt. A missed heartbeat cannot prove why a connection stopped. The server expires answers independently of the browser, using only acknowledged checkpoints. Closing is an ungraded thank-you period after answers freeze. Same-tab recovery needs a valid local room. Use one server process per journal.


## Point 08 / Interview controller

Windows startup uses the signed-in user's DPAPI profile and an ignored SQLite recovery journal under runtime. Use the same Windows profile, working directory, origin and tab to resume. The timer includes server downtime. Local test and online rooms use separate files. Other operating systems use in-memory sessions. Run only one process per journal. The app never stores a resume PDF here. It can retain evidence, approved plans, drafts, answers and decision logs until expiry. Expired entries are purged on startup and during normal operation.

Answer requests have a turn and an optional eventId unique within the session. An exact retry after acceptance returns its receipt. Concurrent or stale submissions cannot advance twice. The controller owns the transitions; model suggestions are advisory. Adaptive core probes require recruiter opt-in and candidate consent. They use excerpts from up to four earlier spoken or written responses, never change the original score budget and do not make hiring decisions. Resume follow-ups use the separate resume policy. No LangGraph dependency is required for this bounded graph.

## Point 09 / Interview memory

Open Interview reports, expand an attempt and choose Interview memory. Turn buttons open the original question and submitted answer, including separate probes and acknowledged responses frozen at timeout. Search filters the current attempt. Skill labels use approved skill IDs, then the first recognized skill in the question or the section. Coverage counts responses. First-person excerpts and clarification flags require human review and do not change grades.

The adaptive controller sends up to two recent and two earlier relevant excerpts to the selected assessment provider when AI is enabled. The local ranking uses sparse keyword vectors, a small synonym list and cosine similarity. This can miss paraphrases and uncommon languages. Prior excerpts have a combined 1,920-character text budget. Skips, flagged text and code submissions are excluded from recall. One related strong answer can trigger a single revisit of a pending clarification, subject to the existing topic and time limits.

Memory shares the attempt's encrypted Windows SQLite journal and the room's expiry. Rooms start with a two-hour lifetime that can extend for long interviews. Completed memory is kept with the latest ten reports until room expiry. No separate vector service or cross-attempt search. For sessions started before this update, detailed memory starts with the next submitted answer. Old grading records remain accessible.

## Points 10–16 / Adaptive questions and performance review

Finish interview lets the recruiter set one to three probes per topic. One probe per core spoken or written question shares its original deadline. Resume and hybrid phases keep their own limits. Approved questions and marks stay fixed. Adaptive AI requires candidate consent. A checked incomplete transcript is excluded from automatic assessment. Verify the text before clearing the flag.

With an existing local Ollama installation, set OLLAMA_MODEL to an installed Qwen tag and STUDIO_LOCAL_ONLY to 1 before launching. This selects the loopback provider for generation, with one inference thread. No automatic downloads. Local mode does not guarantee a CPU percentage limit. Invalid assessment IDs get one retry. Missing evidence and model failures stay with the reviewer.

Open Interview reports and expand Performance review. Subjective AI excerpts remain provisional. Test results cover only approved inputs. Complexity notes are heuristic, not measured runtime. Timed out code is stored for review without executing inside the deadline sweep. Use Related approved questions to compare the same role and difficulty within the current approved plan. Local keyword vectors are adequate for this catalog of up to 30 questions. Similarity never affects marks.

Reviewer corrections require a reason and an evidence turn. Grade changes have a separate history. The JSON export includes confidential original responses and test cases. Keep it private. Integrity signals are separate. No team service receives this file automatically.

Run benchmark_review.py with the studio interpreter to evaluate 20 synthetic JavaScript submissions. An independent reviewer can fill human_rating and reason in docs/mock-human-review.csv using Met, Partial, Needs work or Insufficient evidence. Rerun to compare. Inspect disputed IDs in docs/mock-evidence.json. No human labels are supplied by the engine.

### Mixed candidate interview (CR01)

The recruiter approves a format per item. For an unclear custom prompt, choose **Edit → Answer format** and review the resources before approving. `static/formats.js` suggests formats. `engine/formats.py` checks the supported modes and projects candidate-visible data. The room uses the approved `mode` received from `candidate/ready`, including follow-ups and approved written backups. It never guesses again from the question text.

- Add a new mode to the server validator, candidate projection, recruiter choices and `roomModes` in `static/workspaces.js`. Define how to save, resume and review answers. Keep test keys and rubrics server-side.
- Spoken turns use browser speech synthesis and opt-in browser dictation. Word timing is estimated if the browser emits no boundaries. Check microphone and language support on a target device before release.
- JavaScript custom input runs separately from the recruiter's cases. Repository work edits the approved excerpts only.
- Run `TEST_ROOM=1 node tests/test_studio.mjs` from the repository root with Studio Python dependencies, Playwright and Chromium installed. Set `STUDIO_PYTHON` to the virtual environment's Python. The localhost test uses synthetic interviews, simulated speech and in-memory SQLite. Set `ROOM_SHOTS=1` for screenshots under `/tmp`.

### Combined workspaces (CR03)

In the question editor, try “Analyze monthly sales data, chart revenue and present your findings.” Automatic matching uses the expected output first. For an unclear question with a configured model, leaving the question field can request a recommendation using only the question and expected output. You can also use **Combine tools** or **Check format with AI**. Offline matching and manual selection work without provider keys.

1. Select two or more tools. A chart uses a spreadsheet. The optional starter data takes one label and number per line, for example `North, 120`. Limit 20 rows.
2. Choose **Preview workspace** and try the tools. Preview edits are disposable. Approve the workspace, save the question and review the interview. Reapprove after changing the question, expected output, tool set or starter data.
3. Candidates can jump between tools. The chart follows the sheet. The calculator is scratch space. Diagram, email draft, notes, sheet, chart type and voice transcript are saved as a single response. The recruiter grades that question once.

The server accepts only built-in tools and validated response data. Code, SQL, notebooks and repository tasks keep their dedicated workspaces. A layout snapshot checks that the approval is current. The authenticated recruiter API enforces who can publish.

For local testing run the offline Studio on port 8177, then run `python check_workbench.py` with Chrome and Playwright installed. From the repository root, install the pinned notebook runtime with `npm ci --prefix flexhire-ai-engine/runtime` and use `TEST_ROOM=1 node tests/test_studio.mjs` with STUDIO_PYTHON pointing to the engine environment. Both tests use synthetic content. The provider proposal and speech interactions are simulated.
