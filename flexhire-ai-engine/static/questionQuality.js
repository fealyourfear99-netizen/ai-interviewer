// Recruiter-only views. Keep ratings on the private plan, never on candidate questions.
function draftBrief() {
  const h = state.hiring || {};
  const skills = state.jd
    ? state.jd.skills.filter((s) => s.required).map((s) => s.name)
    : h.skills && h.skills !== state.role
      ? h.skills
          .split(/[,;\n]/)
          .map((x) => x.trim())
          .filter((x) => x && x.length <= 65)
          .slice(0, 30)
      : [];
  return {
    role: state.role,
    skills,
    experience: h.experience_required || '',
    description: (h.jd_text || '').slice(0, 5000),
    company: state.companyScenario || '',
    resumeSkills: state.resume?.enabled ? state.resume.skills : [],
  };
}

async function openScenarioBuilder() {
  if (state.items.length) throw Error('Start with an empty draft.');
  const brief = draftBrief();
  const outline = await api('quality/outline', brief);
  const levels = ['0–2 years', '2–5 years', '5+ years'];
  const experience = levels[['easy', 'medium', 'hard'].indexOf(outline.level)];
  const available = !['Manual', 'Offline', 'Connecting'].includes(model);
  const count = Math.max(state.count || 3, outline.skills.length);
  modal(
    'Build from skills',
    '<p>' +
      esc(brief.role) +
      ' · Review the skills before generating questions.</p>' +
      '<label>Business scenario shown to candidates<input id="scenario" maxlength="180" placeholder="A delivery app handles refunds for late orders." value="' +
      esc(brief.company) +
      '"></label>' +
      '<label>Required skills, separated by commas<textarea id="skillNames" rows="2" placeholder="SQL, APIs, Communication">' +
      esc(outline.skills.join(', ')) +
      '</textarea></label>' +
      (state.jd ? '<small>Keep all required skills from the job description.</small>' : '') +
      '<div class="row"><label>Experience<select id="scenarioExp">' +
      levels
        .map((v) => '<option ' + (v === experience ? 'selected' : '') + '>' + v + '</option>')
        .join('') +
      '</select></label>' +
      '<label>Answer format<select id="scenarioMode"><option value="voice">Spoken</option><option value="written" ' +
      (state.hiring?.tools === 'Written' ? 'selected' : '') +
      '>Written</option></select></label></div>' +
      '<div class="row">' +
      field('Questions', 'scenarioCount', count, 'number', 'min="1" max="30"') +
      field(
        'Total minutes',
        'scenarioMinutes',
        state.budget || Math.max(15, count * 5),
        'number',
        'min="1" max="180"',
      ) +
      '</div>' +
      '<label>Question source<select id="scenarioSource"><option value="library">Scenario library</option>' +
      (available ? '<option value="ai">AI draft and review · ' + esc(model) + '</option>' : '') +
      '</select></label>' +
      '<p>Use public details only. AI mode shares the role, job brief and skills with the provider. Library questions fill any gaps.</p>',
    btn('close', 'Cancel') + btn('createScenarios', 'Create draft', 'Sparkles', 'primary'),
  );
}

