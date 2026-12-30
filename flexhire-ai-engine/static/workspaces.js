const roomModes = {
  workspace: { label: 'Combined workspace', wide: true, render: benchMarkup },
  email: { label: 'Email draft', render: taskFields },
  custom: { label: 'Case study', render: taskFields },
  roleplay: {
    label: 'Customer roleplay',
    render: (q, preview) => (preview ? '<p>Follow-up · ' + esc(q.reply) + '</p>' : spokenFields()),
  },
  voice: { label: 'Spoken answer', render: () => spokenFields() },
  written: {
    label: 'Written answer',
    render: () =>
      '<label>Your answer<textarea id="answer" rows="10" maxlength="20000"></textarea></label>',
  },
  code: { label: 'Coding', wide: true, render: editorFields },
  hybrid: { label: 'Code then explain', wide: true, render: editorFields },
  debug: { label: 'Debugging', wide: true, render: editorFields },
  sql: { label: 'SQL query', wide: true, render: editorFields },
  repo: { label: 'Repository review', wide: true, render: labShell },
  whiteboard: { label: 'System design', wide: true, render: labShell },
  notebook: { label: 'Data analysis', wide: true, render: labShell },
  mcq: { label: 'Single choice', render: choiceFields },
  multi: { label: 'Multiple choice', render: choiceFields },
};
function responseFields(q) {
  return (q.mode === 'sql' ? sampleTables(q) : '') + roomModes[q.mode].render(q, true);
}
function choiceFields(q) {
  const multi = q.mode === 'multi';
  return (
    '<fieldset class="candidateOptions"><legend>' +
    (multi ? 'Select all that apply' : 'Choose one answer') +
    '</legend>' +
    q.options
      .map(
        (v, i) =>
          '<label><input type="' +
          (multi ? 'checkbox' : 'radio') +
          '" name="selection" value="' +
          i +
          '">' +
          '<span class="optionLetter" aria-hidden="true">' +
          String.fromCharCode(65 + i) +
          '</span><span>' +
          esc(v) +
          '</span></label>',
      )
      .join('') +
    '</fieldset>'
  );
}
function sampleTables(q) {
  return Object.entries(q.tables)
    .map(([name, rows]) => {
      const cols = Object.keys(rows[0]);
      return (
        '<details open><summary>' +
        esc(name) +
        ' · ' +
        rows.length +
        ' rows</summary>' +
        grid(
          cols,
          rows.map((r) => cols.map((k) => r[k])),
        ) +
        '</details>'
      );
    })
    .join('');
}
function editorFields(q, preview = false) {
  const sql = q.mode === 'sql';
  const label = sql ? 'SQLite · SELECT query' : 'JavaScript · solve(input)';
  return `<div class="editorHeader"><label for="answer">${sql ? icons.Database : icons.FileCode2}${label}</label>
    ${preview ? '' : '<button id="resetEditor" class="outline">' + icons.RotateCcw + ' Reset</button>'}</div>
    <textarea id="answer" maxlength="${sql ? 5000 : 20000}" rows="13" class="code" spellcheck="false">${sql ? '' : esc(q.starter)}</textarea>
    <div class="runTools"><button type="button" class="outline" id="runTask">${sql ? 'Run query' : 'Run tests'}</button>
    ${preview ? '' : '<small>Ctrl / ⌘ + Enter</small>'}</div>
    ${sql ? '' : '<details id="custom"><summary>Custom input</summary><label>Input (JSON)<textarea id="customInput" maxlength="3000" rows="2" placeholder="e.g. [2, 7, 11]"></textarea></label><button type="button" class="outline" id="runCustom">Run input</button></details>'}
    <div class="resultPanel"><div class="outputLabel">${icons.SquareTerminal} ${sql ? 'Query results' : 'Test results'}</div><div role="status" id="runOutput" data-empty="${sql ? 'Run your query to see the rows here.' : 'Run tests to check your solution.'}"></div></div>`;
}
function mountEditor(q) {
  const input = $('#answer');
  const run = (custom) =>
    busy(async () => {
      const out = $('#runOutput');
      out.textContent = 'Running…';
      try {
        const payload = { session, turn, code: input.value };
        if (custom) {
          payload.customInput = $('#customInput').value.trim();
          try {
            JSON.parse(payload.customInput);
          } catch {
            throw Error('Enter valid JSON in Custom input.');
          }
        }
        const result = await call('practice', payload);
        if (!out.isConnected) return;
        if (custom) out.textContent = result.error || result.output;
        else showRun(result);
      } catch (error) {
        out.textContent = error.message;
      }
    });
  $('#runTask').onclick = () => run(false);
  if ($('#runCustom')) $('#runCustom').onclick = () => run(true);
  $('#resetEditor').onclick = () => {
    if (!confirm('Replace your work with the starting code?')) return;
    input.value = q.mode === 'sql' ? '' : q.starter;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.focus();
  };
  input.addEventListener('input', () => $('#runOutput').replaceChildren());
  input.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      $('#runTask').click();
    }
  });
}
function grid(cols, rows) {
  return (
    '<div class="sqlGrid"><table><thead><tr>' +
    cols.map((c) => '<th>' + esc(c) + '</th>').join('') +
    '</tr></thead><tbody>' +
    rows
      .map((r) => '<tr>' + r.map((v) => '<td>' + esc(v ?? 'NULL') + '</td>').join('') + '</tr>')
      .join('') +
    '</tbody></table></div>'
  );
}
function showRun(data) {
  $('#runOutput').innerHTML = data.columns
    ? grid(data.columns, data.rows) +
      (data.truncated ? 'First 50 rows' : data.rows.length + ' rows')
    : data.passed + ' / ' + data.total + ' tests passed';
}

