let levelFilter = '',
  dragIndex = -1;
const historyKey = approvedKey + '.history';
const pointsFor = (q) => q.marks || { easy: 6, medium: 10, hard: 15 }[q.difficulty] || 10;
const keyText = (t) =>
  t
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#]+/gu, ' ')
    .trim();
function duplicates(items) {
  const seen = new Map();
  for (const [i, q] of items.entries()) {
    const key = keyText(q.text);
    if (seen.has(key)) return 'Q' + (i + 1) + ' repeats Q' + seen.get(key) + '. Edit or remove it.';
    seen.set(key, i + 1);
  }
  return '';
}
function needsReview(q) {
  return !q.confirmed || !q.difficulty;
}
function reviewTimes(all = false) {
  const rows = state.items.map((q, i) => ({ q, i })).filter(({ q }) => all || needsReview(q));
  if (!rows.length) return;
  modal(
    'Time & difficulty',
    '<p>Confirm each question before publishing. You can adjust these settings later.</p>' +
      rows
        .map(
          ({ q, i }) =>
            '<section class="timeRow" data-pos="' +
            i +
            '"><strong>Q' +
            (i + 1) +
            '</strong> ' +
            esc(q.text) +
            '<p>' +
            modeNames[q.mode || q.kind] +
            ' · ' +
            (q.modeOverride ? 'Recruiter choice' : (q.modeConfidence || 'medium') + ' confidence') +
            (formatIssue(q) ? ' · ' + esc(formatIssue(q)) + ' in Edit' : '') +
            '</p>' +
            '<div class="row">' +
            field('Minutes', 'time' + i, q.minutes, 'number', 'min="1" max="180"') +
            '<label>Level<select id="level' +
            i +
            '">' +
            ['easy', 'medium', 'hard']
              .map(
                (l) =>
                  '<option ' +
                  (l === (q.difficulty || 'medium') ? 'selected' : '') +
                  '>' +
                  l +
                  '</option>',
              )
              .join('') +
            '</select></label></div></section>',
        )
        .join(''),
    btn('close', 'Later') + btn('saveTimes', 'Confirm settings', 'Check', 'primary'),
  );
}
function saveTimes() {
  const copy = structuredClone(state.items);
  for (const row of dialog.querySelectorAll('.timeRow')) {
    const i = Number(row.dataset.pos),
      q = copy[i],
      min = Number($('#time' + i).value),
      level = $('#level' + i).value;
    validateNumbers(min, 1, 180, 'Q' + (i + 1) + ' minutes');
    if (q.locked && q.confirmed && (q.minutes !== min || q.difficulty !== level))
      throw Error('Unlock Q' + (i + 1) + ' before editing.');
    if (!q.marks || (!q.confirmed && q.marks === pointsFor({ difficulty: q.difficulty })))
      q.marks = pointsFor({ difficulty: level });
    if (q.penalty > q.marks) throw Error('Reduce the deduction on Q' + (i + 1) + ' first.');
    Object.assign(q, { minutes: min, difficulty: level, confirmed: true });
    delete q.rubric;
  }
  snapshot();
  state.items = copy;
  dialog.close();
}
function moveQuestion(from, to) {
  if (busy || from === to || !state.items[from] || !state.items[to]) return;
  if (levelFilter) return toast('Select All levels before moving questions.');
  if (state.items.slice(Math.min(from, to), Math.max(from, to) + 1).some((q) => q.locked))
    return toast('Unlock the affected questions before moving.');
  snapshot();
  state.items.splice(to, 0, ...state.items.splice(from, 1));
  index = to;
  render();
  $('#draftList [data-pos="' + to + '"]')?.scrollIntoView({ block: 'nearest' });
}
const draftListEl = $('#draftList');
draftListEl.ondragstart = (e) => {
  const row = e.target.closest('.draftRow');
  if (!row || levelFilter || busy || !row.draggable) return e.preventDefault();
  dragIndex = Number(row.dataset.pos);
  e.dataTransfer.setData('text/plain', String(dragIndex));
  e.dataTransfer.effectAllowed = 'move';
};
function clearTarget() {
  draftListEl.querySelector('.target')?.classList.remove('target');
}
draftListEl.ondragover = (e) => {
  if (dragIndex < 0) return;
  e.preventDefault();
  clearTarget();
  e.target.closest('.draftRow')?.classList.add('target');
};
draftListEl.ondragend = () => {
  dragIndex = -1;
  clearTarget();
};
draftListEl.ondrop = (e) => {
  e.preventDefault();
  const row = e.target.closest('.draftRow');
  clearTarget();
  if (row) moveQuestion(dragIndex, Number(row.dataset.pos));
  dragIndex = -1;
};
function drawFilters() {
  if (!state.items.length) levelFilter = '';
  $('#reviewTools').innerHTML = state.items.length
    ? btn('quality', 'Question quality', 'CheckCheck', 'outline') +
      '<select aria-label="Filter difficulty" id="levels">' +
      ['', 'easy', 'medium', 'hard']
        .map(
          (l) =>
            '<option value="' +
            l +
            '" ' +
            (levelFilter === l ? 'selected' : '') +
            '>' +
            (l ? l[0].toUpperCase() + l.slice(1) : 'All levels') +
            '</option>',
        )
        .join('') +
      '</select>' +
      btn(
        'times',
        state.items.some(needsReview) ? 'Confirm time & level' : 'Time & level',
        'Clock3',
      )
    : '';
  if ($('#levels'))
    $('#levels').onchange = (e) => {
      levelFilter = e.target.value;
      renderDraft();
    };
}
let suggestion;
async function suggestChange(i, action) {
  const q = state.items[i];
  if (q.locked) throw Error('Unlock this question to make changes.');
  const data = await api('proposal', {
    action,
    role: state.role,
    skill: jdSkill(q)?.name || '',
    kind: q.kind,
    text: q.text,
    difficulty: q.difficulty || 'medium',
    minutes: q.minutes,
    previous: state.items.filter((item) => item !== q).map((item) => item.text),
  });
  suggestion = { i, id: q.id, data, action };
  modal(
    'Q' + (i + 1) + ' · ' + (action === 'answer' ? 'Expected answer' : 'Review suggestion'),
    (action === 'regenerate'
      ? '<h3>Original</h3><p>' + esc(q.text) + '</p><h3>Proposed wording</h3>'
      : '') +
      '<p>' +
      esc(data.text) +
      '</p><h3>Expected answer</h3><p>' +
      esc(data.answer) +
      '</p><ol>' +
      data.criteria.map((t) => '<li>' + esc(t) + '</li>').join('') +
      '</ol>' +
      (q.kind === 'code'
        ? '<p>Check the wording against the original tests before saving.</p>'
        : ''),
    btn('close', 'Keep original') + btn('useProposal', 'Review in editor', 'Pencil', 'primary'),
  );
}
function useProposal() {
  const { i, id, data, action } = suggestion,
    q = state.items[i];
  if (q.id !== id || q.locked) throw Error('This question changed. Retry.');
  openEditor(q.kind, i);
  if (action === 'regenerate')
    Object.assign(editor.item, {
      text: data.text,
      verified: false,
      followUps: [],
      source: 'AI revision',
    });
  Object.assign(editor.item, { expectedAnswer: data.answer, expectedPoints: data.criteria });
  if (action === 'regenerate') {
    prepareFormat(editor.item);
    if (isChoice(editor.item.mode)) editor.item.correct = [];
  }
  drawEditor();
}
function versions() {
  const latest = localStorage.getItem(approvedKey);
  const list = JSON.parse(localStorage.getItem(historyKey) || '[]');
  if (latest && list[0]?.id !== JSON.parse(latest).id) list.unshift(JSON.parse(latest));
  return list;
}
function rememberApproval(plan) {
  const list = [plan, ...versions()].slice(0, 10);
  while (list.length) {
    try {
      localStorage.setItem(historyKey, JSON.stringify(list));
      return;
    } catch {
      list.pop();
    }
  }
  throw Error('Insufficient storage for version history. Free browser space and retry.');
}
function showVersions() {
  modal(
    'Approved versions',
    '<p>Up to 10 versions saved in this browser. Restoring creates an editable draft and leaves published interviews unchanged.</p>' +
      versions()
        .map(
          (p, i) =>
            '<section class="timeRow"><strong>' +
            esc(p.role) +
            '</strong><p>' +
            esc(new Date(p.approvedAt).toLocaleString()) +
            ' · ' +
            p.count +
            ' questions · ' +
            p.durationMinutes +
            ' min</p>' +
            btn('restorePlan', 'Restore draft', '', 'outline', i) +
            btn('exportPlan', 'Download', 'Download', '', i) +
            '</section>',
        )
        .join(''),
    btn('close', 'Close'),
  );
}
function restorePlan(i) {
  const p = versions()[i];
  if (!confirm('Replace the current draft with this version? You can undo this.')) return;
  snapshot();
  state = {
    ...blank(),
    role: p.role,
    count: p.count,
    budget: p.budget,
    jd: p.jd,
    resume: p.resume,
    shuffle: p.shuffle,
    timing: p.timing,
    adaptive: p.adaptive,
    topicLimit: p.topicLimit,
    creationMode: 'manual',
    items: p.items.map((q) => ({ ...q, confirmed: true, tableConfirmed: true })),
  };
  conversation = null;
  levelFilter = '';
  index = 0;
  dialog.close();
  message('Restored an approved version as a draft.');
}