async function createScenarios() {
  const brief = draftBrief();
  const count = Number($('#scenarioCount').value),
    budget = Number($('#scenarioMinutes').value);
  validateNumbers(count, 1, 30, 'Questions');
  validateNumbers(budget, count, 180, 'Minutes');
  const names = $('#skillNames')
    .value.split(/[,;\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!names.length || names.some((s) => s.length > 65) || names.length > count)
    throw Error('Enter 1–' + count + ' skills, up to 65 characters each.');
  if (state.jd) {
    const all = state.jd.skills.map((s) => s.name);
    if (names.some((n) => !all.includes(n)) || brief.skills.some((n) => !names.includes(n)))
      throw Error('Use the exact JD skill names and include all required skills.');
  }
  const config = {
    ...brief,
    skills: names,
    company: $('#scenario').value.trim(),
    experience: $('#scenarioExp').value,
    count,
    budget,
    mode: $('#scenarioMode').value,
    ai: $('#scenarioSource').value === 'ai',
  };
  const rows = [];
  if (!config.ai) rows.push(...(await api('quality/generate', config)));
  else {
    const button = $('[data-action=createScenarios]');
    // Keep large sets under the per-request time limit. Only publish a complete draft to the editor.
    const batchSize = model === 'Ollama' ? 1 : 5;
    while (rows.length < count) {
      const size = Math.min(batchSize, count - rows.length);
      button.textContent =
        'Preparing ' + (rows.length + 1) + '–' + (rows.length + size) + ' of ' + count;
      const next = await api('quality/generate', {
        ...config,
        batchSize: size,
        previous: rows.map((q) => q.text),
      });
      if (!button.isConnected || !dialog.open) return;
      if (!Array.isArray(next) || next.length !== size)
        throw Error('Incomplete batch. Please retry.');
      rows.push(...next);
    }
  }
  const items = rows.map((q, i) =>
    build(
      {
        ...q,
        confirmed: true,
        skillId: state.jd?.skills.find((s) => s.name === q.section)?.id || '',
      },
      i,
    ),
  );
  if (state.items.length) throw Error('Your draft changed. Review it before continuing.');
  snapshot();
  state.count = count;
  state.budget = budget;
  state.hiring = {
    purpose: 'job',
    jd_text: state.role,
    ...state.hiring,
    skills: names.join(', '),
    experience_required: config.experience,
    tools: config.mode === 'voice' ? 'Spoken' : 'Written',
  };
  state.setupComplete = true;
  state.creationMode = 'manual';
  state.companyScenario = config.company;
  state.preferences = setupSummary().slice(0, 600);
  dialog.close();
  addItems(items);
  if (config.ai)
    message(
      rows.filter((q) => q.source.startsWith('AI')).length +
        ' of ' +
        count +
        ' questions passed AI review. The rest came from the scenario library.',
    );
  review();
}

const feedbackKey = (q) =>
  JSON.stringify([q.text, q.difficulty, q.mode, q.expectedAnswer, q.expectedPoints]);
function questionFeedback(q) {
  const entry = state.qualityVotes?.[q.id];
  return entry?.key === feedbackKey(q) ? entry.rating : null;
}
function qualityVotes() {
  return Object.fromEntries(
    state.items.filter(questionFeedback).map((q) => [q.id, state.qualityVotes[q.id]]),
  );
}
const qualityRatings = {
  relevant: 'Relevant',
  unclear: 'Unclear',
  wrong_level: 'Wrong level',
  off_topic: 'Off topic',
};
function qualityReview() {
  modal('Question quality', '<section id="qualityPanel"></section>', btn('close', 'Back to draft'));
  showQuality();
}
async function showQuality() {
  const panel = $('#qualityPanel');
  if (!panel) return;
  panel.innerHTML = '<p role="status">Checking your draft…</p>';
  try {
    const items = state.items.map((q) => ({
      text: q.text,
      minutes: q.minutes,
      mode: q.mode,
      difficulty: q.difficulty || null,
      expectedAnswer: q.expectedAnswer || '',
      expectedPoints: q.expectedPoints || [],
      feedback: questionFeedback(q),
    }));
    const result = await api('quality/review', { ...draftBrief(), items });
    if (!panel.isConnected) return;
    const attention = result.rows.filter((r) => r.flags.length).length;
    const coverage = result.skills.length
      ? result.skills.length - result.missing.length + '/' + result.skills.length
      : '—';
    panel.innerHTML =
      '<div class="qualityCounts"><div><b>' +
      coverage +
      '</b>Skills named</div><div><b>' +
      attention +
      '</b>Need review</div><div><b id="ratingCount"></b>Rated relevant</div></div>' +
      '<p>Skill matches use wording. Relevance comes from your ratings. Saved with the interview.</p>' +
      (result.missing.length
        ? '<p class="qualityFlag">Missing skills · ' + esc(result.missing.join(', ')) + '</p>'
        : '') +
      (!result.skills.length
        ? '<p>No skill list detected. Add required skills in setup to check coverage.</p>'
        : '') +
      (result.resumeOverlap.length
        ? '<p>Resume checks enabled for · ' + esc(result.resumeOverlap.join(', ')) + '</p>'
        : '') +
      result.rows
        .map((r, i) => {
          const q = state.items[i];
          return (
            '<details class="qualityItem"><summary>Q' +
            (i + 1) +
            ' · ' +
            esc(r.skills.join(', ') || modeNames[q.mode || q.kind]) +
            ' · ' +
            esc(q.difficulty || 'Choose level') +
            (r.flags.length ? ' · Check' : '') +
            '</summary><p>' +
            esc(q.text) +
            '</p>' +
            r.flags.map((f) => '<p class="qualityFlag">' + esc(f) + '</p>').join('') +
            (q.source ? '<small>' + esc(q.source) + '</small><br>' : '') +
            (q.expectedAnswer ? '<b>Answer guide</b><p>' + esc(q.expectedAnswer) + '</p>' : '') +
            (q.expectedPoints?.length
              ? '<b>Scoring criteria</b><ul>' +
                q.expectedPoints.map((c) => '<li>' + esc(c) + '</li>').join('') +
                '</ul>'
              : '') +
            '<div class="row"><label>Recruiter rating<select data-rating="' +
            i +
            '"><option value="">Unrated</option>' +
            Object.entries(qualityRatings)
              .map(
                ([value, label]) =>
                  '<option value="' +
                  value +
                  '" ' +
                  (questionFeedback(q) === value ? 'selected' : '') +
                  '>' +
                  label +
                  '</option>',
              )
              .join('') +
            '</select></label>' +
            btn('edit', 'Edit Q' + (i + 1), 'Pencil', 'outline', i) +
            '</div></details>'
          );
        })
        .join('');
    function counts() {
      const votes = state.items.map(questionFeedback).filter(Boolean);
      panel.querySelector('#ratingCount').textContent = votes.length
        ? votes.filter((x) => x === 'relevant').length + '/' + votes.length
        : 'Unrated';
    }
    counts();
    panel.onchange = (e) => {
      if (!e.target.matches('[data-rating]')) return;
      const q = state.items[Number(e.target.dataset.rating)];
      state.qualityVotes ||= {};
      if (e.target.value)
        state.qualityVotes[q.id] = { rating: e.target.value, key: feedbackKey(q) };
      else delete state.qualityVotes[q.id];
      save();
      counts();
    };
  } catch (e) {
    panel.innerHTML =
      '<p role="alert">Could not check the draft. ' +
      esc(e.message) +
      '</p>' +
      btn('quality', 'Retry quality check');
  }
}
