function openEditor(kind = 'voice', i = -1, text = '', url = '', minutes = null) {
  const old = state.items[i];
  editor = {
    i,
    item: old
      ? structuredClone(old)
      : build({ kind, text, minutes: minutes || minutesFor(kind, 0) }),
    url: url || old?.repositoryUrl || '',
  };
  editor.item.kind = kind;
  if (!old && kind === 'voice' && !url && text) {
    const sample = exactTemplate(text);
    if (sample) editor.item = templateQuestion(sample, editor.item);
  }
  if (!old && kind !== 'voice') {
    editor.item.modeOverride = true;
    editor.item.mode = kind;
  }
  if (old && !old.expectedPoints?.length) {
    editor.item.expectedPoints =
      old.rubric?.map((r) => r.criterion) ||
      {
        code: ['Meets the input and output contract', 'Handles edge cases', 'Justifies complexity'],
        repo: [
          'Identifies the relevant code path',
          'Proposes a compatible change',
          'Explains a regression test',
        ],
        voice: [
          'Explains a relevant approach',
          'Supports it with a concrete example',
          'Explains a limitation or trade-off',
        ],
      }[old.kind];
  }
  prepareFormat(editor.item);
  if (!editor.url) editor.url = editor.item.repositoryUrl || '';
  drawEditor();
}
function collect() {
  const q = editor.item;
  readFormat(q);
  q.section = $('#sectionName').value.trim();
  const previous = JSON.stringify([q.text, q.tests]);
  if (q.text !== $('#question').value.trim()) {
    delete q.expectedPoints;
    delete q.followUps;
    delete q.rubric;
  }
  q.text = $('#question').value.trim();
  if ($('#jdSkill')) q.skillId = $('#jdSkill').value;
  q.minutes = Number($('#minutes').value);
  q.difficulty = $('#skillLevel').value;
  q.marks = Number($('#points').value);
  q.penalty = Number($('#penalty').value);
  q.expectedAnswer = $('#expectedAnswer').value.trim();
  delete q.rubric;
  if ($('#cases')) {
    q.tests = [...document.querySelectorAll('.case')].map((el) => ({
      input: el.children[0].value,
      expected: el.children[1].value,
    }));
    q.starter = $('#starter').value;
  }
  if (previous !== JSON.stringify([q.text, q.tests])) {
    q.verified = false;
    q.testSource = 'Review expected outputs';
  }
  if ($('#url')) {
    const u = $('#url').value.trim();
    if (editor.url !== u) q.repo = '';
    editor.url = u;
  }
}
function drawEditor() {
  const { item: q, i } = editor;
  const code = q.kind === 'code',
    repo = q.kind === 'repo';
  const cases = q.tests
    .map(
      (v, j) =>
        '<div class="case"><input aria-label="Input ' +
        (j + 1) +
        '" value="' +
        esc(v.input) +
        '" placeholder="Input JSON"><input aria-label="Expected ' +
        (j + 1) +
        '" value="' +
        esc(v.expected) +
        '" placeholder="Expected JSON">' +
        ib('dropCase', 'Remove test', 'X', j) +
        '</div>',
    )
    .join('');
  let html =
    btn('replaceTemplate', 'Browse templates', 'BookOpen', 'outline') +
    (q.source?.startsWith('Template · ')
      ? '<p class="templateOrigin">' + esc(q.source) + ' · Review the sample before sharing.</p>'
      : '') +
    formatControls(q) +
    field(
      'Section · optional',
      'sectionName',
      q.section || '',
      'text',
      'maxlength="50" placeholder="Interview or Practical by default"',
    ) +
    '<div class="row">' +
    field('Time in minutes', 'minutes', q.minutes, 'number', 'min="1" max="180"') +
    '</div>';
  html +=
    '<div class="row"><label>Difficulty<select id="skillLevel">' +
    ['easy', 'medium', 'hard']
      .map(
        (level) =>
          '<option ' +
          (level === (q.difficulty || 'medium') ? 'selected' : '') +
          '>' +
          level +
          '</option>',
      )
      .join('') +
    '</select></label>' +
    field('Points', 'points', pointsFor(q), 'number', 'min="6" max="100"') +
    '</div>';
  html += field(
    'Deduct for incorrect answer (0 = off)',
    'penalty',
    q.penalty || 0,
    'number',
    'min="0" max="100"',
  );
  if (state.jd)
    html +=
      '<label>JD skill<select id="jdSkill"><option value="">Detect from question</option>' +
      state.jd.skills
        .map(
          (s) =>
            '<option value="' +
            esc(s.id) +
            '" ' +
            (q.skillId === s.id ? 'selected' : '') +
            '>' +
            esc(s.name) +
            '</option>',
        )
        .join('') +
      '</select></label><p>Name the skill in your question.</p>';
  const settings = html;
  html = '';
  if (repo)
    html +=
      field(
        'Public GitHub repository',
        'url',
        editor.url,
        'url',
        'placeholder="https://github.com/owner/repository"',
      ) +
      '<div class="row">' +
      btn('analyze', 'Analyze repository', 'GitBranch', 'outline') +
      '</div>' +
      (q.repo
        ? '<div class="note">' + esc(q.analysis) + '</div>'
        : '<p>Reads the public file tree and a selected source file. No repository code is executed.</p>');
  html +=
    '<label for="question">Question ' +
    (code ? '· describe the JSON input and expected return value' : '') +
    '</label><textarea rows="4" maxlength="3000" id="question" placeholder="' +
    (code
      ? 'e.g. Two Sum'
      : repo
        ? 'Analyze a repository or describe your task'
        : 'What would you like to ask?') +
    '">' +
    esc(q.text) +
    '</textarea>';
  html +=
    '<label>Expected answer · recruiter only<textarea id="expectedAnswer" rows="3" maxlength="3000" placeholder="Describe a strong answer or generate one from the scoring guide.">' +
    esc(q.expectedAnswer || '') +
    '</textarea></label>';
  html += modeExtras(q);
  if (advanced(q.mode) || codeMode(q.mode) || q.mode === 'sql')
    html +=
      '<label class="shuffleLabel"><input type="checkbox" id="backup" ' +
      (q.fallback ? 'checked' : '') +
      '>Approve a written alternative if this workspace fails</label><p>' +
      (availableModes?.includes(q.mode) ? 'Available locally' : 'Unavailable locally') +
      '</p>';
  if (code)
    html +=
      '<div class="note">JavaScript compiler enabled. Candidates implement solve(input). Use one JSON value per field.</div><label for="starter">Starter code</label><textarea rows="3" id="starter" spellcheck="false">' +
      esc(q.starter || starter) +
      '</textarea><label>Test cases · ' +
      esc(q.testSource || 'Review expected outputs') +
      '</label>' +
      caseTools(q) +
      '<div id="cases">' +
      cases +
      '</div>';
  modal(
    (i === -1 ? 'Add' : 'Edit') + ' question ' + (i === -1 ? state.items.length + 1 : i + 1),
    '<div class="questionEditor"><section>' +
      settings +
      '</section><section>' +
      html +
      '</section></div>',
    btn('close', 'Cancel') + btn('saveItem', 'Save question', 'Check', 'primary'),
  );
  $('#points').oninput = () => {
    editor.customMarks = true;
  };
  $('#skillLevel').onchange = (e) => {
    if (i >= 0 || editor.customMarks) return;
    $('#points').value = { easy: 6, medium: 10, hard: 15 }[e.target.value];
  };
  bindFormat(q);
}
async function editorAction(a, i) {
  collect();
  const { item: q, i: pos } = editor;
  if (a === 'addCase') {
    if (q.tests.length >= 12) throw Error('Maximum 12 cases.');
    q.tests.push({ input: '', expected: '' });
  }
  if (a === 'dropCase') {
    q.verified = false;
    q.testSource = 'Review expected outputs';
    q.tests.splice(i, 1);
  }
  if (a === 'analyze') {
    if (!editor.url) throw Error('Paste a public GitHub repository URL.');
    const repo = await api('repository', { text: editor.url });
    delete q.reviewPatch;
    q.repo = repo.url;
    q.files = repo.editable || {};
    q.sourceFiles = repo.reviewed || [repo.file];
    q.repositoryUrl = editor.url;
    q.source = repo.source;
    q.analysis =
      repo.name +
      ' · ' +
      (repo.language || 'Source') +
      ' · ' +
      repo.files +
      ' matching files. Reviewed ' +
      q.sourceFiles.join(', ') +
      ' at ' +
      repo.sha.slice(0, 8) +
      '.';
    if (!q.text || q.text === q.previousTask) q.text = repo.text;
    q.previousTask = repo.text;
  }
  if (a === 'saveItem') {
    validateNumbers(q.minutes, 1, 180, 'Minutes');
    validateNumbers(q.marks, 6, 100, 'Points');
    validateNumbers(q.penalty, 0, q.marks, 'Deduction');
    q.confirmed = true;
    const duplicate = duplicates([...state.items.filter((_, j) => j !== pos), q]);
    if (duplicate) throw Error('This question is already in the draft.');
    if (q.text.length < 3) throw Error('Enter the question.');
    if (q.kind === 'repo' && !q.repo) throw Error('Analyze the public repository first.');
    if (q.kind === 'code') {
      q.language = 'javascript';
      if (!q.starter.trim()) throw Error('Provide a starter function.');
      if (!q.tests.length) {
        const known = await api('catalog', { text: q.text });
        if (
          !known ||
          ![known.title, known.text].some((v) => v.toLowerCase() === q.text.toLowerCase())
        )
          throw Error('Add or generate at least one case.');
        q.tests = known.tests;
        q.text = known.text;
        q.testSource = 'Verified examples';
      }
      for (const c of q.tests) {
        try {
          JSON.parse(c.input);
          JSON.parse(c.expected);
        } catch {
          throw Error('Both fields must be valid JSON. Wrap strings in double quotes.');
        }
      }
    } else {
      q.tests = [];
      q.starter = '';
      q.language = '';
    }
    if (q.kind !== 'repo') {
      q.repo = '';
      delete q.reviewPatch;
      delete q.files;
      delete q.analysis;
      delete q.repositoryUrl;
    }
    await validateFormat(q);
    if (state.jd) {
      const mapped = state.items.map((item) => ({ ...item }));
      mapped[pos < 0 ? mapped.length : pos] = q;
      await mapJD(mapped);
    }
    if (pos < 0) {
      if (state.items.length >= 30) throw Error('Maximum 30 questions.');
      addItems([q]);
    } else {
      snapshot();
      rehearsals.delete(q.id);
      if (levelFilter && q.difficulty !== levelFilter) levelFilter = '';
      state.items[pos] = q;
      index = pos;
      delete results[q.id];
      delete drafts[q.id];
      message('Updated Q' + (pos + 1) + '.');
    }

    dialog.close();
    render();

    return;
  }
  drawEditor();
  if (a === 'addCase') $('#cases .case:last-child input').focus();
}
function settings() {
  modal(
    'Interview brief',
    field('Position', 'role', state.role, 'text', 'maxlength="120"') +
      '<div class="row">' +
      field('Questions', 'count', state.count || 5, 'number', 'min="1" max="30"') +
      field('Total minutes (optional)', 'budget', state.budget || '', 'number', 'min="1"') +
      '</div><label>Question preferences<textarea id="brief" maxlength="3000" rows="3">' +
      esc(state.brief) +
      '</textarea></label><label>Difficulty<select id="difficulty"><option>Standard</option><option ' +
      (state.basic ? 'selected' : '') +
      '>Basic</option></select></label><p>Changes apply to new questions. Existing questions and approved exports stay unchanged.</p>',
    btn('apply', 'Update brief', 'Check', 'primary'),
  );
  if (state.jd) {
    $('#role').readOnly = true;
    $('#brief').readOnly = true;
  }
}
function review() {
  const ok = readyToFinish();
  const saved = localStorage.getItem(approvedKey);
  modal(
    'Review interview',
    (window.websiteCall && state.hiring
      ? '<p>' +
        esc(
          [state.hiring.experience_required, state.hiring.skills, state.hiring.tools]
            .filter(Boolean)
            .join(' · '),
        ) +
        '</p>'
      : '') +
      '<p>' +
      esc(state.role || 'No position yet') +
      ' · ' +
      state.items.length +
      ' / ' +
      (state.count || 0) +
      ' questions · ' +
      total() +
      ' minutes · ' +
      state.items.reduce((sum, q) => sum + (q.marks || 10), 0) +
      ' points</p>' +
      '<section id="qualityPanel"></section>' +
      (state.resume?.enabled
        ? '<p>Resume PDF required before start. Up to ' +
          state.resume.maxQuestions +
          ' resume questions before the timed plan.</p>'
        : '') +
      '<label class="shuffleLabel"><input type="checkbox" id="adaptive" ' +
      (state.adaptive ? 'checked' : '') +
      '>Adaptive follow-ups</label><p>With consent, ask one extra probe per spoken or written question, within the topic limit. Same deadline and marks. Human review decides the score.</p><label>Probes per topic<select id="topicLimit">' +
      [1, 2, 3]
        .map(
          (n) =>
            '<option ' + (n === (state.topicLimit ?? 2) ? 'selected' : '') + '>' + n + '</option>',
        )
        .join('') +
      '</select></label>' +
      policyForm() +
      '<label class="shuffleLabel"><input type="checkbox" id="shuffle" ' +
      (state.shuffle ? 'checked' : '') +
      '> Shuffle within the same difficulty, time and section</label><p>Each candidate gets the same core questions. Locked questions stay in place. Missing answers stay ungraded.</p>' +
      state.items
        .map(
          (q, i) =>
            '<button class="example" data-action="edit" data-index="' +
            i +
            '">' +
            (i + 1) +
            '. ' +
            esc(q.text) +
            ' (' +
            q.minutes +
            ' min weight · ' +
            modeNames[q.mode || q.kind] +
            ' · ' +
            esc(q.difficulty) +
            ' · ' +
            (q.marks || 10) +
            ' points' +
            (q.penalty ? ' / −' + q.penalty : '') +
            ')' +
            icon('Pencil') +
            '</button>',
        )
        .join('') +
      (ok
        ? '<div class="note">Review question wording, answer guides and test outputs before saving.</div>'
        : '<p class="danger">' +
          (!state.role
            ? 'Start by entering the role.'
            : remaining() || !state.count
              ? 'Finish adding your questions in the builder.'
              : 'Adjust the times to match your ' + state.budget + ' minute budget.') +
          '</p>'),
    (saved ? btn('previous', 'Last approved', 'Download', 'outline') : '') +
      (ok
        ? btn(
            'approve',
            window.websiteCall ? 'Save interview' : 'Publish & export',
            'CheckCheck',
            'primary',
          )
        : btn('close', 'Back to builder', 'ArrowLeft', 'primary')),
  );
  bindPolicy();
  showQuality();
}
function download(json) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  a.download = 'flexhire-interview-plan.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
