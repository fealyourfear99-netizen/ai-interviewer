// Only the question contract is saved. Practice hints, solutions and UI flags stay out.
const templateButton = () => btn('templates', 'Browse templates', 'BookOpen', 'outline');
const templateList = interviewExamples.map((sample) => {
  if (sample.mode === 'editor')
    return {
      ...sample,
      mode: 'workspace',
      title: 'Edit question · Escalation map',
      tools: ['diagram', 'notes'],
      text: 'Map a support escalation from the help desk to engineering and explain each handoff.',
    };
  if (sample.mode === 'preview')
    return {
      ...sample,
      mode: 'workspace',
      title: 'Draft preview · Weekly signups',
      tools: ['sheet', 'chart', 'calculator', 'voice'],
      seedRows: [
        ['Week 1', '32'],
        ['Week 2', '41'],
        ['Week 3', '53'],
      ],
      text: 'Compare weekly signups, chart the trend and explain the percentage change from week one.',
    };
  return sample;
});
// Match only a complete prompt. Never infer answer keys from similar wording.
function exactTemplate(text) {
  const normalize = (value) => value.trim().replace(/\s+/g, ' ').toLowerCase();
  const value = normalize(text);
  return templateList.find((q) => normalize(q.text) === value);
}
function templateQuestion(sample, previous) {
  const { mode, text } = sample,
    kind = workspace(mode);
  const q = build({
    kind,
    text,
    mode,
    modeOverride: true,
    source: 'Template · ' + sample.title,
    difficulty: 'medium',
    minutes: previous?.minutes || minutesFor(kind, 0),
  });
  if (previous) {
    for (const key of ['id', 'section', 'marks', 'penalty', 'difficulty', 'skillId'])
      if (previous[key] != null) q[key] = previous[key];
  }
  for (const key of [
    'tools',
    'seedRows',
    'parts',
    'reply',
    'files',
    'repo',
    'starter',
    'options',
    'correct',
    'dataset',
    'tables',
  ]) {
    if (Object.hasOwn(sample, key)) q[key] = structuredClone(sample[key]);
  }
  if (mode === 'repo') {
    q.analysis =
      'Built-in invoice sample · ' +
      Object.keys(q.files).length +
      ' files. No external repository required.';
    q.reviewPatch = !!sample.diff;
    q.sourceFiles = Object.keys(q.files);
  }
  if (sample.cases) {
    q.tests = sample.cases.map(([input, expected]) => ({
      input: JSON.stringify(input),
      expected: JSON.stringify(expected),
    }));
    q.testSource = 'Sample cases · review before publishing';
  }
  prepareFormat(q);
  return q;
}
function browseTemplates(previous = null) {
  const picker = document.createElement('dialog');
  picker.className = 'templateLibrary';
  picker.setAttribute('aria-label', 'Question templates');
  const setup = window.websiteCall && setupField();
  picker.innerHTML = `<div class="row"><h2 class="grow">Question templates</h2><button class="icon" type="button" aria-label="Close templates">${icons.X}</button></div>
 <p>These examples are public. Adapt the question, tests and answer key for your interview.</p>
 ${setup ? `<div class="templateSetup"><label>Questions<input id="templateCount" type="number" min="1" max="30" required value="${state.count || Math.min(5, state.budget || 5)}"></label><label>Total minutes<input id="templateMinutes" type="number" min="1" max="180" required value="${state.budget || Math.max(30, state.count || 1)}"></label></div><small>Unanswered setup questions use defaults. You can change these later.</small>` : ''}
 <label>Find a template<input type="search" placeholder="Search by question, tool or format"></label>
 <div class="templateList">${templateList
   .map((sample, i) => {
     const tools = sample.tools?.map((t) => benchLabels[t]).join(' · ') || modeNames[sample.mode];
     return `<button type="button" data-template="${i}">${icons[sample.icon] || icons.PanelsTopLeft}<span><b>${esc(sample.title)}</b><small>${esc(tools)}</small><span>${esc(sample.text)}</span></span>${icons.ChevronRight}</button>`;
   })
   .join('')}</div><p role="status"></p>`;
  document.body.append(picker);
  const message = picker.querySelector('[role=status]');
  picker.querySelector('.icon').onclick = () => picker.close();
  picker.onclose = () => picker.remove();
  picker.querySelector('[type=search]').oninput = (e) => {
    const term = e.target.value.trim().toLowerCase();
    let count = 0;
    for (const b of picker.querySelectorAll('[data-template]')) {
      b.hidden = !b.textContent.toLowerCase().includes(term);
      if (!b.hidden) count++;
    }
    message.textContent = count ? '' : 'No matches. Try another skill or tool.';
  };
  picker.querySelector('.templateList').onclick = async (e) => {
    const button = e.target.closest('[data-template]');
    if (!button || button.disabled) return;
    const sample = templateList[Number(button.dataset.template)];
    if (
      previous?.item.text &&
      !confirm('Replace this question, answer key and tools? Time and points will stay the same.')
    )
      return;
    try {
      if (setup) {
        const count = $('#templateCount'),
          minutes = $('#templateMinutes');
        if (!count.reportValidity() || !minutes.reportValidity()) return;
        if (minutes.valueAsNumber < count.valueAsNumber)
          throw Error('Allow at least one minute per question.');
        state.count = count.valueAsNumber;
        state.budget = minutes.valueAsNumber;
        await websiteSend('Use defaults', true);
        render();
      }
      editor = { i: previous?.i ?? -1, item: templateQuestion(sample, previous?.item), url: '' };
      drawEditor();
      picker.close();
      if (interviewExamples[Number(button.dataset.template)].mode === 'preview')
        $('#previewTools').click();
    } catch (error) {
      message.textContent = error.message;
    }
  };
  picker.showModal();
}
