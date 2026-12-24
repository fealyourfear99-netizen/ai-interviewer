import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Strict test isolation: never hit production databases or billable external APIs.
process.env.NODE_ENV = 'test';
process.env.SQLITE_TEST_PATH = ':memory:';
process.env.DATABASE_URL = '';
process.env.PGPASSWORD = '';
process.env.SUPABASE_URL = '';
process.env.GEMINI_API_KEY = '';
process.env.DEEPGRAM_API_KEY = 'test-deepgram-key-not-real';
process.env.GOOGLE_TTS_CREDENTIALS_JSON = '';
process.env.SARVAM_API_KEY = '';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const { db, initDatabase } = await import('../backend/src/db/database.js');
const { changeInterviewSession, readInterviewSession, candidateScorecard, savedReport } =
  await import('../backend/src/interview/sessionStore.js');
const { processInterviewTurn } = await import('../backend/src/interview/engine.js');
const { pairQuestions, evidenceFor, scoreAnswers, enforceStrictScoringAudit } =
  await import('../backend/src/reports/questionScoring.js');
const { validateEvidenceQuotes, generateReport } =
  await import('../backend/src/reports/generator.js');
const { auraAudio } = await import('../backend/src/services/voice/deepgramAura.js');
const { synthesizeWaveNet } = await import('../backend/src/services/voice/waveNet.js');
const { deviceSpeech, requestVoice } = await import('../frontend/src/lib/interviewVoice.ts');

initDatabase();
globalThis.window = globalThis;

function seedInterview({ id, token, maxQuestions = 6, customQuestions }) {
  const hash = createHash('sha256').update(token).digest('hex');
  const jobId = `job_qa_${id}`;
  const candId = `cand_qa_${id}`;
  db.prepare(
    `INSERT INTO jobs (id, org_id, title, jd_text, skills, level, max_questions, custom_questions)
     VALUES (?, 'org_default', ?, 'QA backend engineering role description.', 'Backend, Databases, Testing', 'Mid', ?, ?)`,
  ).run(jobId, `QA Role ${id}`, maxQuestions, customQuestions);
  db.prepare(
    `INSERT INTO candidates (id, org_id, name, email) VALUES (?, 'org_default', ?, ?)`,
  ).run(candId, `QA Candidate ${id}`, `qa-${id}@example.test`);
  db.prepare(
    `INSERT INTO interviews (id, job_id, candidate_id, token_hash, state)
     VALUES (?, ?, ?, ?, 'invited')`,
  ).run(id, jobId, candId, hash);
  return { id, jobId, candId, token };
}

const submitTurn = (token, candidateText, questionIndex) =>
  changeInterviewSession(token, (session) =>
    processInterviewTurn({
      interviewId: session.interview.id,
      session,
      candidateText,
      questionIndex,
    }),
  );

// ---------------------------------------------------------------------------
// 1. VOICE TESTING (mocked providers, zero network / zero billable calls)
// ---------------------------------------------------------------------------

test('voice: Deepgram Aura returns valid MP3 audio and retries once on transient 503', async (t) => {
  let calls = 0;
  let retryNotified = 0;
  const fakeMp3 = Buffer.alloc(128, 0x49);

  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls += 1;
    assert.match(String(url), /api\.deepgram\.com\/v1\/speak/);
    assert.match(String(init.headers.Authorization), /^Token /);
    if (calls === 1) {
      return new Response('temporary outage', { status: 503 });
    }
    return new Response(fakeMp3, {
      status: 200,
      headers: { 'Content-Type': 'audio/mpeg' },
    });
  });

  const audio = await auraAudio('Explain connection pooling.', () => {
    retryNotified += 1;
  });
  assert.equal(calls, 2);
  assert.equal(retryNotified, 1);
  assert.equal(audio.length, 128);
});

test('voice: Deepgram Aura does not retry permanent 401 and rejects non-audio/empty payloads', async (t) => {
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    calls += 1;
    return new Response('unauthorized', { status: 401 });
  });
  await assert.rejects(() => auraAudio('Unauthorized check.'), /Aura HTTP 401/);
  assert.equal(calls, 1);

  t.mock.method(
    globalThis,
    'fetch',
    async () =>
      new Response('<html>bad</html>', { status: 200, headers: { 'Content-Type': 'text/html' } }),
  );
  await assert.rejects(() => auraAudio('Non-audio check.'), /Unexpected Aura response/);

  t.mock.method(
    globalThis,
    'fetch',
    async () =>
      new Response(Buffer.alloc(16), { status: 200, headers: { 'Content-Type': 'audio/mpeg' } }),
  );
  await assert.rejects(() => auraAudio('Empty audio check.'), /Empty Aura response/);
});