function taskFields(q) {
  const email = q.mode === 'email';
  const parts = email
    ? [
        { label: 'Subject', kind: 'short' },
        { label: 'Message', kind: 'long' },
      ]
    : q.parts;
  return (
    '<div class="entryParts"><strong>' +
    (email ? icons.Send + ' New message' : icons.LayoutList + ' Your response') +
    '</strong><small>' +
    (email ? 'Draft only · No email will be sent' : parts.length + ' required fields') +
    '</small>' +
    parts
      .map((p, i) => {
        const attrs = ' data-part required id="part' + i + '"';
        const field =
          p.kind === 'choice'
            ? '<select' +
              attrs +
              '><option value="">Choose an option</option>' +
              p.options
                .map((o) => '<option value="' + esc(o) + '">' + esc(o) + '</option>')
                .join('') +
              '</select>'
            : p.kind === 'long'
              ? '<textarea' + attrs + ' rows="' + (email ? 9 : 4) + '" maxlength="6000"></textarea>'
              : '<input' +
                attrs +
                ' maxlength="200" ' +
                (p.kind === 'number'
                  ? 'inputmode="decimal" pattern="-?[0-9]+([.][0-9]+)?" title="Enter a number, for example 12.5"'
                  : '') +
                '>';
        return '<label>' + esc(p.label) + field + '</label>';
      })
      .join('') +
    '<textarea id="answer" hidden></textarea></div>'
  );
}
function mountParts() {
  const box = $('.entryParts');
  if (!box) return;
  const fields = [...box.querySelectorAll('[data-part]')],
    answer = $('#answer');
  if (answer.value) {
    try {
      const values = JSON.parse(answer.value);
      fields.forEach((el, i) => (el.value = values[i] ?? ''));
    } catch {
      answer.value = '';
    }
  }
  box.oninput = () => {
    const values = fields.map((el) => el.value);
    answer.value = values.some((v) => v.trim()) ? JSON.stringify(values) : '';
  };
}
function voiceRibbon() {
  const lines = Array.from({ length: 30 }, (_, i) => {
    const t = i / 29;
    let path = '';
    for (let x = 0; x <= 500; x += 4) {
      const envelope = Math.sin((Math.PI * x) / 500) ** 2;
      const y =
        65 +
        envelope *
          (38 * Math.sin(x / 48 + 3 * t) +
            18 * Math.cos(x / 22 - 3 * t) +
            10 * Math.sin(x / 80 + t * 6));
      path += (x ? 'L' : 'M') + x + ' ' + y.toFixed(1);
    }
    return '<path d="' + path + '" opacity="' + (i % 7 ? 0.42 : 0.95) + '"/>';
  });
  return (
    '<svg class="ribbon" viewBox="0 0 500 130" aria-hidden="true"><defs><linearGradient id="spectrum"><stop stop-color="#40bf91"/><stop offset=".52" stop-color="#9bffde"/><stop offset="1" stop-color="#ffe993"/></linearGradient></defs><g fill="none" stroke="url(#spectrum)">' +
    lines.join('') +
    '</g></svg>'
  );
}
