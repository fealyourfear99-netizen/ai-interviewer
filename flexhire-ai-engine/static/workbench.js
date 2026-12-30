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
  const x = (i) => ((i + 0.5) / points.length) * 540 + 20;
  const y = (n) => 118 - (100 * (n - lo)) / (hi - lo || 1);
  const width = Math.min(70, 320 / points.length);
  const marks =
    shape === 'line'
      ? '<polyline points="' +
        values.map((v, i) => x(i) + ',' + y(v)).join(' ') +
        '" fill="none" stroke="#00735c" stroke-width="3"/>'
      : '';
  return (
    '<svg class="wbPlot" role="img" aria-label="Values from the spreadsheet" viewBox="0 0 580 153">' +
    [18, 43, 68, 93, 118, y(0)].map((h) => `<path d="M8,${h}H572" stroke="#c8dcd5"/>`).join('') +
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
        return `<g><title>${esc(name)} · ${esc(num)}</title>${mark}${number}<text text-anchor="middle" x="${x(i)}" y="143" fill="#355850" font-size="14">${points.length > 7 ? i + 1 : esc(name.slice(0, Math.min(14, Math.floor(54 / points.length))))}</text></g>`;
      })
      .join('') +
    '</svg>'
  );
}
function benchMarkup(q, preview = false) {
  const has = (t) => q.tools.includes(t);
  return `<div class="bench">
 ${
   has('sheet')
     ? `<section class="wbData">
 <div class="wbTitle"><b>Spreadsheet</b><button type="button" class="outline wbAdd">+ Row</button></div>
 <div class="wbGrid"><span>#</span><span>Label</span><span>Value</span><span></span></div>
 <div class="wbRows"></div><div class="wbTotals"></div>
 ${has('chart') ? '<div class="wbTitle"><b>Linked chart</b><select aria-label="Chart type" class="wbShape"><option value="bar">Bar chart</option><option value="line">Line chart</option></select></div><div class="wbChart"></div>' : ''}
 </section>`
     : ''
 }
 ${
   has('calculator')
     ? `<section class="wbMath"><b>Calculator</b>
 <div><input inputmode="decimal" aria-label="First number" placeholder="0">
 <select aria-label="Operation"><option>+</option><option>−</option><option>×</option><option>÷</option><option value="percent">% of</option></select>
 <input inputmode="decimal" aria-label="Second number" placeholder="0"><span>=</span><output>—</output></div>
 <small>Scratch work · Copy any results into your answer.</small></section>`
     : ''
 }
 ${has('diagram') ? '<div class="lab"><div class="labHead">Diagram</div><div class="wbBoard"></div></div>' : ''}
 ${has('email') ? '<section><b>Email draft</b><small>Draft only · Nothing is sent</small><label>Subject<input required maxlength="200" class="wbSubject"></label><label>Message<textarea class="wbMessage" required maxlength="6000" rows="5"></textarea></label></section>' : ''}
 ${has('notes') ? '<label>Written response<textarea required rows="4" maxlength="6000" class="wbNotes" placeholder="Write your recommendation and reasoning…"></textarea></label>' : ''}
 ${has('voice') ? '<section><b>Spoken explanation</b>' + (preview ? '<small>Microphone and playback are available in the interview.</small><textarea aria-label="Transcript preview" rows="3" placeholder="Editable transcript"></textarea>' : spokenFields()) + '</section>' : ''}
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
      el.tabIndex = -1;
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
    const rows = readRows(),
      nums = rows.filter((r) => cellNumber.test(r[1])).map((r) => Number(r[1]));
    const total = nums.reduce((n, m) => n + m, 0);
    get('.wbTotals').textContent =
      'Total   ' +
      printNumber(total) +
      '     ·     Average   ' +
      (nums.length ? printNumber(total / nums.length) : '—');
    if (shape) get('.wbChart').innerHTML = sheetVisual(rows, shape.value);
  };
  if (data) {
    if (shape) shape.value = draft.chart === 'line' ? 'line' : 'bar';
    const add = get('.wbAdd');
    const render = (rows) => {
      while (rows.length < 2) rows.push(['', '']);
      data.innerHTML = rows
        .map(
          ([name, value], i) => `<div class="wbGrid"><span>${i + 1}</span>
       <input aria-label="Row ${i + 1} label" maxlength="60" placeholder="Label" value="${esc(name)}">
       <input aria-label="Row ${i + 1} value" maxlength="22" inputmode="decimal" placeholder="0" value="${esc(value)}">
       <button type="button" aria-label="Remove row ${i + 1}">×</button></div>`,
        )
        .join('');
      add.disabled = rows.length >= 20;
      chart();
    };
    const allRows = () =>
      [...data.children].map((row) => [...row.querySelectorAll('input')].map((e) => e.value));
    add.onclick = () => {
      render([...allRows(), ['', '']]);
      data.lastChild.querySelector('input').focus();
    };
    data.onclick = (e) => {
      if (e.target.tagName !== 'BUTTON') return;
      const rows = allRows();
      rows.splice([...data.children].indexOf(e.target.parentElement), 1);
      render(rows);
      save();
    };
    render(structuredClone(draft.sheet || q.seedRows || []));
    get('.wbData').oninput = chart;
  }
  const math = get('.wbMath');
  if (math)
    math.oninput = () => {
      const [a, b] = [...math.querySelectorAll('input')].map((e) => e.value.trim());
      const op = math.querySelector('select').value;
      const out = math.querySelector('output');
      if (!cellNumber.test(a) || !cellNumber.test(b)) {
        out.textContent = '—';
        return;
      }
      const value = { '+': +a + +b, '−': a - b, '×': a * b, '÷': a / b, percent: (a * b) / 100 }[
        op
      ];
      out.textContent = Number.isFinite(value) ? printNumber(value) : 'Cannot divide by zero';
    };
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
