// One work product per question. The preview uses the same controls with disposable state.
const benchLabels = {
  sheet: 'Spreadsheet',
  chart: 'Chart',
  calculator: 'Calculator',
  diagram: 'Diagram',
  email: 'Email',
  notes: 'Written response',
  voice: 'Voice',
};
const cellNumber = /^-?[0-9]{1,12}(?:\.[0-9]{1,8})?$/;
const printNumber = (n) => n.toLocaleString('en-IN', { maximumFractionDigits: 8 });
function sheetVisual(rows, shape) {
  const points = rows.filter(([name, value]) => name.trim() && cellNumber.test(value));
  if (!points.length)
    return '<p class="wbEmpty">Add a label and value to plot your first point.</p>';
  const values = points.map(([, n]) => Number(n));
  const hi = Math.max(0, ...values),
    lo = Math.min(0, ...values);
  const span = points.length <= 5 ? 400 : 580;
  const x = (i) => ((i + 0.5) / points.length) * (span - 40) + 20;
  const y = (n) => 155 - (130 * (n - lo)) / (hi - lo || 1);
  const width = Math.min(70, 320 / points.length);
  const marks =
    shape === 'line'
      ? '<polyline points="' +
        values.map((v, i) => x(i) + ',' + y(v)).join(' ') +
        '" fill="none" stroke="#00735c" stroke-width="3"/>'
      : '';
  return (
    '<svg class="wbPlot" role="img" aria-label="Values from the spreadsheet" viewBox="0 0 ' +
    span +
    ' 190">' +
    [25, 57.5, 90, 122.5, 155, y(0)]
      .map((h) => `<path d="M8,${h}H${span - 8}" stroke="#c8dcd5"/>`)
      .join('') +
    marks +
    points
      .map(([name, num], i) => {
        const v = Number(num),
          col = v < 0 ? '#b15525' : '#00735c';
        const mark =
          shape === 'line'
            ? `<circle cx="${x(i)}" cy="${y(v)}" r="5" fill="${col}"/>`
            : `<rect x="${x(i) - width / 2}" y="${Math.min(y(0), y(v))}" width="${width}" height="${Math.max(1, Math.abs(y(v) - y(0)))}" rx="3" fill="${col}"/>`;
        const number =
          points.length <= 6 && num.length <= 8
            ? `<text x="${x(i)}" y="${y(v) - 7}" text-anchor="middle" font-size="13" fill="#163b32">${esc(num)}</text>`
            : '';
        return `<g><title>${esc(name)} · ${esc(num)}</title>${mark}${number}<text text-anchor="middle" x="${x(i)}" y="180" fill="#355850" font-size="14">${points.length > 7 ? i + 1 : esc(name.slice(0, Math.min(14, Math.floor((span - 40) / (points.length * 11)))))}</text></g>`;
      })
      .join('') +
    '</svg>'
  );
}
const toolIcons = {
  sheet: 'Table2',
  chart: 'ChartNoAxesColumn',
  calculator: 'Calculator',
  voice: 'Mic',
  email: 'Send',
  notes: 'FileText',
  diagram: 'GitBranch',
};
const toolHelp = {
  sheet: 'Edit a label or number. Use Add row for more data and Undo to restore a removed row.',
  chart:
    'Enter at least two complete rows in the spreadsheet. Choose a bar or line chart to compare them.',
  calculator:
    'Choose an operation. For % change, enter the starting value first and the new value second. The calculation is private scratch work.',
  diagram: 'Add two shapes, then connect them to show how information moves.',
  email: 'Write a subject and message. The draft stays in the interview.',
  notes: 'Explain your decision and give the evidence that led to it.',
  voice: 'Speak or type your explanation. Check the transcript before submitting.',
};
const roomInstructions = {
  voice:
    'Replay the question if needed. Use Speak if available, or type your answer and review the transcript.',
  roleplay:
    'Respond to the customer, then answer their follow-up. Check your transcript before submitting.',
  written: 'Type a response in your own words. Check the word count and review before submitting.',
  code: 'Edit solve(input). Run tests with Ctrl or ⌘ + Enter. Use Custom input for your own JSON case.',
  debug: 'Check the starting code, fix the bug and run tests. Try an edge case with Custom input.',
  hybrid: 'Edit solve(input), run tests, then explain your approach in the follow-up.',
  repo: 'Open a file, edit its interview copy and use Review changes to compare. Cite a line and describe your tests in the notes.',
  sql: 'Inspect the sample tables. Write a SQLite SELECT query, then use Run query to check the returned rows.',
  whiteboard:
    'Add shapes, move them on the canvas, then connect them. Explain the design in your notes.',
  notebook:
    'Wait for Python to load, then edit and run a cell. Check its output before submitting.',
  email: toolHelp.email,
  mcq: 'Choose one answer. Select another option to change it before submitting.',
  multi: 'Select every option that applies. Select a checked option again to clear it.',
  custom: 'Complete each required field. Check the units and the choices before submitting.',
};
function roomGuide(mode, tools) {
  const help = tools
    ? tools
        .map(
          (t) => '<li><strong>' + esc(benchLabels[t]) + '</strong> ' + esc(toolHelp[t]) + '</li>',
        )
        .join('')
    : '';
  if (!help && !Object.hasOwn(roomInstructions, mode)) return '';
  return `<details class="roomGuide"><summary>${icons.BookOpen}How to use${icons.ChevronDown}</summary>${help ? '<ul>' + help + '</ul>' : '<p>' + esc(roomInstructions[mode]) + '</p>'}</details>`;
}
function benchNavigation(q) {
  return `<div class="wbPath" role="group" aria-label="Jump to tool">${q.tools.map((t) => `<button type="button" data-jump="${esc(t)}">${icons[toolIcons[t]]}${esc(benchLabels[t])}${icons.ChevronRight}</button>`).join('')}</div>${roomGuide('workspace', q.tools)}`;
}
function benchPreview(q) {
  return `<div class="wbPreviewContent"><div class="wbPreviewHead"><small>${icons.PanelsTopLeft} Candidate preview</small><h3>${esc(q.text)}</h3>${esc(q.outputHint || '')}
 ${benchNavigation(q)}</div>${benchMarkup(q, true)}</div>`;
}
function benchMarkup(q, preview = false) {
  const has = (t) => q.tools.includes(t);
  const title = (id, label) => '<b>' + icons[toolIcons[id]] + label + '</b>';
  return `<div class="bench wbLive">
 ${
   has('sheet')
     ? `<div class="wbAnalysis">
 <section class="wbData">
 <div class="wbTitle">${title('sheet', 'Spreadsheet')}<button type="button" class="outline wbUndo" hidden>${icons.Undo2}Undo</button><button type="button" class="outline wbAdd">${icons.Plus}Add row</button></div>
 <div class="wbGrid"><span>#</span><span>Label</span><span>Value</span><span></span></div>
 <div class="wbRows"></div><div class="wbTotals"></div><div class="wbError" role="status"></div>
 </section>
 ${has('chart') ? `<section class="wbGraph"><div class="wbTitle">${title('chart', 'Linked chart')}<select aria-label="Chart type" class="wbShape"><option value="bar">Bar chart</option><option value="line">Line chart</option></select></div><div class="wbChart"></div></section>` : ''}
 </div>`
     : ''
 }
 ${
   has('calculator')
     ? `<section class="wbMath">
 <div class="wbTitle">${title('calculator', 'Calculator')}<small>Scratch work only</small></div>
 <div class="wbEquation"><input inputmode="decimal" aria-label="First number" placeholder="0">
 <select aria-label="Operation"><option>+</option><option>−</option><option>×</option><option>÷</option><option value="percent">% of</option><option value="change">% change</option></select>
 <input inputmode="decimal" aria-label="Second number" placeholder="0"><span>=</span><output aria-live="polite">—</output></div>
 <div class="wbResult"><small class="wbHint">Enter two numbers to calculate.</small>${has('voice') || has('notes') || has('email') ? '<button type="button" class="wbInsert outline" disabled>' + icons.Plus + 'Insert result</button>' : ''}</div></section>`
     : ''
 }
 ${has('diagram') ? '<div class="lab"><div class="labHead">' + title('diagram', 'Diagram') + '</div><div class="wbBoard"></div></div>' : ''}
 ${has('email') ? '<section>' + title('email', 'Email draft') + '<small>Draft only · Nothing is sent</small><label>Subject<input required maxlength="200" class="wbSubject"></label><label>Message<textarea class="wbMessage" required maxlength="6000" rows="5"></textarea></label></section>' : ''}
 ${has('notes') ? '<label>' + title('notes', 'Written response') + '<textarea required rows="4" maxlength="6000" class="wbNotes" placeholder="Write your recommendation and reasoning…"></textarea></label>' : ''}
 ${has('voice') ? '<section class="wbVoice"><div class="wbTitle">' + title('voice', 'Spoken explanation') + '<small class="wbWords">0 words</small></div>' + (preview ? '<small>Practice by typing here. Voice input is available during the interview on supported browsers.</small><textarea maxlength="6000" aria-label="Transcript preview" rows="4" placeholder="Explain what you found and what you recommend…"></textarea>' : spokenFields()) + '</section>' : ''}
 </div>`;
}
function mountBench(root, q, raw = '', save = () => {}) {
  const get = (s) => root.querySelector(s);
  const targets = {
    sheet: '.wbData',
    chart: '.wbShape',
    calculator: '.wbMath',
    diagram: '.wbBoard',
    email: '.wbSubject',
    notes: '.wbNotes',
    voice: '.voiceTools, [aria-label="Transcript preview"]',
  };
  for (const button of root.querySelectorAll('[data-jump]')) {
    button.onclick = () => {
      const el = get(targets[button.dataset.jump]);
      if (!el) return;
      root.querySelectorAll('[data-jump]').forEach((link) => link.removeAttribute('aria-current'));
      button.setAttribute('aria-current', 'true');
      if (el.tabIndex < 0) el.tabIndex = -1;
      el.focus({ preventScroll: true });
      el.scrollIntoView({
        block: 'center',
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
    };
  }
  let draft = {};
  try {
    draft = JSON.parse(raw) || {};
  } catch {}
  const board = draft.diagram || { nodes: [], edges: [] };
  const data = get('.wbRows'),
    shape = get('.wbShape');
  const readRows = () =>
    [...data.children]
      .map((row) => [...row.querySelectorAll('input')].map((e) => e.value.trim()))
      .filter((pair) => pair.some(Boolean));
  const chart = () => {
    const rows = readRows();
    const valid = rows.filter(([name, n]) => name && cellNumber.test(n));
    const nums = valid.map(([, n]) => Number(n));
    const total = nums.reduce((a, b) => a + b, 0);
    const stats = get('.wbTotals');
    stats.innerHTML = `<span>Total <b>${printNumber(total)}</b></span><span>Average <b>${nums.length ? printNumber(total / nums.length) : '—'}</b></span>`;
    const issues = [];
    for (const [i, row] of Array.from(data.children).entries()) {
      const [name, num] = row.querySelectorAll('input');
      const a = name.value.trim(),
        b = num.value.trim();
      const filled = Boolean(a || b);
      name.setAttribute('aria-invalid', String(filled && !a));
      num.setAttribute('aria-invalid', String(filled && !cellNumber.test(b)));
      if (filled && (!a || !cellNumber.test(b))) issues.push(i + 1);
    }
    get('.wbError').textContent = issues.length
      ? 'Excluded rows (' + issues.join(', ') + '). Add a label and a valid number.'
      : valid.length < (shape ? 2 : 1)
        ? 'Enter ' + (shape ? 'two complete rows for the chart.' : 'one complete row.')
        : '';
    if (shape)
      get('.wbChart').innerHTML =
        valid.length >= 2
          ? sheetVisual(valid, shape.value)
          : '<p class="wbEmpty">The chart needs two complete rows.</p>';
  };
  if (data) {
    if (shape) {
      shape.value = draft.chart === 'line' ? 'line' : 'bar';
      shape.onchange = chart;
    }
    const add = get('.wbAdd'),
      undo = get('.wbUndo');
    let removed;
    const render = (rows) => {
      while (rows.length < 2) rows.push(['', '']);
      data.innerHTML = rows
        .map(
          ([name, value], i) => `<div class="wbGrid"><span>${i + 1}</span>
       <input aria-label="Row ${i + 1} label" maxlength="60" placeholder="Label" value="${esc(name)}">
       <input aria-label="Row ${i + 1} value" maxlength="22" inputmode="decimal" placeholder="0" value="${esc(value)}">
       <button type="button" title="Remove row" aria-label="Remove row ${i + 1}">${icons.Trash2}</button></div>`,
        )
        .join('');
      add.disabled = rows.length >= 20;
      undo.hidden = !removed;
      undo.disabled = rows.length >= 20;
      chart();
    };
    const allRows = () =>
      Array.from(data.children, (row) => Array.from(row.querySelectorAll('input'), (e) => e.value));
    add.onclick = () => {
      render([...allRows(), ['', '']]);
      data.lastChild.querySelector('input').focus();
    };
    data.onclick = (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const rows = allRows(),
        index = Array.from(data.children).indexOf(btn.parentElement);
      removed = { index, row: rows.splice(index, 1)[0] };
      render(rows);
      undo.focus({ preventScroll: true });
      save();
    };
    undo.onclick = () => {
      if (!removed) return;
      const rows = allRows(),
        { index, row } = removed;
      if (rows.length === 2 && rows[1].every((v) => !v)) rows.pop();
      rows.splice(index, 0, row);
      removed = null;
      render(rows);
      data.children[index].querySelector('input').focus();
      save();
    };
    render(structuredClone(draft.sheet || q.seedRows || []));
    get('.wbData').oninput = chart;
  }
  const math = get('.wbMath');
  if (math) {
    const [first, second] = math.querySelectorAll('input');
    const op = math.querySelector('select'),
      out = math.querySelector('output'),
      hint = get('.wbHint'),
      insert = get('.wbInsert');
    const target =
      get('.wbNotes') ||
      get('.wbMessage') ||
      get('#answer') ||
      get('[aria-label="Transcript preview"]');
    const update = () => {
      const a = first.value.trim(),
        b = second.value.trim(),
        change = op.value === 'change';
      first.placeholder = change ? 'Start' : '0';
      second.placeholder = change ? 'End' : '0';
      out.textContent = '—';
      if (insert) insert.disabled = true;
      if (!cellNumber.test(a) || !cellNumber.test(b)) {
        hint.textContent =
          (a && !cellNumber.test(a)) || (b && !cellNumber.test(b))
            ? 'Enter numbers without commas.'
            : change
              ? 'Enter the starting value, then the new value.'
              : 'Enter two numbers to calculate.';
        return;
      }
      const value = {
        '+': +a + +b,
        '−': a - b,
        '×': a * b,
        '÷': a / b,
        percent: (a * b) / 100,
        change: ((b - a) / a) * 100,
      }[op.value];
      if (!Number.isFinite(value)) {
        hint.textContent = change ? 'Starting value cannot be zero.' : 'Cannot divide by zero.';
        return;
      }
      out.textContent = printNumber(value) + (change ? '%' : '');
      hint.textContent = insert
        ? 'Insert into ' +
          (target.matches('.wbNotes')
            ? 'written response'
            : target.matches('.wbMessage')
              ? 'email draft'
              : 'transcript') +
          '.'
        : 'Copy the result into your answer if needed.';
      if (insert) insert.disabled = false;
    };
    math.oninput = update;
    op.onchange = update;
    if (insert)
      insert.onclick = () => {
        const before = target.value;
        const next = before + (before && !/\s$/.test(before) ? ' ' : '') + out.textContent;
        if (next.length > target.maxLength) {
          hint.textContent = 'Shorten your answer before inserting.';
          return;
        }
        target.value = next;
        target.dispatchEvent(new Event('input', { bubbles: true }));
        target.focus();
      };
  }
  const notes = get('.wbNotes'),
    subject = get('.wbSubject'),
    message = get('.wbMessage'),
    voice = get('#answer');
  if (notes) notes.value = draft.notes || '';
  if (subject) {
    subject.value = draft.email?.subject || '';
    message.value = draft.email?.message || '';
  }
  if (voice) {
    voice.value = draft.voice || '';
    voice.maxLength = 6000;
  }
  const transcript = voice || get('[aria-label="Transcript preview"]');
  if (transcript && get('.wbWords')) {
    const count = () => {
      const n = transcript.value.trim().split(/\s+/).filter(Boolean).length;
      get('.wbWords').textContent = n + (n === 1 ? ' word' : ' words');
    };
    transcript.addEventListener('input', count);
    count();
  }
  if (get('.wbBoard')) {
    let ready = false;
    boardLab(get('.wbBoard'), q, board, () => {
      if (ready) save();
    });
    ready = true;
  }
  return {
    read() {
      return JSON.stringify({
        ...(data ? { sheet: readRows() } : {}),
        ...(shape ? { chart: shape.value } : {}),
        ...(notes ? { notes: notes.value } : {}),
        ...(subject ? { email: { subject: subject.value, message: message.value } } : {}),
        ...(get('.wbBoard') ? { diagram: board } : {}),
        ...(voice ? { voice: voice.value } : {}),
      });
    },
    issue() {
      if (data) {
        const rows = readRows();
        if (
          rows.length < (shape ? 2 : 1) ||
          rows.some(([label, n]) => !label || !cellNumber.test(n))
        )
          return (
            'Complete ' +
            (shape ? 'at least two rows' : 'a row') +
            ' with labels and decimal values.'
          );
      }
      if (get('.wbBoard') && !board.nodes.length) return 'Add a shape to your diagram.';
      for (const field of [notes, subject, message, voice]) {
        if (field && !field.value.trim() && !(field === voice && get('#incomplete')?.checked)) {
          field.focus();
          return 'Complete your response before submitting.';
        }
      }
      return '';
    },
  };
}
function benchReview(raw) {
  if (!raw) return 'Skipped';
  try {
    const r = JSON.parse(raw);
    const entry = (title, value) => '<b>' + title + '</b><pre>' + esc(value) + '</pre>';
    return (
      '<div class="bench">' +
      (r.sheet ? grid(['Label', 'Value'], r.sheet) : '') +
      (r.chart ? sheetVisual(r.sheet, r.chart) : '') +
      (r.diagram ? responseReview({ mode: 'whiteboard', answer: JSON.stringify(r.diagram) }) : '') +
      (r.email ? entry('Email draft', r.email.subject + '\n' + r.email.message) : '') +
      (r.notes ? entry('Written response', r.notes) : '') +
      (r.voice ? entry('Spoken explanation', r.voice) : '') +
      '</div>'
    );
  } catch {
    return esc(raw);
  }
}