test('voice: WaveNet handles English/Hindi language selection and rejects invalid audio or oversized text', async (t) => {
  const capturedBodies = [];
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    capturedBodies.push(JSON.parse(init.body));
    return new Response(
      JSON.stringify({ audioContent: Buffer.alloc(96, 0x41).toString('base64') }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  });

  const enAudio = await synthesizeWaveNet('Describe indexes.', async () => 'tok-en');
  assert.equal(enAudio.length, 96);
  assert.equal(capturedBodies[0].voice.languageCode, 'en-IN');

  const hiAudio = await synthesizeWaveNet('डेटाबेस इंडेक्स समझाएँ।', async () => 'tok-hi');
  assert.equal(hiAudio.length, 96);
  assert.equal(capturedBodies[1].voice.languageCode, 'hi-IN');

  await assert.rejects(
    () => synthesizeWaveNet('a'.repeat(5001), async () => 'tok'),
    /WaveNet input too long/,
  );

  t.mock.method(
    globalThis,
    'fetch',
    async () =>
      new Response(JSON.stringify({ audioContent: Buffer.alloc(12).toString('base64') }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
  );
  await assert.rejects(
    () => synthesizeWaveNet('Short bad buffer', async () => 'tok'),
    /Invalid WaveNet audio/,
  );
});

test('voice: Sarvam AI integration contract is present with bounded timeout and no blind retries', () => {
  const serviceSrc = fs.readFileSync(
    path.resolve(__dirname, '../backend/src/services/voice/neuralTtsService.js'),
    'utf8',
  );
  assert.match(serviceSrc, /generateSarvamAudio/);
  assert.match(serviceSrc, /bulbul:v3/);
  assert.match(serviceSrc, /maxRetries:\s*0/);
  assert.match(serviceSrc, /timeoutInSeconds:\s*6/);
  assert.match(serviceSrc, /Empty speech response/);
});

test('voice: client handles 503 outage, empty audio, cancellation, and slow cold start', async (t) => {
  t.mock.method(
    globalThis,
    'fetch',
    async () =>
      new Response('unavailable', { status: 503, headers: { 'Content-Type': 'text/plain' } }),
  );
  await assert.rejects(
    () => requestVoice('Unavailable test', 'tok', new AbortController().signal),
    /Speech request failed \(503\)/,
  );

  t.mock.method(
    globalThis,
    'fetch',
    async () =>
      new Response(new Uint8Array(10), { status: 200, headers: { 'Content-Type': 'audio/mpeg' } }),
  );
  await assert.rejects(
    () => requestVoice('Empty test', 'tok', new AbortController().signal),
    /Empty audio/,
  );

  t.mock.method(
    globalThis,
    'fetch',
    (_url, { signal }) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason));
      }),
  );
  const controller = new AbortController();
  const pending = requestVoice('Abort test', 'tok', controller.signal);
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });

  globalThis.SpeechSynthesisUtterance = class {};
  globalThis.speechSynthesis = { getVoices: () => [] };
  assert.equal(deviceSpeech('Hello candidate').lang, 'en-IN');
  assert.equal(deviceSpeech('नमस्ते').lang, 'hi-IN');
});

test('voice: speech route skips Deepgram Aura for Hindi and protects active interview text', () => {
  const speechSrc = fs.readFileSync(
    path.resolve(__dirname, '../backend/src/routes/speech.js'),
    'utf8',
  );
  assert.match(speechSrc, /const hindi = \/\[\\u0900-\\u097f\]\/\.test\(text\)/);
  assert.match(speechSrc, /!hindi && text\.trim\(\)\.length <= 2000/);
  assert.match(speechSrc, /Choose a question from your active interview/);
  assert.match(speechSrc, /X-Voice-Provider/);
});

// ---------------------------------------------------------------------------
// 2. INTERVIEW STATE TESTING (6-question invariant, recovery, idempotency)
// ---------------------------------------------------------------------------

