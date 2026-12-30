let results = {},
  drafts = {},
  responses = {},
  hints = {};
function rowInfo(q, i) {
  return (
    '<div class="row"><span class="tag">' +
    icon(symbols[q.kind]) +
    'Q' +
    (i + 1) +
    ' · ' +
    modeNames[q.mode || q.kind] +
    '</span><div class="grow"></div><span class="meter">' +
    icon('Clock3') +
    q.minutes +
    ' min</span></div>'
  );
}
function renderScreen() {
  stopDictation();
  if (!document.body.classList.contains('view')) return;
  document.querySelector('#stage').scrollTop = 0;
  const q = state.items[index],
    n = state.items.length;
  if (!q) {
    show('chat');
    return;
  }
  $('#screenHead').innerHTML =
    btn('draft', 'Back to draft', 'ArrowLeft') +
    '<span>Question preview</span>' +
    btn('rubric', 'Expected answer', '', 'outline', index);
  const body = $('#stage');
  if (
    advanced(q.mode) ||
    ['workspace', 'mcq', 'multi', 'written', 'sql', 'email', 'custom', 'roleplay'].includes(q.mode)
  ) {
    body.innerHTML =
      '<div class="work">' +
      rowInfo(q, index) +
      '<h2>' +
      esc(q.text) +
      '</h2><p>' +
      esc(q.outputHint || '') +
      '</p>' +
      responseFields(q) +
      btn('edit', 'Edit question', 'Pencil', 'outline', index) +
      '</div>';
    if (q.mode === 'workspace') mountBench(body, q);
    else mountLab(q);
    if (q.mode === 'sql')
      $('#runTask').onclick = async () => {
        try {
          showRun(await api('formats/sql', { tables: q.tables, sql: $('#answer').value }));
        } catch (e) {
          $('#runOutput').textContent = e.message;
        }
      };
  } else if (q.kind === 'voice') {
    body.innerHTML =
      '<div class="center"><div class="orb" id="visual"><div id="drift"><div id="mesh"><canvas width="640" height="640" aria-hidden="true"></canvas></div></div></div><div class="eyebrow">' +
      icon('AudioLines') +
      (q ? 'Question ' + (index + 1) + ' of ' + state.count : 'AI interviewer') +
      '</div><h2>' +
      esc(
        q
          ? q.text
          : state.role
            ? 'Welcome to your ' + state.role + ' interview.'
            : 'Welcome to your interview.',
      ) +
      '</h2><p>' +
      esc(
        q
          ? 'Spoken response · ' + q.minutes + ' min'
          : state.role
            ? 'Your questions will appear here as you build the interview.'
            : 'This is how your interview will look to candidates.',
      ) +
      '</p><div class="controls">' +
      btn('listen', 'Play voice preview', 'Volume2', 'outline') +
      (q ? btn('edit', 'Edit', 'Pencil', 'outline', index) : '') +
      '</div>' +
      practicePanel(q) +
      '</div>';
    voiceOrb(body.querySelector('.orb'));
  } else {
    body.innerHTML =
      '<div class="work">' +
      rowInfo(q, index) +
      '<p>' +
      esc(q.text) +
      '</p>' +
      (q.kind === 'code'
        ? '<span class="tag">' +
          icon('SquareTerminal') +
          (q.mode === 'debug'
            ? 'Fix the implementation · '
            : q.mode === 'hybrid'
              ? 'Code then explain · '
              : '') +
          'JavaScript · solve(input)</span><textarea id="program" rows="8" spellcheck="false" aria-label="JavaScript code">' +
          esc(drafts[q.id] ?? q.starter) +
          '</textarea><div class="row">' +
          btn('run', 'Run tests', 'Play', 'primary') +
          btn('edit', 'Edit task', 'Pencil', 'outline', index) +
          '</div><div id="results">' +
          resultHtml(q) +
          '</div>'
        : '<a href="' +
          esc(q.repo) +
          '" target="_blank" rel="noopener noreferrer">Open source at ' +
          esc(q.repo.split('/blob/')[1]?.slice(0, 8)) +
          ' ↗</a><textarea id="response" aria-label="Repository response" placeholder="Describe your approach, proposed change and regression test…">' +
          esc(responses[q.id]) +
          '</textarea>' +
          btn('edit', 'Edit task', 'Pencil', 'outline', index)) +
      '<div class="item"><div class="row"><span class="tag grow">' +
      icon('Lightbulb') +
      'Approach assistant</span>' +
      btn('hint', 'Get a hint', 'Plus', 'outline') +
      '</div><div class="small">Concepts only. No code or solutions.</div><div id="hints">' +
      hintText(q) +
      '</div></div></div>';
    if ($('#program'))
      $('#program').oninput = (e) => {
        drafts[q.id] = e.target.value;
        delete results[q.id];
        $('#results').innerHTML = resultHtml(q);
      };
    if ($('#response')) $('#response').oninput = (e) => (responses[q.id] = e.target.value);
  }
  if ($('#program')) highlight($('#program'));
  $('#bar').innerHTML =
    '<span class="barTitle">' +
    esc(state.role || 'Interview draft') +
    '</span><div class="grow"></div><span class="small">' +
    icon('ListOrdered') +
    n +
    (state.count ? ' / ' + state.count : '') +
    ' questions</span><span class="divider"></span><span class="small">' +
    icon('Clock3') +
    total() +
    ' min</span>' +
    (q
      ? ib('prev', 'Previous question', 'ChevronLeft') + ib('next', 'Next question', 'ChevronRight')
      : '');
  if ($('#bar button')) {
    $('#bar button').disabled = index === 0;
    $('#bar button:last-child').disabled = index === n - 1;
  }
}
function resultHtml(q) {
  const arr = results[q.id];
  return (
    '<div class="small">' +
    (arr
      ? arr.filter((r) => r.ok).length + ' / ' + arr.length + ' passed'
      : 'Input → expected output') +
    '</div>' +
    q.tests
      .map(
        (c, i) =>
          '<pre>' +
          esc(c.input) +
          ' → ' +
          esc(c.expected) +
          (arr
            ? '<br><span class="' +
              (arr[i].ok ? 'pass' : 'fail') +
              '">' +
              (arr[i].ok ? 'Passed' : 'Failed · ' + esc(arr[i].error || arr[i].actual)) +
              '</span>'
            : '') +
          '</pre>',
      )
      .join('')
  );
}
function hintText(q) {
  const steps =
    q.kind === 'repo'
      ? [
          'Trace the entry point and identify the data crossing the function boundary.',
          'Consider one invalid input and a regression test that isolates its behavior.',
        ]
      : /target|pair|distinct indices/i.test(q.text)
        ? [
            'Identify what information from earlier elements could be reused.',
            'Compare the cost of repeated scans with a lookup structure.',
          ]
        : /balance|bracket/i.test(q.text)
          ? [
              'Think about the order in which open groups must close.',
              'Check what happens when a closing symbol has no matching opener.',
            ]
          : /sort|binary search/i.test(q.text)
            ? [
                'Identify what the input ordering guarantees.',
                'Test the boundaries when the search range becomes empty.',
              ]
            : [
                'Trace a tiny input by hand and identify the state you need to keep.',
                'Check an empty or minimal input. Estimate the time complexity before optimizing.',
              ];
  return steps
    .slice(0, hints[q.id] || 0)
    .map((t) => '<p class="hint">' + t + '</p>')
    .join('');
}
async function runTests(b) {
  const q = state.items[index];
  b.disabled = true;
  b.textContent = 'Running…';
  try {
    results[q.id] = await api('run', { code: $('#program').value, tests: q.tests });
    $('#results').innerHTML = resultHtml(q);
  } finally {
    b.disabled = false;
    b.innerHTML = icon('Play') + 'Run tests';
  }
}
function speak(b) {
  if (!window.speechSynthesis) return toast('Voice preview is unavailable in this browser.');
  const synth = window.speechSynthesis;
  if (synth.speaking) {
    synth.cancel();
    b.innerHTML = icon('Volume2') + 'Play voice preview';
    return;
  }
  const line = new SpeechSynthesisUtterance(
    rehearsals.get(state.items[index].id)?.at(-1)?.question || $('#stage h2').textContent,
  );
  line.onend = () => (b.innerHTML = icon('Volume2') + 'Play voice preview');
  line.onerror = (e) => {
    line.onend();
    if (!['interrupted', 'canceled'].includes(e.error))
      toast('No browser voice available. Check device voice settings.');
  };
  line.lang = /hindi|hi-IN/i.test(state.interviewLanguage || '') ? 'hi-IN' : 'en-IN';
  b.innerHTML = icon('Square') + 'Stop preview';
  synth.speak(line);
}
