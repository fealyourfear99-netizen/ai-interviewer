const roomModes = {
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
          esc(v) +
          '</label>',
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
  return `<div class="editorHeader"><label for="answer">${label}</label>
    ${preview ? '' : '<button id="resetEditor" class="outline">Reset</button>'}</div>
    <textarea id="answer" maxlength="${sql ? 5000 : 20000}" rows="13" class="code" spellcheck="false">${sql ? '' : esc(q.starter)}</textarea>
    <div class="runTools"><button type="button" class="outline" id="runTask">${sql ? 'Run query' : 'Run tests'}</button>
    ${preview ? '' : '<small>Ctrl / ⌘ + Enter</small>'}</div>
    ${sql ? '' : '<details id="custom"><summary>Custom input</summary><label>Input (JSON)<textarea id="customInput" maxlength="3000" rows="2" placeholder="e.g. [2, 7, 11]"></textarea></label><button type="button" class="outline" id="runCustom">Run input</button></details>'}
    <div role="status" id="runOutput"></div>`;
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
