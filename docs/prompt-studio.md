# Prompt interviews

Open /app/interviews?create=1 after recruiter login. Create, templates, edit and Round 2 open the same studio. Interview settings are collected in chat. Review the proposed questions, timings and levels, then save. The website creates ordinary invitation links. The Performance review action opens the latest 20 completed attempts. Existing standard interviews run in their original mode until explicitly edited and saved.

## Combine tools in one question

1. In the question editor, choose **Combine tools**. Select at least two tools. Chart automatically adds Spreadsheet. Removing Spreadsheet also removes Chart.
2. For a sales exercise, select Spreadsheet, Chart, Calculator and Voice. Enter one label and number per line, for example `April, 8400` and `June, 12600`. Use plain numbers without thousands separators.
3. Choose **Preview workspace**. Edit a value and switch between bar and line charts. Only complete rows count toward totals and charts. A chart needs at least two complete rows. **Undo** restores the last removed row.
4. In Calculator choose **% change**, enter 8400 and 12600, then choose **Insert result** to append 50% to the response. Calculator inputs are scratch work. If multiple destinations exist, the hint identifies which field will receive the result.
5. Choose **Approve workspace**, then **Save question**. Preview answers are discarded. After changing the question, tools or starting rows, preview and approve again.

Candidates can open **How to use** in the task brief. Voice input requires browser support and microphone permission. Candidates can type and check the transcript. The preview uses a typed transcript. The spreadsheet, calculator, SVG chart and bundled icons need no extra service.

## Local

Use the existing engine virtual environment and the normal Express and Vite processes. Express runs website.py as a private child on demand. STUDIO_PYTHON can point to a specific interpreter. A stable ENCRYPTION_MASTER_KEY is required. The independent studio on 8176 remains separate. Run node tests/test_studio.mjs for the isolated offline smoke test.

## Hosting

Before enabling this build on Postgres, apply backend/src/db/studio.sql as the backend database owner. Keep direct client access disabled. Set a stable ENCRYPTION_MASTER_KEY in Express. Vercel runs api/prompt_runtime.py alongside Express. Server-to-server requests are signed using a purpose-specific key derived from the production vault key. Use the same project environment for both functions. For an optional external server, run the Python service from flexhire-ai-engine with uvicorn website:bridge behind HTTPS, with the dependencies listed in requirements.txt and the approved provider credentials. Configure STUDIO_SERVICE_URL on Node and a matching randomly generated STUDIO_BRIDGE_SECRET of at least 32 characters on both services. Never expose either credential to Vite. The browser communicates only with Express.

Include the Pyodide assets in the web runtime and engine for notebook mode. The service keeps no durable session data. The Express backend stores encrypted plans, checkpoints and reports. Review retention and test the actual production database, service limits, notebook assets, resume flow and proctoring before release.