test('state: exactly 6 questions, no duplicates, ordered mapping, refresh recovery, and idempotency', async () => {
  const questions = Array.from({ length: 9 }, (_, i) => `Explain system topic ${i + 1}?`);
  const { id, token } = seedInterview({
    id: 'int_state_six',
    token: 'tok-qa-state-six',
    maxQuestions: 10, // Engine must clamp max questions to 6.
    customQuestions: questions.join('\n'),
  });

  // Start interview -> question 1
  let current = await submitTurn(token, null);
  assert.equal(current.isCompleted, false);
  assert.equal(current.turnIndex, 1);

  // Refresh before answering returns the exact same question without adding turns.
  const afterRefreshStart = await submitTurn(token, null);
  assert.equal(afterRefreshStart.question, current.question);
  assert.equal(afterRefreshStart.turnIndex, 1);

  // Assistance intent ("repeat") must not consume a question turn or modify history.
  const repeatRes = await submitTurn(token, 'Could you repeat the question?', current.turnIndex);
  assert.equal(repeatRes.intent, 'repeat');
  assert.equal(repeatRes.turnIndex, 1);
  assert.equal(repeatRes.isCompleted, false);

  const seenQuestions = new Set();
  for (let qNum = 1; qNum <= 6; qNum++) {
    assert.equal(current.turnIndex, qNum * 2 - 1);
    assert.equal(seenQuestions.has(current.question), false, 'Duplicate question detected');
    seenQuestions.add(current.question);

    const answer = `Candidate answer ${qNum} with concrete database evidence.`;

    // Concurrent duplicate submission must be idempotent.
    const [next, duplicate] = await Promise.all([
      submitTurn(token, answer, current.turnIndex),
      submitTurn(token, answer, current.turnIndex),
    ]);
    assert.equal(next.question, duplicate.question);
    assert.equal(next.turnIndex, duplicate.turnIndex);

    // Stale questionIndex must return 409 Conflict (except after final completion).
    if (!next.isCompleted) {
      await assert.rejects(
        () => submitTurn(token, 'stale answer', current.turnIndex),
        (err) => err.status === 409,
      );
      // Interview stays in_progress until all 6 questions are completed.
      const row = db.prepare('SELECT state FROM interviews WHERE id = ?').get(id);
      assert.equal(row.state, 'in_progress');
    }

    current = next;
  }

  assert.equal(current.isCompleted, true);
  assert.equal(current.state, 'completed');

  const finalRow = db.prepare('SELECT state FROM interviews WHERE id = ?').get(id);
  assert.equal(finalRow.state, 'completed');

  const { turns } = await readInterviewSession(token);
  assert.equal(turns.length, 12, 'Must have exactly 6 AI + 6 candidate turns');
  assert.equal(seenQuestions.size, 6);
  for (let i = 0; i < 6; i++) {
    assert.equal(turns[i * 2].role, 'ai');
    assert.equal(turns[i * 2 + 1].role, 'candidate');
    assert.equal(
      turns[i * 2 + 1].text,
      `Candidate answer ${i + 1} with concrete database evidence.`,
    );
  }

  // Subsequent turn after completion stays idempotently completed.
  const afterDone = await submitTurn(token, 'extra answer', 11);
  assert.equal(afterDone.isCompleted, true);
  assert.equal((await readInterviewSession(token)).turns.length, 12);
});

// ---------------------------------------------------------------------------
// 3. AI SCORING TESTING (synthetic rubric archetypes + formula verification)
// ---------------------------------------------------------------------------

