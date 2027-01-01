import { isIP } from 'node:net';
import { randomUUID, sign } from 'node:crypto';
import { readQuestion } from './brain.js';

export function invalid(message, status = 400) {
  throw Object.assign(new Error(message), { status, publicMessage: message });
}

const unsafe =
  /(?:ignore|disregard|override|forget)\b.{0,48}\b(?:rules|instructions|prompts?|previous)|\b(?:system|developer|assistant|user)\s*:|system prompt|\b(?:api[_ -]?key|password|bearer|secret|token|credentials?)\b|[\w.+-]+@[\w.-]+|(?:\d[ +().-]*){10,}|https?:|<[^>]+>/iu;
export const clean = (s) =>
  typeof s === 'string'
    ? s
        .normalize('NFKC')
        .replace(/[\p{C}\s]+/gu, ' ')
        .trim()
    : '';

export function publicPage(value) {
  let u;
  try {
    u = new URL(value);
  } catch {
    invalid('Use a public HTTPS company page.');
  }
  const host = u.hostname;
  if (
    u.protocol !== 'https:' ||
    u.username ||
    u.password ||
    u.port ||
    u.search ||
    u.hash ||
    isIP(host) ||
    !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(host) ||
    /\.(?:local|internal|localhost|home|test|example|invalid|arpa|onion)$/i.test(host) ||
    !/^\/(?:[\w-]{1,48}\/?){0,4}$/.test(u.pathname) ||
    u.href.length > 250 ||
    /\/(?:admin|login|profile|account|auth|reset|invite|private|api|i)(?:\/|$)/i.test(u.pathname)
  )
    invalid('Use a public HTTPS company page without credentials, filters or private paths.');
  return u;
}

// No application server fetches an arbitrary URL. Only the fixed Apify actor receives a public page.
export async function crawl(url, token, request = fetch) {
  const page = publicPage(url);
  if (!token) invalid('Apify is not connected. Paste public notes instead.', 503);
  const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
  const api = 'https://api.apify.com/v2/';
  const profile = await request(api + 'users/me', {
    headers,
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  });
  const account = profile.ok && (await profile.json()).data;
  if (
    !account ||
    !/^free(?:\b|_)/i.test(account.plan?.id || account.plan?.name || '') ||
    account.isPayingCustomer === true
  )
    invalid('Apify Free could not be verified. No crawl started. Use public notes instead.', 503);
  const response = await request(
    api +
      'acts/apify~website-content-crawler/run-sync-get-dataset-items?timeout=35&limit=1&fields=url,text,metadata',
    {
      method: 'POST',
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(40000),
      body: JSON.stringify({
        startUrls: [{ url: page.href }],
        crawlerType: 'cheerio',
        respectRobotsTxtFile: true,
        maxCrawlDepth: 0,
        maxCrawlPages: 1,
        maxResults: 1,
        maxRequestRetries: 0,
        saveMarkdown: false,
        saveHtml: false,
        saveScreenshots: false,
      }),
    },
  );
  if (!response.ok) invalid('Apify could not read this page. Paste public notes instead.', 502);
  const [row] = await response.json();
  if (
    !row?.text ||
    [row.url, row.metadata?.loadedUrl]
      .filter(Boolean)
      .some((link) => publicPage(link).origin !== page.origin)
  )
    invalid('No readable text on that domain. Try another public page.');
  return row.text.slice(0, 30000);
}

export function chunks(text) {
  const passages = [];
  for (const part of text.split(/\n+|(?<=[.!?])\s+/u)) {
    const line = clean(part);
    if (line.length < 25 || line.length > 500 || unsafe.test(line) || passages.includes(line))
      continue;
    passages.push(line);
    if (passages.length === 48) break;
  }
  if (!passages.length)
    invalid(
      'Add a factual sentence of 25–500 characters. Leave out personal data, links and instructions.',
    );
  return passages;
}

