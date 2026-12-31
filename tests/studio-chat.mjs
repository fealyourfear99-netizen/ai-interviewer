import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const state = { role: '', items: [], history: [], hiring: {}, count: null, budget: null };
const calls = [];
const requests = [];
const delays = [];
const ctx = vm.createContext({
  location: { search: '?view=builder', origin: 'https://example.test' },
  URLSearchParams,
  MessageChannel,
  setTimeout(callback, ms) {
    delays.push(ms);
    return setTimeout(callback, ms);
  },
  clearTimeout,
  window: {
    fetch,
    parent: {
      postMessage(request, origin, [port]) {
        requests.push(request);
        port.postMessage({ data: {} });
        port.close();
      },
    },
  },
  state,
  input: { value: '' },
  model: 'Manual',
  activePrompt: '',
  stage: () => (!state.role ? 'role' : !state.count ? 'count' : 'build'),
  snapshot() {},
  message: (t, who = 'ai') => state.history.push([who, t]),
  api: async (route, { text }) => {
    calls.push(route);
    if (route === 'parse')
      return { count: text.startsWith('31') ? 31 : 5, minutes: 30, total: true };
    if (route === 'chat' && text === 'Explain lead scoring')
      return { reply: 'Lead scoring ranks prospective customers.' };
    throw Error('Provider unavailable');
  },
});
for (const file of ['conversation', 'website']) {
  vm.runInContext(
    fs.readFileSync(
      new URL('../flexhire-ai-engine/static/' + file + '.js', import.meta.url),
      'utf8',
    ),
    ctx,
  );
}
async function chat(text, pattern) {
  const before = state.history.length;
  assert.equal(await ctx.websiteSend(text), true, text);
  assert.ok(state.history.length > before, text);
  assert.equal(state.history.at(-1)[0], 'ai');
  assert.match(state.history.at(-1)[1], pattern);
}
await ctx.websiteCall('status');
assert.equal(delays.at(-1), 12000);
await ctx.websiteCall('chat', { text: 'Explain lead scoring' });
assert.ok(delays.at(-1) > 60000);
const plan = { role: 'QA Test Sales Manager', hiring: { skills: 'Discovery' } };
await ctx.websiteCall('approve', plan);
assert.equal(requests.at(-1).body.hiring.category, 'Sales & Business');
assert.equal(requests.at(-1).body.hiring.skills, 'Discovery');
assert.equal(plan.hiring.category, undefined);
plan.hiring.category = 'Custom';
await ctx.websiteCall('approve', plan);
assert.equal(requests.at(-1).body.hiring.category, 'Custom');
await ctx.websiteCall('approve', { role: 'Software Engineer', hiring: {} });
assert.equal(requests.at(-1).body.hiring.category, undefined);
await chat('hello', /FlexHire/i);
for (const greeting of ['how r u?', 'how are u', 'hey, how r you?', 'hru?', 'kaise ho?']) {
  await chat(greeting, /ready|kaise/i);
}
await chat('what can u do?', /interview/i);
await chat('tum kaun ho?', /FlexHire/i);
assert.equal(state.role, '');
state.role = 'Sales Manager';
await chat('how r u?', /ready/i);
await chat('hello', /Sales Manager/);
await chat('what can you do?', /interview/i);
assert.equal(ctx.setupField()[0], 'purpose');
assert.equal(calls.length, 0);
await chat('5 questions in 30 minutes', /5.*30/);
assert.equal(state.count, 5);
assert.equal(state.budget, 30);
assert.equal(ctx.setupField()[0], 'purpose');
await assert.rejects(ctx.websiteSend('31 questions'), /30/);
assert.equal(state.count, 5);
await ctx.websiteSend('Internship');
assert.equal(state.hiring.purpose, 'internship');
await chat('what is my role?', /Sales Manager/);
assert.equal(ctx.setupField()[0], 'experience_required');
ctx.model = 'Groq';
await chat('Explain lead scoring', /ranks prospective customers/);
assert.equal(ctx.setupField()[0], 'experience_required');
await chat('What is consultative selling?', /retry|unavailable|reach|connect/i);
assert.equal(ctx.setupField()[0], 'experience_required');
await ctx.websiteSend('2–5 years');
assert.equal(state.hiring.experience_required, '2–5 years');
state.setupComplete = true;
await chat('how many questions?', /5/);
assert.equal(state.items.length, 0);
console.log('PASS recruiter chat, setup continuity, timing, limits and provider failure');