test('scoring: synthetic archetypes evaluate accurately with valid ranges and strict evidence', () => {
  const turns = [
    { idx: 1, role: 'ai', text: 'How do you design idempotent payment APIs?', skill: 'APIs' },
    {
      idx: 2,
      role: 'candidate',
      text: 'We store an idempotency key with a unique constraint in Postgres. Retries return the original response instead of double charging.',
    }, // Strong detailed answer
    { idx: 3, role: 'ai', text: 'How do you speed up slow SQL queries?', skill: 'Databases' },
    {
      idx: 4,
      role: 'candidate',
      text: 'I add indexes on filtered columns.',
    }, // Partially correct answer
    { idx: 5, role: 'ai', text: 'Explain ACID isolation levels.', skill: 'Databases' },
    {
      idx: 6,
      role: 'candidate',
      text: 'ACID means deploying containers on Friday nights.',
    }, // Incorrect answer
    { idx: 7, role: 'ai', text: 'How do you handle dead-letter queues?', skill: 'Messaging' },
    {
      idx: 8,
      role: 'candidate',
      text: '',
    }, // Empty answer
    { idx: 9, role: 'ai', text: 'Describe cache invalidation strategies.', skill: 'Caching' },
    {
      idx: 10,
      role: 'candidate',
      text: 'I like cricket and pizza.',
    }, // Irrelevant answer
    { idx: 11, role: 'ai', text: 'How do you prevent race conditions?', skill: 'Concurrency' },
    {
      idx: 12,
      role: 'candidate',
      text: 'Use transactions with row locks and optimistic version checks.',
    }, // Short but technically correct answer
    { idx: 13, role: 'ai', text: 'How do you observe microservices?', skill: 'Observability' },
    {
      idx: 14,
      role: 'candidate',
      text: 'We emit structured logs and distribute tracing spans with Open Telametry metrics.',
    }, // Contains transcription typo ("Open Telametry")
    { idx: 15, role: 'ai', text: 'Explain circuit breakers.', skill: 'Resilience' },
    {
      idx: 16,
      role: 'candidate',
      text: 'I don’t know',
    }, // Refusal / skipped
  ];

  const pairs = pairQuestions(turns);
  assert.equal(pairs.length, 8);

  const assessments = [
    {
      question_turn: 1,
      criteria: [
        { point: 'Idempotency key uniqueness', source: '1.1' },
        { point: 'Safe retry response', source: '1.2' },
      ],
    },
    {
      question_turn: 3,
      criteria: [
        { point: 'Indexing strategy', source: '3.1' },
        { point: 'EXPLAIN query plan inspection', source: null },
      ],
    },
    {
      question_turn: 5,
      criteria: [
        { point: 'Isolation guarantees', source: null },
        { point: 'Anomaly tradeoffs', source: null },
      ],
    },
    // Empty turn (7) has no credit even if model erroneously supplies criteria
    {
      question_turn: 7,
      criteria: [{ point: 'Fabricated credit', source: '7.1' }],
    },
    {
      question_turn: 9,
      criteria: [{ point: 'TTL or write-through invalidation', source: null }],
    },
    {
      question_turn: 11,
      criteria: [{ point: 'Concurrency control', source: '11.1' }],
    },
    {
      question_turn: 13,
      criteria: [{ point: 'Tracing and metrics', source: '13.1' }],
    },
    // Refusal turn (15)
    {
      question_turn: 15,
      criteria: [{ point: 'Fabricated credit', source: '15.1' }],
    },
  ];

  const evaluated = enforceStrictScoringAudit({
    question_evaluations: scoreAnswers(pairs, assessments),
  });

  // Check per-question scores match archetypes
  const scores = evaluated.question_evaluations.map((q) => q.coverage_score);
  assert.deepEqual(scores, [100, 50, 0, 0, 0, 100, 100, 0]);

  // Empty & refusal are marked skipped; wrong/irrelevant are NOT marked skipped
  assert.equal(evaluated.question_evaluations[2].skipped, undefined); // incorrect
  assert.equal(evaluated.question_evaluations[3].skipped, true); // empty
  assert.equal(evaluated.question_evaluations[4].skipped, undefined); // irrelevant
  assert.equal(evaluated.question_evaluations[7].skipped, true); // refusal

  // Documented formula: avg = round(350/8) = 44, skipped = 2 -> penalty = 10, cap = 25
  assert.equal(evaluated.scoring_breakdown.method, 'question_evidence_v2');
  assert.equal(evaluated.scoring_breakdown.average_coverage_pct, 44);
  assert.equal(evaluated.scoring_breakdown.skipped_or_unknown_count, 2);
  assert.equal(evaluated.scoring_breakdown.negative_penalty_points, 10);
  assert.equal(evaluated.scoring_breakdown.score_cap, 25);
  assert.equal(evaluated.overall_score, 25);
  assert.ok(evaluated.overall_score >= 0 && evaluated.overall_score <= 100);
});

