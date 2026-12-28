// Offline, no provider calls or candidate data. Use only with fictional job briefs.
import { readFileSync } from 'node:fs';
import { roles } from '../tests/studio-eval.mjs';
const submitted = process.argv[2];
const template = Object.entries(roles).flatMap(([role, skills]) =>
  Array.from({ length: 20 }, (_, i) => ({
    role,
    slot: i + 1,
    skill: skills.split(', ')[i % 2],
    question: '',
    guide: '',
    first: null,
    second: null,
    resolution: null,
    reason: '',
  })),
);
if (!submitted) {
  console.log(JSON.stringify(template, null, 2));
} else {
  const items = JSON.parse(readFileSync(submitted, 'utf8'));
  if (!Array.isArray(items) || items.length !== template.length) throw Error('Use all 200 slots.');
  const seen = new Set();
  const counts = Object.fromEntries(
    Object.keys(roles).map((role) => [
      role,
      { rated: 0, relevant: 0, correct: 0, disagreements: 0 },
    ]),
  );
  const valid = (v) => typeof v?.correct === 'boolean' && typeof v?.relevant === 'boolean';
  for (const [index, expected] of template.entries()) {
    const row = items[index];
    if (['role', 'skill', 'slot'].some((key) => row[key] !== expected[key]))
      throw Error('Check slot ' + (index + 1));
    if (!row.question.trim() || !row.guide.trim() || !valid(row.first) || !valid(row.second))
      continue;
    const key = row.question
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[\p{P}\s]/gu, '');
    if (!key || seen.has(key)) throw Error('Missing or duplicate question at ' + (index + 1));
    seen.add(key);
    const score = counts[row.role];
    let verdict = row.first;
    if (row.first.correct !== row.second.correct || row.first.relevant !== row.second.relevant) {
      score.disagreements++;
      if (!valid(row.resolution) || !row.reason.trim()) continue;
      verdict = row.resolution;
    }
    score.rated++;
    score.correct += Number(verdict.correct);
    score.relevant += Number(verdict.relevant);
  }
  console.table(counts);
  const results = Object.values(counts);
  const n = results.reduce((s, v) => s + v.rated, 0);
  console.log(n + '/200 complete');
  if (results.some((v) => v.rated !== 20 || v.relevant < 18 || v.correct < 20))
    process.exitCode = 1;
}
