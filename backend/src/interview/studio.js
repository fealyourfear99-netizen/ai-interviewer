import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';

export const studioUrl =
  'https://flexhire.app.n8n.cloud/webhook/flexhire-question-studio-preview-v1';
const caps = {
  relevance: 25,
  correctness: 25,
  level: 15,
  practicality: 15,
  clarity: 10,
  uniqueness: 10,
};
const normalize = (value) =>
  value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\p{P}\p{Z}\s]+/gu, '');
const clean = (v, n) => {
  if (typeof v !== 'string' || !v.trim() || v.length > n) throw Error('Invalid text');
  return v.trim();
};

export function studioBrief(input, examples) {
  const skills = clean(input.skills, 512)
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (new Set(skills.map((s) => s.toLowerCase())).size !== skills.length)
    throw Error('Duplicate skill');
  if (!skills.length || skills.length > 6 || skills.some((s) => s.length > 80))
    throw Error('Skills');
  const brief = {
    role: clean(input.role, 140),
    level: clean(input.level, 64),
    skills,
    duties: clean(input.duties, 2600),
    companyContext: clean(input.companyContext, 500),
    approvedExamplesForThisCompany: examples.map(({ question, skill }, i) => {
      const match = skills.find((s) => s.toLowerCase() === skill?.trim().toLowerCase());
      if (!match) throw Error('Skill mismatch');
      return { id: 'E' + (i + 1), skill: match, question: clean(question, 350) };
    }),
  };
  const serialized = JSON.stringify(brief);
  if (
    examples.length > 4 ||
    Buffer.byteLength(serialized) > 4500 ||
    /\S+@\S+\.\w+|\b(?:bearer\s+\S+|sk-[\w-]{16,}|AIza[\w-]{30,})|(?:\d[ .()+-]*){10,}/i.test(
      serialized,
    )
  )
    throw Error('Brief too long or contains sensitive details');
  return brief;
}

export async function requestStudio(brief, privateKey) {
  const signed = jwt.sign({ brief: JSON.stringify(brief) }, privateKey, {
    algorithm: 'RS256',
    issuer: 'flexhire-preview',
    audience: 'question-studio',
    expiresIn: 45,
    jwtid: randomUUID(),
  });
  const response = await fetch(studioUrl, {
    method: 'POST',
    redirect: 'error',
    headers: { Authorization: 'Bearer ' + signed, 'Content-Type': 'application/json' },
    body: '{}',
    signal: AbortSignal.timeout(93000),
  });
  if (!response.ok) throw Error('Workflow unavailable');
  return response.json();
}

// Validate independently of model scores. Nothing from the answer guide enters custom_questions.
export function assessPlan(result, brief) {
  if (
    !['ready', 'needs_review'].includes(result?.status) ||
    ![1, 2].includes(result.attempts) ||
    !Array.isArray(result.questions) ||
    result.questions.length !== 6
  )
    throw Error('Invalid plan');
  const issues = new Set(result.review.issues.map((x) => clean(x, 1000)));
  const notes = (result.review.notes ?? []).map((x) => clean(x, 1000));
  let score = 0;
  const breakdown = {};
  for (const [key, max] of Object.entries(caps)) {
    const value = result.review[key];
    if (!Number.isFinite(value) || !Number.isInteger(value * 10) || value < 0 || value > max)
      throw Error('Invalid marks');
    breakdown[key] = value;
    score += value;
  }
  const sources = brief.approvedExamplesForThisCompany;
  const seen = new Set(sources.map((s) => normalize(s.question)));
  const remaining = new Set(brief.skills.map((s) => s.toLowerCase()));
  const questions = result.questions.map((q, i) => {
    const question = clean(q.question, 350),
      skill = clean(q.skill, 100),
      sourceId = clean(q.sourceId, 80);
    const key = normalize(question);
    if (!key || seen.has(key) || /[\r\n\u2028\u2029]/u.test(q.question))
      issues.add('Q' + (i + 1) + ' is repeated, copied or split across lines.');
    seen.add(key);
    if (!brief.skills.some((s) => s.toLowerCase() === skill.toLowerCase()))
      issues.add('Q' + (i + 1) + ' has an unrequested skill.');
    remaining.delete(skill.toLowerCase());
    if (
      sourceId !== 'original' &&
      !sources.some((s) => s.id === sourceId && s.skill.toLowerCase() === skill.toLowerCase())
    )
      issues.add('Q' + (i + 1) + ' has an unknown source.');
    const anchors = Object.fromEntries(['0', '2', '4'].map((k) => [k, clean(q.anchors[k], 850)]));
    const answer = clean(q.answer, 2000),
      alternative = clean(q.alternative, 1000),
      mistake = clean(q.mistake, 1000);
    if (
      new Set(Object.values(anchors).map(normalize)).size !== 3 ||
      new Set([answer, alternative, mistake].map(normalize)).size !== 3
    )
      issues.add('Q' + (i + 1) + ' needs distinct answer guidance.');
    return { question, skill, sourceId, answer, alternative, mistake, anchors };
  });
  if (remaining.size) issues.add('Missing skills — ' + [...remaining].join(', '));
  score = Math.round(score * 10) / 10;
  if (result.review.total !== undefined && result.review.total !== score)
    issues.add('Reviewer total disagrees with the individual marks.');
  if (result.status === 'needs_review' && !issues.size)
    issues.add('The model requested a new draft.');
  if (score < 90) issues.add('Quality estimate is below 90.');
  return {
    status: result.status === 'ready' && !issues.size ? 'ready' : 'needs_review',
    questions,
    score,
    breakdown,
    issues: [...issues],
    notes,
    attempts: result.attempts,
  };
}
