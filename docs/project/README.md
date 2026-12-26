# FlexHire project tree

Start from the branch containing this guide. A pull from another branch does not include this work until it is merged. Run `npm run tree` for the live queue and `npm run tree -- status Q1` for a task. The original evidence at 23922b5 covers the coding preview only. The production release includes the tree and its history, without deploying those other preview features. The deployed admin view is `/admin?tab=tree`. The read-only endpoint reads the deployed Git snapshot, not an external database or a browser checkbox. Refresh after deployment. Verified owners, developers and administrators can read the same roadmap and history. Only me filters by the signed-in first name or an account-specific branch preference in this browser. This preference cannot grant access. The highlighted node is the next eligible task in each member’s queue, not a live presence indicator. Tree and List read the same data.

## Team assignments

| Member   | Difficulty | Responsibilities                                                 |
| -------- | ---------- | ---------------------------------------------------------------- |
| Aditya   | High       | Backend, database, coding, admin, billing                        |
| Piyush   | High       | AI interviews, scoring, reports, latency, integration milestones |
| Harshit  | Medium     | Voice, browser and camera events, release checks                 |
| Himanshu | Easy       | Website, sign-in, recruiter journeys, handoff checks             |

Difficulty describes the work and grants no admin permissions. Each group has one owner. For cross-team work, put prerequisite task IDs in `dependsOn` on the dependent task in catalog.json. For example, A03 needs P08. The tree derives the reverse links under Unlocks. Select Waiting to see blocked tasks. The queue skips them and the CLI refuses a pass until every prerequisite is verified. Reopening an upstream task requires retesting its previously verified dependents. To inspect dependencies and the owner, run `npm run tree -- status A03`.

## Before every task

1. Check `git status -sb`, the tracking branch and local edits. Fetch and fast-forward a clean branch with `git pull --ff-only`. Preserve other work. Read AGENTS.md and run `npm run tree`.
2. Read the last evidence and the task's pass condition. Pick the red item unless the user specifies a different task. Coordinate overlapping work with the listed teammate. Record blockers without claiming a pass. The queue is a recommended sequence, not an automatic job runner.
3. Work in a preview branch. Do not move the live domain, trigger paid services, use production candidate data or change infrastructure as part of a local test. Deepgram and production switch remain held. Verify assumptions against the current branch. The separate CI branch and uncommitted workstation changes are outside this baseline.

## Change and verify

- Add a failing test first for regressions. Use Node 22.12+ with npm ci. Run Prettier on changed source files, npm run typecheck, npm run build, npm test with isolated test secrets and no production DB. For the built admin UI, run node tests/project-tree-ui.mjs with the playwright package and Chromium installed. The UI test uses mocked HTTP responses. The security suite uses real local routes and disposable SQLite.
- Check the scope in the task. Static inspection cannot prove a live flow. Record provider, device, expected and observed outcome, environment and sanitized artifact reference when relevant. Never include credentials or personal data. Git evidence is a reviewer attestation, not tamper-proof certification.
- Commit implementation and tests first. Avoid staging generated frontend/public churn. With a clean implementation commit, run the appropriate command below, replacing the placeholders. The CLI binds proof to HEAD and appends a timestamp. Record only a pass you saw. For blocked or regressed tasks use reopen with a reason, failing step and next action.

```sh
TREE_AGENT="your name" npm run tree -- pass ID "command or test run, scope and observed result"
TREE_AGENT="your name" npm run tree -- reopen ID "failure or blocker, reproduction, next action"
npm run tree
node tests/project-tree.mjs
git add backend/src/admin/project/history.json
git commit -m "Record project verification and handoff"
git push -u origin HEAD
```

- Pull concurrent changes before publishing. Resolve history conflicts by retaining both entries and retesting disputed tasks. State the branch, commit, checks, outstanding risks and next ID. Push only the intended preview branch. If a push or test fails, say so. Never infer a deploy from a push.

## How to extend the plan

Edit backend/src/admin/project/catalog.json. Keep IDs stable. Add a branch with area, name, owner, path, source, links and tasks. Every task needs a unique id, title, how, check and stage. Set stage to Pending, Later, Research or On hold. Add any urgent ID to the priority list in tree.js. Do not rewrite history. A changed task definition invalidates old proof. A behavior change requires explicitly reopening affected tasks because code edits alone cannot determine changed behavior. Recheck dependencies after rollback. The PDF is a snapshot. The Git queue is current for its revision.

## Design decisions

Use React and Express as the starting point. Handbook references to FastAPI, language models, editors and speech libraries are options to evaluate, not required replacements. The durable target is Supabase PostgreSQL. The public UI and server-served admin share one backend authorization boundary. Restrict code execution to verified isolated environments. Store final answers and submitted revisions before scoring. Separate technical evidence, reviewer decisions and neutral integrity events. Keep exploratory biometric features on hold. Use the handbook's 20 interviews across five devices as a pilot and a separate human-rated benchmark for scoring. Neither sample certifies general hiring accuracy.

The source checklist IDs 1.1–8.8 retain their original baseline labels. P, V, H and A identify handbook tasks. I covers joint milestones. Q covers scoring and latency, D infrastructure and G handoff. The original 31 implementation/check marks and the stricter green proof count answer different questions. A held task is never selected automatically.

See [the architecture and build sequence](architecture.md) for page ownership, data flow, integration milestones and proposed pilot thresholds.