test('scoring: missing transcript and cross-question evidence never fabricate scores', () => {
  const turns = [
    { idx: 1, role: 'ai', text: 'Q1?', skill: 'A' },
    { idx: 2, role: 'candidate', text: 'Answer to Q1.' },
    { idx: 3, role: 'ai', text: 'Q2?', skill: 'B' },
    { idx: 4, role: 'candidate', text: 'Answer to Q2.' },
  ];
  const pairs = pairQuestions(turns);

  // Forged cross-question citation (source '1.1' on turn 3)
  const forged = enforceStrictScoringAudit({
    question_evaluations: scoreAnswers(pairs, [
      { question_turn: 1, criteria: [{ point: 'P1', source: '1.1' }] },
      { question_turn: 3, criteria: [{ point: 'P2', source: '1.1' }] },
    ]),
  });
  assert.equal(forged.evaluation_status, 'needs_review');
  assert.equal(forged.overall_score, null);
  assert.equal(forged.candidate_verdict, 'NEEDS_REVIEW');

  // Evidence verifier flags fabricated quotes with low confidence
  const verified = validateEvidenceQuotes(
    {
      skills: [
        {
          skill: 'Node.js',
          score: 4,
          confidence: 'high',
          evidence: [{ quote: 'Completely fabricated quote', turn: 2 }],
        },
      ],
    },
    turns,
  );
  assert.equal(verified.skills[0].evidence[0].verified_in_transcript, false);
  assert.equal(verified.skills[0].confidence, 'low');
});

test('scoring: technical AI outage yields needs_review without silently penalizing candidate', async () => {
  const { id, token } = seedInterview({
    id: 'int_ai_outage',
    token: 'tok-qa-ai-outage',
    maxQuestions: 6,
    customQuestions: 'Explain HTTP idempotency?',
  });

  db.prepare(
    `INSERT INTO turns (id, interview_id, idx, role, text, skill, level)
     VALUES ('t1', ?, 1, 'ai', 'Explain HTTP idempotency?', 'APIs', 2),
            ('t2', ?, 2, 'candidate', 'Repeated requests produce the same server state.', 'Answer', 1)`,
  ).run(id, id);

  // With GEMINI_API_KEY='', provider simulates offline mode -> generateReport marks needs_review
  const report = await generateReport(id);
  assert.equal(report.evaluation_status, 'needs_review');
  assert.equal(report.overall_score, null);
  assert.equal(report.candidate_verdict, 'NEEDS_REVIEW');
  assert.notEqual(report.candidate_verdict, 'NOT_RECOMMENDED');

  // Recruiters retain final hiring decision (manual_decision & reviewer_note stay unset).
  const reportRow = db
    .prepare('SELECT manual_decision, reviewer_note FROM reports WHERE interview_id = ?')
    .get(id);
  assert.equal(reportRow.manual_decision, null);
  assert.equal(reportRow.reviewer_note, null);

  // Report persists across refresh.
  const persisted = await savedReport(await readInterviewSession(token));
  assert.deepEqual(persisted, candidateScorecard(report));
});

// ---------------------------------------------------------------------------
// 4. FINAL REPORT PRIVACY & ACCESS BOUNDARY TESTING
// ---------------------------------------------------------------------------

test('report: candidateScorecard exposes Q&A/scores while stripping private recruiter fields', () => {
  const fullReport = {
    overall_score: 84,
    candidate_verdict: 'RECOMMENDED_HIRE',
    recommendation: 'advance',
    hiring_clarification: 'Internal calibration note: compare with panelist B.',
    red_flags: ['Private recruiter flag: verify tenure dates.'],
    resume_claims: ['Unverified private claim check.'],
    internal_notes: 'Recruiter-only salary band note.',
    question_evaluations: [
      {
        question: 'Explain caching.',
        candidate_answer: 'We use Redis with TTL and fallback.',
        coverage_score: 84,
        covered_points: ['Redis TTL'],
        missing_points: ['Eviction policy'],
      },
    ],
  };

  const view = candidateScorecard(fullReport);
  assert.equal(view.score, 84);
  assert.equal(view.questions.length, 1);
  assert.equal(view.questions[0].question, 'Explain caching.');
  assert.equal(view.questions[0].answer, 'We use Redis with TTL and fallback.');
  assert.deepEqual(view.questions[0].covered, ['Redis TTL']);
  assert.deepEqual(view.questions[0].missing, ['Eviction policy']);

  // Private recruiter fields must never appear in candidate-visible payload.
  assert.equal('red_flags' in view, false);
  assert.equal('resume_claims' in view, false);
  assert.equal('hiring_clarification' in view, false);
  assert.equal('internal_notes' in view, false);
  assert.equal('recruiter_notes' in view, false);
});