const stop = new Set(
  'this that which what when with your about from their they where then have will would should could these some into used using system company'.split(
    ' ',
  ),
);
const words = (s) =>
  new Set(
    clean(s)
      .toLowerCase()
      .match(/[\p{L}\p{N}+#]{3,}/gu)
      ?.filter((w) => !stop.has(w))
      .map((w) => (w.length > 4 && /[^siu]s$/.test(w) ? w.slice(0, -1) : w)) || [],
  );

// Short role-specific corpora: rank distinct term matches and down-weight ubiquitous terms.
export function retrieve(passages, query, limit = 3) {
  const keys = words(query),
    counts = new Map();
  const docs = passages.map((text, index) => {
    const hits = [...words(text)].filter((word) => keys.has(word));
    for (const word of hits) counts.set(word, (counts.get(word) || 0) + 1);
    return { index, text, hits };
  });
  return docs
    .map((d) => ({
      ...d,
      score: d.hits.reduce((s, w) => s + Math.log(1 + docs.length / counts.get(w)), 0),
    }))
    .filter((d) => d.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .map((d) => d.text);
}

export function researchBrief(job, passages) {
  const role = clean(job.title).slice(0, 100),
    level = clean(job.level || 'mid').slice(0, 40);
  const skills = [
    ...new Set(
      clean(job.skills)
        .split(/[,;]/)
        .map((s) => s.trim().slice(0, 60))
        .filter(Boolean),
    ),
  ].slice(0, 6);
  const duties = clean(job.jd_text).slice(0, 700);
  if (
    !role ||
    !level ||
    !skills.length ||
    !duties ||
    unsafe.test([role, level, ...skills, duties].join(' '))
  )
    invalid(
      'Review the saved role and skills. Remove contact details, URLs, credentials and instructions.',
    );
  const ranked = retrieve(passages, [role, ...skills, duties].join(' '));
  if (!ranked.length) invalid('Select facts related to the saved role or skills.');
  const companyContext = ranked.join(' ').slice(0, 500);
  return { role, level, skills, duties, companyContext, approvedExamplesForThisCompany: [] };
}

export function envelope(brief, key) {
  const payload = JSON.stringify({
    aud: 'research-preview',
    exp: Date.now() + 45000,
    id: randomUUID(),
    brief,
  });
  return { payload, signature: sign(null, Buffer.from(payload), key).toString('base64') };
}

export async function studioQuestions(brief) {
  if (process.env.RESEARCH_N8N_ACTIVE !== '1' || !process.env.RESEARCH_SIGNING_KEY)
    invalid('The n8n webhook is in draft. Use manual import or Gemini.', 503);
  const response = await fetch(
    'https://flexhire.app.n8n.cloud/webhook/flexhire-company-research-preview-v1',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(49000),
      body: JSON.stringify(envelope(brief, process.env.RESEARCH_SIGNING_KEY)),
    },
  );
  if (!response.ok) invalid('Question Studio unavailable. Try Gemini.', 502);
  return response.json();
}

export function validateQuestions(items, brief) {
  if (!Array.isArray(items) || items.length !== 6)
    invalid('Expected six questions. Review the draft and retry.');
  const out = [];
  for (const item of items) {
    const parsed = readQuestion(
      JSON.stringify(item),
      out.map((q) => ({ text: q.question })),
      false,
    );
    if (
      !parsed ||
      parsed.question.length < 12 ||
      unsafe.test(parsed.question) ||
      !brief.skills.some((s) => s.toLowerCase() === parsed.skill.toLowerCase())
    )
      invalid(
        'Check each question ends with one question mark, is unique, safe, and matches a saved skill.',
      );
    out.push(parsed);
  }
  return out;
}

export function evidenceForProbe(passages, answer, last) {
  const ranked = retrieve(passages, answer, 2);
  return ranked.length ? ranked : retrieve(passages, last?.text, 1);
}

export const probeSchema = {
  type: 'OBJECT',
  properties: {
    action: { type: 'STRING', enum: ['probe', 'advance'] },
    source: { type: 'INTEGER', description: 'One-based fact number, or zero to advance.' },
    quote: {
      type: 'STRING',
      description:
        'Short literal phrase from the latest candidate answer. Reuse verbatim inside the question. Empty to advance.',
    },
    question: {
      type: 'STRING',
      description:
        'One practical spoken question using the quoted phrase and grounded in that fact. End with a question mark.',
    },
    skill: { type: 'STRING' },
    level: { type: 'INTEGER' },
  },
  required: ['action', 'source', 'quote', 'question', 'skill', 'level'],
};

export function groundedProbe(raw, answer, evidence) {
  try {
    const { quote, source, question } = JSON.parse(
      raw.replace(/^\x60{3}(json)?|\x60{3}$/gi, '').trim(),
    );
    const phrase = clean(quote).toLowerCase();
    return (
      !unsafe.test(question) &&
      clean(question).toLowerCase().includes(phrase) &&
      phrase.length >= 3 &&
      phrase.length <= 120 &&
      clean(answer).toLowerCase().includes(phrase) &&
      Number.isInteger(source) &&
      source >= 1 &&
      source <= evidence.length
    );
  } catch {
    return false;
  }
}
