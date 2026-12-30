const advanced = (m) => ['notebook', 'whiteboard', 'repo'].includes(m);
function labShell(q) {
  return (
    '<div id="lab" class="lab"><div class="labHead"><b>' +
    { notebook: 'Python · Notebook', whiteboard: 'Architecture canvas', repo: 'Project files' }[
      q.mode
    ] +
    '</b><small>Local workspace</small></div><div id="labBody"></div></div><label>' +
    (q.mode === 'repo' ? 'Review notes and test plan' : 'Design notes / explanation') +
    '<textarea id="answer" maxlength="3000" rows="3"></textarea></label>'
  );
}
function action(label, fn, el, title) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  b.title = title || label;
  b.onclick = fn;
  el.append(b);
  return b;
}
function highlight(el) {
  const box = document.createElement('div'),
    layer = document.createElement('pre');
  box.className = 'syntax';
  el.before(box);
  box.append(layer, el);
  el.spellcheck = false;
  layer.setAttribute('aria-hidden', 'true');
  const gutter = document.createElement('div');
  gutter.className = 'lineNumbers';
  gutter.setAttribute('aria-hidden', 'true');
  if (document.body.classList.contains('candidate')) box.prepend(gutter);
  const sync = () => {
    gutter.scrollTop = el.scrollTop;
    layer.scrollTop = el.scrollTop;
    layer.scrollLeft = el.scrollLeft;
  };
  const paint = () => {
    if (gutter.isConnected)
      gutter.textContent = el.value
        .split('\n')
        .map((_, i) => i + 1)
        .join('\n');
    layer.innerHTML =
      el.value
        .split(
          /(\/\/[^\n]*|#[^\n]*|"[^"\n]*"|'[^'\n]*'|\b(?:for|def|in|import|if|else|function|return|let|var|const|from|class|export|select|as|join|on|where|order|group|by|sum|count|limit|and|or|true|false|null|\d+)\b)/gi,
        )
        .map((s, i) =>
          i % 2
            ? '<b class="' + (/^[/"'#]/.test(s) ? 'literal' : 'keyword') + '">' + esc(s) + '</b>'
            : esc(s),
        )
        .join('') + '\n';
    sync();
  };
  el.addEventListener('input', paint);
  el.addEventListener('scroll', sync);
  paint();
  el.onkeydown = (e) => {
    if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault();
      el.setRangeText('  ', el.selectionStart, el.selectionEnd, 'end');
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
  };
  return paint;
}
function repoLab(root, q, d, save) {
  d.files ||= { ...q.files };
  if (!Object.keys(d.files).length) d.files = { 'notes.md': '', 'changes.js': '' };
  if (!Object.hasOwn(d.files, d.active)) d.active = Object.keys(d.files)[0];
  root.innerHTML =
    '<p>Edit the provided excerpts. Changes stay in this interview.</p><div class="ide"><aside></aside><div><nav></nav><textarea rows="16" aria-label="Source editor"></textarea></div></div><div class="boardTools"><button id="changes" aria-expanded="false" aria-controls="fileDiff">Review changes</button><small id="diffCount"></small></div><div hidden id="fileDiff"></div>';
  const edit = root.querySelector('textarea'),
    nav = root.querySelector('nav'),
    list = root.querySelector('aside'),
    paint = highlight(edit);
  const changes = root.querySelector('#changes'),
    diff = root.querySelector('#fileDiff');
  function updateDiff() {
    const changed = Object.keys(d.files).filter(
      (name) => (q.files?.[name] ?? '') !== d.files[name],
    );
    root.querySelector('#diffCount').textContent = changed.length + ' changed';
    if (diff.hidden) return;
    diff.replaceChildren();
    if (!changed.length) diff.textContent = 'No changes yet.';
    for (const file of changed) {
      const oldLines = (q.files?.[file] ?? '').split('\n'),
        lines = d.files[file].split('\n');
      let first = 0;
      while (first < oldLines.length && oldLines[first] === lines[first]) first++;
      while (oldLines.length > first && lines.length > first && oldLines.at(-1) === lines.at(-1)) {
        oldLines.pop();
        lines.pop();
      }
      const title = document.createElement('b');
      title.textContent = file + ' · from line ' + (first + 1);
      diff.append(title);
      for (const [sign, block] of [
        ['−', oldLines],
        ['+', lines],
      ]) {
        if (block.length <= first) continue;
        const part = document.createElement('pre');
        part.className = sign === '+' ? 'added' : 'deleted';
        part.textContent = block
          .slice(first)
          .map((line) => sign + ' ' + line)
          .join('\n');
        diff.append(part);
      }
    }
  }
  changes.onclick = () => {
    diff.hidden = !diff.hidden;
    changes.setAttribute('aria-expanded', String(!diff.hidden));
    changes.textContent = diff.hidden ? 'Review changes' : 'Hide changes';
    updateDiff();
  };
  function select(file) {
    d.active = file;
    edit.value = d.files[file];
    paint();
    for (const b of root.querySelectorAll('[data-file]'))
      b.classList.toggle('active', b.dataset.file === file);
  }
  function draw() {
    nav.replaceChildren();
    list.replaceChildren();
    for (const file of Object.keys(d.files)) {
      for (const el of [list, nav])
        action(
          el === list ? file : file.split('/').pop(),
          () => select(file),
          el,
          file,
        ).dataset.file = file;
    }
    action(
      '+ File',
      () => {
        const name = prompt('Relative file name');
        if (
          !name ||
          !/^[a-zA-Z0-9][\w./-]{0,89}$/.test(name) ||
          name.includes('..') ||
          Object.hasOwn(d.files, name) ||
          Object.keys(d.files).length >= 8
        )
          return;
        d.files[name] = '';
        d.active = name;
        draw();
        save();
      },
      list,
    );
    select(d.active);
    updateDiff();
  }
  edit.oninput = () => {
    d.files[d.active] = edit.value;
    updateDiff();
    save();
  };
  draw();
}
function boardLab(root, q, d, save) {
  d.nodes ||= [];
  d.edges ||= [];
  root.innerHTML =
    '<div class="boardTools"></div><div class="paper"><svg viewBox="0 0 700 420" xmlns="http://www.w3.org/2000/svg"></svg></div><p>Drag to move · double-click to rename · Arrow links the selected shape to the next one.</p>';
  const svg = root.querySelector('svg'),
    bar = root.firstChild;
  let selected,
    link = false,
    drag,
    undo = [];
  const snapshot = () => undo.push(JSON.stringify([d.nodes, d.edges]));
  for (const type of ['Client', 'Server', 'Database', 'Queue', 'Box', 'Circle'])
    action(
      '+ ' + type,
      () => {
        if (d.nodes.length >= 40) return;
        snapshot();
        selected = crypto.randomUUID();
        link = false;
        d.nodes.push({
          id: selected,
          type,
          text: type,
          x: 95 + (d.nodes.length % 4) * 168,
          y: 60 + (Math.floor(d.nodes.length / 4) % 4) * 95,
        });
        draw();
      },
      bar,
    );
  const arrow = action(
    'Arrow',
    () => {
      link = !!selected && !link;
      draw();
    },
    bar,
  );
  action('Rename', rename, bar);
  action(
    'Delete',
    () => {
      if (!selected) return;
      snapshot();
      d.nodes = d.nodes.filter((n) => n.id !== selected);
      d.edges = d.edges.filter((e) => !e.includes(selected));
      selected = null;
      link = false;
      draw();
    },
    bar,
  );
  action(
    'Undo',
    () => {
      if (!undo.length) return;
      [d.nodes, d.edges] = JSON.parse(undo.pop());
      selected = null;
      link = false;
      draw();
    },
    bar,
  );
  function rename() {
    const n = d.nodes.find((v) => v.id === selected);
    if (!n) return;
    const label = prompt('Label', n.text);
    if (label) {
      snapshot();
      n.text = label.slice(0, 24);
      draw();
    }
  }
  function draw() {
    arrow.classList.toggle('active', link);
    svg.innerHTML =
      '<defs><marker id="tip" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0 0 L8 4 L0 8Z" fill="#00735c"/></marker></defs>' +
      d.edges
        .map(([a, b]) => {
          const x = d.nodes.find((v) => v.id === a),
            y = d.nodes.find((v) => v.id === b),
            u = y.x - x.x,
            v = y.y - x.y,
            k = 1 / Math.max(1, Math.abs(u) / 68, Math.abs(v) / 31);
          return (
            '<line x1="' +
            Number(x.x) +
            '" y1="' +
            Number(x.y) +
            '" x2="' +
            (y.x - u * k) +
            '" y2="' +
            (y.y - v * k) +
            '" stroke="#00735c" stroke-width="2" marker-end="url(#tip)"/>'
          );
        })
        .join('') +
      d.nodes
        .map(
          (n) =>
            '<g data-node="' +
            esc(n.id) +
            '" transform="translate(' +
            Number(n.x) +
            ' ' +
            Number(n.y) +
            ')" stroke="' +
            (selected === n.id ? '#00735c' : '#71978e') +
            '" stroke-width="2" fill="' +
            (selected === n.id ? '#cff4e8' : 'white') +
            '">' +
            (n.type === 'Circle'
              ? '<ellipse rx="64" ry="29"/>'
              : '<rect x="-64" y="-28" width="128" height="56" rx="' +
                (n.type === 'Queue' ? 26 : 9) +
                '"/>') +
            (n.type === 'Database' ? '<ellipse cy="-18" rx="62" ry="9"/>' : '') +
            '<text text-anchor="middle" y="7" font-size="' +
            (n.text.length > 14 ? 9 : 14) +
            '" fill="#10231f" stroke="none">' +
            esc(n.text) +
            '</text></g>',
        )
        .join('');
    save();
  }
  svg.onpointerdown = (e) => {
    const id = e.target.closest('g')?.dataset.node;
    if (!id) return;
    if (link && selected !== id) {
      if (d.edges.length >= 200 || d.edges.some(([a, b]) => a === selected && b === id)) return;
      snapshot();
      d.edges.push([selected, id]);
      link = false;
      draw();
      return;
    }
    selected = id;
    drag = d.nodes.find((n) => n.id === id);
    snapshot();
    svg.setPointerCapture(e.pointerId);
    draw();
  };
  svg.onpointermove = (e) => {
    if (!drag) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    drag.x = Math.max(67, Math.min(633, Math.round(p.x)));
    drag.y = Math.max(31, Math.min(389, Math.round(p.y)));
    draw();
  };
  svg.onpointerup = svg.onpointercancel = () => (drag = null);
  svg.ondblclick = rename;
  draw();
}
async function pythonRun(root, cells, csv, button, saveResults) {
  let frame, timeout, listener;
  const status = root.querySelector('.kernelStatus');
  button.disabled = true;
  status.textContent = 'Loading local Python…';
  function finish(text) {
    status.textContent = text;
    button.disabled = false;
    clearTimeout(timeout);
    frame?.remove();
    if (root.isConnected) saveResults();
    window.removeEventListener('message', listener);
  }
  try {
    const assets = {};
    for (const file of [
      'pyodide.js',
      'pyodide.asm.js',
      'pyodide.asm.wasm',
      'pyodide-lock.json',
      'python_stdlib.zip',
    ]) {
      const r = await fetch('/python/' + file);
      if (!r.ok) throw Error();
      assets[file] = await r.arrayBuffer();
    }
    frame = document.createElement('iframe');
    frame.hidden = true;
    frame.sandbox = 'allow-scripts';
    listener = (e) => {
      if (e.source !== frame.contentWindow) return;
      const { ready, i, lines, done, error } = e.data || {};
      if (error) return finish(String(error));
      if (ready) {
        status.textContent = 'Running…';
        clearTimeout(timeout);
        timeout = setTimeout(() => finish('Time limit reached.'), 4000);
      }
      if (done) return finish('Run complete');
      if (!Array.isArray(lines) || !Number.isInteger(i)) return;
      const out = root.querySelectorAll('.output')[i];
      if (!out) return;
      out.replaceChildren();
      for (const s of lines.slice(0, 100)) {
        if (typeof s !== 'string') continue;
        if (s.startsWith('CHART:')) {
          try {
            const [labels, values] = JSON.parse(s.slice(6)),
              max = Math.max(1, ...values.map(Math.abs));
            values.slice(0, 30).forEach((v, j) => {
              const row = document.createElement('div');
              row.className = 'plot';
              row.innerHTML =
                '<span>' +
                esc(labels[j]) +
                '</span><meter max="' +
                max +
                '" value="' +
                Math.abs(v) +
                '"></meter> ' +
                esc(v);
              out.append(row);
            });
            continue;
          } catch {}
        }
        out.append(document.createTextNode(s.slice(0, 1000) + '\n'));
      }
    };
    window.addEventListener('message', listener);
    frame.src = '/kernel.html';
    frame.onload = () =>
      frame.contentWindow.postMessage({ assets, cells, csv }, '*', Object.values(assets));
    root.append(frame);
    timeout = setTimeout(
      () => finish('Python unavailable. Retry or use an approved alternative.'),
      20000,
    );
  } catch {
    finish('Python unavailable. Check connection and retry.');
  }
}
function notebookLab(root, q, d, save) {
  d.csv ??= q.dataset || 'region,sales\nNorth,120\nWest,85\nSouth,145';
  d.cells ||= ['print(rows[:3])', '# chart(labels, values)'];
  root.innerHTML =
    '<div class="boardTools"><label>CSV <input type="file" accept=".csv"></label></div><details><summary>Data preview</summary><pre></pre></details><p>Python 3 · rows is a list of dictionaries from /data.csv. Run all starts fresh. Use chart(labels, values) for bars.</p><div class="cells"></div><p role="status" class="kernelStatus"></p>';
  const bar = root.firstChild,
    list = root.querySelector('.cells'),
    preview = root.querySelector('pre');
  preview.textContent = d.csv.slice(0, 900);
  root.querySelector('input').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    if (f.size > 25000 || !f.name.toLowerCase().endsWith('.csv'))
      return alert('Choose a CSV under 25 KB.');
    d.csv = await f.text();
    clearOutputs();
    preview.textContent = d.csv.slice(0, 900);
    save();
  };
  function clearOutputs() {
    d.results = [];
    root.querySelectorAll('.output').forEach((x) => x.replaceChildren());
    root.querySelector('.kernelStatus').textContent = '';
  }
  function paint() {
    list.replaceChildren();
    d.cells.forEach((code, i) => {
      const box = document.createElement('section');
      list.append(box);
      box.innerHTML =
        '<b>In [' +
        (i + 1) +
        ']</b><textarea aria-label="Python cell ' +
        (i + 1) +
        '" rows="4"></textarea><pre class="output"></pre>';
      const el = box.querySelector('textarea');
      el.value = code;
      box.querySelector('.output').textContent = d.results?.[i] || '';
      el.oninput = () => {
        d.cells[i] = el.value;
        clearOutputs();
        save();
      };
      highlight(el);
      if (d.cells.length > 1)
        action(
          'Remove cell',
          () => {
            clearOutputs();
            d.cells.splice(i, 1);
            paint();
            save();
          },
          box,
        );
    });
  }
  action(
    '+ Cell',
    () => {
      if (d.cells.length >= 12) return;
      clearOutputs();
      d.cells.push('');
      paint();
      save();
    },
    bar,
  );
  const run = action(
    'Run all',
    () => {
      clearOutputs();
      const version = JSON.stringify([d.csv, d.cells]);
      pythonRun(root, [...d.cells], d.csv, run, () => {
        if (JSON.stringify([d.csv, d.cells]) !== version) {
          clearOutputs();
          root.querySelector('.kernelStatus').textContent =
            'Notebook changed. Run again to update results.';
        } else {
          d.results = [...root.querySelectorAll('.output')].map((x) => x.innerText.slice(0, 1500));
        }
        save();
      });
    },
    bar,
  );
  paint();
}
function mountLab(q, d = {}, save = () => {}) {
  const root = $('#labBody');
  if (root)
    ({ notebook: notebookLab, whiteboard: boardLab, repo: repoLab })[q.mode](root, q, d, save);
  if ($('#answer')?.classList.contains('code')) highlight($('#answer'));
}

function responseReview(x) {
  if (x.mode === 'workspace') return benchReview(x.answer);
  if (!advanced(x.mode) || !x.answer) return esc(x.answer || 'Skipped');
  try {
    const d = JSON.parse(x.answer);
    let content = '';
    if (x.mode === 'whiteboard') {
      if (
        !Array.isArray(d.nodes) ||
        d.nodes.length > 40 ||
        !Array.isArray(d.edges) ||
        d.edges.length > 200
      )
        throw Error();
      const host = document.createElement('div');
      boardLab(host, {}, d, () => {});
      content = '<div class="paper">' + host.querySelector('svg').outerHTML + '</div>';
    }
    if (x.mode === 'repo')
      content = Object.entries(d.files)
        .map(
          ([name, text]) =>
            '<details><summary>' + esc(name) + '</summary><pre>' + esc(text) + '</pre></details>',
        )
        .join('');
    if (x.mode === 'notebook')
      content =
        '<details><summary>Submitted CSV</summary><pre>' +
        esc(d.csv) +
        '</pre></details>' +
        d.cells
          .map(
            (cell, i) =>
              '<b>Cell ' +
              (i + 1) +
              '</b><pre>' +
              esc(cell) +
              '</pre><pre>' +
              esc(d.results?.[i] || '') +
              '</pre>',
          )
          .join('');
    return '<section class="labReport">' + content + esc(d.notes || '') + '</section>';
  } catch {
    return esc(x.answer);
  }
}
