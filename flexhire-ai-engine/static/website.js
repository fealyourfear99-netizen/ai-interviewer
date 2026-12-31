// Loaded only by the website shell. Credentials stay in the parent application.
const websiteParams = new URLSearchParams(location.search);
const websiteMode = websiteParams.get('view');
const websiteTab = websiteParams.get('tab');
const studioFields = [
  [
    'purpose',
    'What is this interview for?',
    ['Full-time job', 'Internship', 'Campus', 'Freelance', 'Trainee', 'Promotion'],
  ],
  [
    'experience_required',
    'What experience should applicants have?',
    ['Fresher', '0–2 years', '2–5 years', '5+ years'],
  ],
  [
    'qualifications',
    'Which qualifications are required?',
    ['No degree required', 'Bachelor’s or equivalent'],
  ],
  [
    'skills',
    'Which skills should the questions cover? Type a list or use the role.',
    ['Use role skills'],
  ],
  ['jd_text', 'Describe the work or attach a job description.', ['Use role and skills']],
  [
    'assessment_rules',
    'Which instructions should candidates see?',
    ['No outside assistance', 'Open book', 'No extra instructions'],
  ],
  [
    'tools',
    'Which assessment tools should I prepare?',
    ['Spoken', 'Written', 'JavaScript compiler', 'SQL', 'Python notebook', 'Mixed'],
  ],
  [
    'duration',
    'How many minutes should the whole interview last?',
    ['15 minutes', '30 minutes', '45 minutes', '60 minutes'],
  ],
  ['count', 'How many questions should I prepare?', ['3', '5', '8', '10']],
];
function websiteCall(route, body, event) {
  if (
    route === 'approve' &&
    !body?.hiring?.category?.trim() &&
    /\bsales (?:manager|executive|director|representative|lead)\b/i.test(body?.role || '')
  ) {
    body = { ...body, hiring: { ...body.hiring, category: 'Sales & Business' } };
  }
  return new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    const timer = setTimeout(
      () => {
        channel.port1.close();
        reject(Error('The workspace did not respond. Retry.'));
      },
      // Chat can use the worker's full 55–60 second response window.
      route === 'status' ? 12000 : 70000,
    );
    channel.port1.onmessage = ({ data }) => {
      clearTimeout(timer);
      channel.port1.close();
      if (data.error) reject(Error(data.error));
      else resolve(data.data);
    };
    window.parent.postMessage({ type: 'flexhire-studio', route, body, event }, location.origin, [
      channel.port2,
    ]);
  });
}
const originalFetch = window.fetch.bind(window);
window.fetch = async (url, opt = {}) => {
  if (typeof url !== 'string' || !url.startsWith('/api/') || url.startsWith('/api/studio/'))
    return originalFetch(url, opt);
  const route = url.slice(5);
  const body = opt.body ? JSON.parse(opt.body) : null;
  if (body?.attemptId) body.recordId = websiteAttempts.get(body.attemptId);
  const data = await websiteCall(route, body, opt.headers?.['X-Message-Id']);
  if (route === 'resume/reports') data.forEach((x) => websiteAttempts.set(x.attemptId, x.recordId));
  return Response.json(data);
};
const websiteAttempts = new Map();
const websiteInit = websiteCall('init');
function setupField() {
  if (!state.role || state.setupComplete || websiteMode !== 'builder') return null;
  const meta = state.hiring || {};
  return studioFields.find(([k]) =>
    k === 'duration' ? !state.budget : k === 'count' ? !state.count : !meta[k],
  );
}
function websiteChat(prompt, options) {
  const field = setupField();
  if (field)
    return [
      field[1],
      field[2].map((t) => btn('role', t, '', 'mainChoice')).join('') +
        btn('role', 'Use defaults', '', '') +
        (!state.items.length
          ? btn('scenarios', 'Build from skills', 'Sparkles') + templateButton()
          : ''),
    ];
  if (state.role && !state.items.length && state.count)
    return [
      'Ready to draft your questions.',
      btn('role', 'Generate questions', 'Sparkles', 'mainChoice') +
        btn('manual', 'Add my own question', 'Plus') +
        btn('scenarios', 'Build from skills', 'Sparkles') +
        templateButton(),
    ];
  if (state.role && state.items.length)
    return [
      remaining() ? 'Describe the next question or ask me to fill the remaining slots.' : prompt,
      (readyToFinish() ? btn('review', 'Review interview', 'CheckCheck', 'mainChoice') : '') +
        options.replace(
          /<button[^>]*data-action="(?:manual|chooseManual)"[^>]*>.*?<\/button>/g,
          '',
        ) +
        (remaining() ? btn('manual', 'Add my own question', 'Plus') + templateButton() : '') +
        btn('role', 'Change setup'),
    ];
  return [prompt, options];
}
function setupSummary() {
  return studioFields
    .map(([k]) =>
      k === 'duration'
        ? state.budget + ' min'
        : k === 'count'
          ? state.count + ' questions'
          : state.hiring?.[k],
    )
    .filter(Boolean)
    .join(' · ');
}
function websiteReply(text, reply, intent = null) {
  input.value = '';
  message(text, 'user');
  message(reply);
  conversation = intent;
  return true;
}
async function websiteConversation(text) {
  const intent = answerFor(text, state, stage(), conversation);
  if (!intent) return false;
  if (intent.topic === 'idea' && !intent.text) return converse(text);
  if (intent.text && intent.topic !== 'unknown') return websiteReply(text, intent.text, intent);
  if (intent.topic !== 'unknown' || (intent.offer === 'question' && !setupField())) return false;
  // During setup, a question is a read-only turn, never a value for a hiring field.
  if (
    !/[?？]$|^(?:what|why|how|where|when|which|who|kya|kaise|kyun|batao|explain|can you|could you|tell me about)\b/i.test(
      text,
    )
  )
    return false;
  if (/^(?:can|could|would) you (?:add|create|change|remove|generate|set|make)\b/i.test(text))
    return false;
  if (model === 'Manual')
    return websiteReply(
      text,
      'AI generation is not configured here. I can help with the interview format, question count or timing. Your draft is unchanged.',
    );
  let reply;
  if (!['Manual', 'Offline'].includes(model)) {
    try {
      const result = await api('chat', {
        text: text.slice(0, 3000),
        role: state.role,
        history: state.history.slice(-6).map(([who, t]) => [who, t.slice(0, 350)]),
      });
      reply = result.reply?.trim();
    } catch {
      // Keep the pending field and provide a visible answer even on provider failure.
    }
  }
  return websiteReply(
    text,
    reply ||
      'I couldn’t reach the AI for that question. Your draft is unchanged. Retry, or ask about the current role, timing or question count.',
  );
}
async function websiteSend(text, fromTemplates = false) {
  const field = setupField();
  const choice =
    field?.[2].includes(text) || /^(?:use defaults|change setup|generate questions)$/i.test(text);
  if (!choice && (await websiteConversation(text))) return true;
  if (!state.role) return false;
  if (/^change setup$/i.test(text)) {
    snapshot();
    state.setupComplete = false;
    state.hiring = { category: state.hiring?.category };
    state.budget = null;
    conversation = null;
    input.value = '';
    return true;
  }
  if (!fromTemplates && !field && !/^generate questions$/i.test(text)) return false;
  if (field) {
    const [k] = field;
    const defaults = /^use defaults$/i.test(text);
    const meta = state.hiring || {};
    let value = text.trim();
    // A recruiter can specify the count and duration before reaching those prompts.
    if (
      !choice &&
      !state.items.length &&
      !/[?？]/.test(text) &&
      /\b(?:questions?|qsns?|sawaal|sawal|minutes?|mins?|hours?|hrs?)\b/i.test(text)
    ) {
      const parsed = await api('parse', { stage: 'role', text });
      if (parsed.count != null || parsed.minutes != null) {
        const count = parsed.count ?? state.count;
        const each = /\b(?:each|per question|har|every)\b/i.test(text);
        if (each && !count)
          throw Error('Tell me the question count before setting time per question.');
        const budget = parsed.minutes == null ? state.budget : parsed.minutes * (each ? count : 1);
        if (count != null && (!Number.isInteger(count) || count < 1 || count > 30))
          throw Error('Choose between 1 and 30 questions.');
        if (budget != null && (!Number.isInteger(budget) || budget < (count || 1) || budget > 180))
          throw Error('Allow at least one minute per question and no more than 180 minutes total.');
        snapshot();
        state.count = count;
        state.budget = budget;
        if (parsed.minutes != null) state.duration = each ? parsed.minutes : null;
        websiteReply(
          text,
          'Updated the plan for ' +
            state.role +
            ': ' +
            [count && count + ' questions', budget && budget + ' minutes total']
              .filter(Boolean)
              .join(', ') +
            '.',
        );
        return true;
      }
    }
    if (k === 'purpose' && !defaults) {
      const match = ['internship', 'campus', 'freelance', 'trainee', 'promotion', 'job'].find((x) =>
        value.toLowerCase().includes(x),
      );
      if (!match && !/full.?time|hiring/i.test(value))
        throw Error('Choose the hiring purpose above.');
      value = match || 'job';
    }
    if (!defaults && ['duration', 'count'].includes(k)) {
      const n =
        k === 'count'
          ? (await api('parse', { stage: 'count', text })).count
          : Number(value.match(/\d+/)?.[0]);
      if (!Number.isInteger(n) || n < 1 || n > (k === 'count' ? 30 : 180))
        throw Error('Enter a valid ' + k + '.');
      if (k === 'count' && state.budget < n) throw Error('Allow at least one minute per question.');
      value = n;
    }
    snapshot();
    input.value = '';
    conversation = null;
    if (activePrompt !== field[1]) message(field[1]);
    message(text, 'user');
    state.hiring = meta;
    if (defaults) {
      state.hiring = {
        purpose: 'job',
        experience_required: '0–2 years',
        qualifications: 'No degree required',
        skills: state.role,
        jd_text: state.role,
        assessment_rules: 'No outside assistance',
        tools: fromTemplates ? 'Mixed' : 'Spoken',
        ...meta,
      };
      state.count ||= Math.min(5, state.budget || 5);
      state.budget ||= Math.max(30, state.count);
    } else if (k === 'duration') state.budget = value;
    else if (k === 'count') state.count = value;
    else
      meta[k] =
        value === 'Use role skills'
          ? state.role
          : value === 'Use role and skills'
            ? state.role + ' · ' + meta.skills
            : value;
    if (setupField()) return true;
  }
  state.creationMode = 'ai';
  state.setupComplete = true;
  state.preferences = setupSummary().slice(0, 600);
  state.brief = (state.preferences + ' ' + (state.brief || '')).slice(0, 2400);
  if (state.items.length) {
    message('Updated setup. ' + setupSummary());
    return true;
  }
  if (fromTemplates) {
    state.creationMode = 'manual';
    message('Choose a template and review its tools. ' + setupSummary());
    return true;
  }
  message('Preparing ' + state.count + ' questions. ' + setupSummary());
  try {
    if (model === 'Manual' || model === 'Offline') throw Error('AI is offline.');
    await beginQuestions();
  } catch (error) {
    if (state.items.length || state.jd) throw error;
    if (/sql|notebook/i.test(state.hiring?.tools || ''))
      throw Error('AI is unavailable for this workspace. Retry generation when connected.');
    state.creationMode = 'ai';
    const rows = await api('draft', {
      role: state.role,
      brief: state.brief,
      tools: state.hiring?.tools,
      count: state.count,
    });
    message('AI is unavailable. Review this local role-based draft before saving.');
    addItems(rows.map((q, i) => build(q, i)));
  }
  return true;
}
async function websiteOpen() {
  const { job, preset, plan } = await websiteInit;
  if (websiteMode === 'reports') {
    localStorage.setItem(roomKey, JSON.stringify({ role: job.title, room: job.id }));
    await showReports();
    return;
  }
  if (plan) {
    state = {
      ...blank(),
      ...plan,
      items: plan.items.map((x) => ({ ...x, confirmed: true, tableConfirmed: true })),
      setupComplete: true,
      creationMode: 'ai',
    };
  } else if (job || preset) {
    const x = job || preset;
    state = { ...blank(), role: x.title, creationMode: 'ai', hiring: { category: x.category } };
    if (!job && preset?.skills) {
      state.hiring.skills = preset.skills;
      state.hiring.jd_text = preset.jd;
    }
    if (job) {
      for (const [key] of studioFields) if (job[key]) state.hiring[key] = job[key];
      state.budget = job.max_minutes;
      state.count = job.max_questions;
      state.brief = job.custom_questions || job.jd_text || '';
      if (job.custom_questions) message('Existing question brief: ' + job.custom_questions);
    }
  }
  render();
}
