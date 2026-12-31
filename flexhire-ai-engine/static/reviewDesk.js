// Same editor in the recruiter preview and candidate room. Only approved excerpts are loaded.
function reviewLines(before, after) {
  const a = before ? before.split('\n') : [],
    b = after ? after.split('\n') : [];
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let m = a.length,
    n = b.length;
  while (m > start && n > start && a[m - 1] === b[n - 1]) {
    m--;
    n--;
  }
  const rows = [];
  const cols = n - start + 1;
  // Bound work on large edits. Show a replacement block when the changed region is too big.
  const matches = cols * (m - start + 1) <= 250000 ? new Uint32Array(cols * (m - start + 1)) : null;
  const at = (i, j) => (i - start) * cols + j - start;
  if (matches)
    for (let i = m - 1; i >= start; i--)
      for (let j = n - 1; j >= start; j--) {
        matches[at(i, j)] =
          a[i] === b[j]
            ? matches[at(i + 1, j + 1)] + 1
            : Math.max(matches[at(i + 1, j)], matches[at(i, j + 1)]);
      }
  let i = start,
    j = start;
  while (i < m || j < n) {
    if (i < m && j < n && a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (i < m && (j === n || !matches || matches[at(i + 1, j)] >= matches[at(i, j + 1)])) {
      rows.push({ line: i + 1, kind: 'deleted', text: a[i++] });
    } else rows.push({ line: j + 1, kind: 'added', text: b[j++] });
  }
  return rows;
}
function repoLab(root, q, d, save) {
  const get = (s) => root.querySelector(s);
  const original = q.files || {};
  const openPatch = q.reviewPatch && !d.files && original['src/cart.js'];
  d.files ||= { ...original };
  if (openPatch)
    d.files['src/cart.js'] = original['src/cart.js'].replace(
      'subtotal + discount',
      'subtotal - discount',
    );
  if (!Object.keys(d.files).length) d.files = { 'notes.md': '', 'changes.js': '' };
  if (!Object.hasOwn(d.files, d.active)) d.active = Object.keys(d.files)[0];
  const match = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/blob\/([0-9a-f]{40})\//i.exec(
    q.repo,
  );
  const name =
    q.repo === 'sample:invoice'
      ? 'Sample / <b>Invoices</b>'
      : match
        ? esc(match[1]) + ' / <b>' + esc(match[2]) + '</b>'
        : 'Project files';
  // Candidates stay inside the proctored room. Only the recruiter can open GitHub.
  const source = match && !document.body.classList.contains('candidate');
  root.parentElement.classList.add('reviewDesk');
  root.parentElement.querySelector('.labHead').hidden = true;
  root.innerHTML = `<div class="repoTop"><span>${icons.GitBranch} <span>${name}</span></span>
  ${source ? '<a href="' + esc(q.repo) + '" target="_blank" rel="noopener noreferrer" title="View commit on GitHub">' + match[3].slice(0, 7) + icons.ArrowUpRight + '</a>' : match ? '<code title="Source revision">' + match[3].slice(0, 7) + '</code>' : ''}
  <button type="button" id="changes" aria-expanded="false" aria-controls="fileDiff">${icons.GitFork} <span class="changeLabel">Review changes</span> <span id="diffCount">0</span></button></div>
  <div class="ide">
    <aside aria-label="Files"><div class="fileBar">Explorer<button type="button" class="newFile" aria-label="New file" title="New file">${icons.FilePlus2}</button></div><div class="fileCreator" hidden>
    <input type="text" placeholder="src/tests.js" aria-label="New file path" maxlength="90" autocomplete="off" autocapitalize="off" spellcheck="false">
    <small role="alert"></small><button type="button" class="addFile">Create</button><button type="button" class="cancelFile">Cancel</button>
    </div><div class="fileTree"></div></aside>
    <div class="codePane">
      <div class="tabStrip"><button type="button" class="filesToggle" aria-label="Toggle file explorer" title="Toggle file explorer">${icons.Menu}</button><nav aria-label="Open files"></nav></div>
      <div class="crumb"><span></span><button type="button" class="undoFile" title="Restore active file" aria-label="Restore active file">${icons.RotateCcw}</button></div>
      <textarea rows="13" wrap="off" aria-label="Source editor" autocapitalize="off" autocomplete="off" autocorrect="off"></textarea>
      <div class="repoFoot"><button type="button" class="lineNote">${icons.MessageSquare} Cite line</button><span class="cursorPos"></span><span class="language"></span></div>
    </div>
  </div>
  <div id="fileDiff" tabindex="-1" hidden></div>
  <div class="localOnly">${icons.Info} Edits stay in this interview. Nothing is pushed to GitHub.</div>`;
  const edit = get('textarea'),
    paint = highlight(edit),
    list = get('.fileTree'),
    nav = get('nav'),
    diff = get('#fileDiff'),
    changes = get('#changes'),
    toggle = get('.filesToggle');
  const changed = (file) => !Object.hasOwn(original, file) || original[file] !== d.files[file];
  const disk = (file) => (Object.hasOwn(original, file) ? original[file] : '');
  const ide = get('.ide');
  const hideFiles = (hidden) => {
    ide.classList.toggle('noTree', hidden);
    toggle.setAttribute('aria-expanded', String(!hidden));
  };
  hideFiles(root.clientWidth < 600);
  toggle.onclick = () => hideFiles(!ide.classList.contains('noTree'));
  const line = () => edit.value.slice(0, edit.selectionStart).split('\n');
  function position() {
    const lines = line();
    get('.cursorPos').textContent = 'Ln ' + lines.length + '   Col ' + (lines.at(-1).length + 1);
  }
  for (const e of ['click', 'keyup', 'select', 'selectionchange'])
    edit.addEventListener(e, position);
  get('.lineNote').onclick = () => {
    const field = document.getElementById('answer');
    const prefix =
      (field.value && !field.value.endsWith('\n') ? '\n' : '') +
      d.active +
      ':' +
      line().length +
      ' — ';
    if (field.value.length + prefix.length > field.maxLength) {
      field.focus();
      return;
    }
    field.setRangeText(prefix, field.value.length, field.value.length, 'end');
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.focus();
  };
  function status() {
    const files = Object.keys(d.files).filter(changed);
    get('#diffCount').textContent = files.length;
    get('.undoFile').disabled = !changed(d.active);
    for (const b of root.querySelectorAll('[data-file]')) {
      const active = b.dataset.file === d.active;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
      b.classList.toggle('modified', changed(b.dataset.file));
    }
    position();
    if (diff.hidden) return;
    diff.replaceChildren();
    if (!files.length)
      diff.textContent = 'No changes yet. Edit a file to compare it with the original.';
    for (const file of files) {
      const rows = reviewLines(disk(file), d.files[file]);
      const add = rows.filter((r) => r.kind === 'added').length;
      const head = action(
        file,
        () => {
          setReview(false);
          select(file);
          edit.focus();
        },
        diff,
      );
      head.className = 'diffHead';
      head.insertAdjacentHTML(
        'beforeend',
        '<span>+' + add + '</span><span>−' + (rows.length - add) + '</span>',
      );
      // Group adjacent edits. Avoid a DOM element per line for long files.
      let part, previous;
      for (const r of rows) {
        if (!previous || r.kind !== previous.kind || r.line !== previous.line + 1) {
          part = document.createElement('pre');
          part.className = r.kind;
          diff.append(part);
        }
        part.append(
          String(r.line).padStart(3) + '  ' + (r.kind === 'added' ? '+ ' : '− ') + r.text + '\n',
        );
        previous = r;
      }
    }
  }
  function setReview(show) {
    diff.hidden = !show;
    ide.hidden = show;
    changes.setAttribute('aria-expanded', String(show));
    get('.changeLabel').textContent = show ? 'Back to code' : 'Review changes';
    status();
  }
  changes.onclick = () => setReview(diff.hidden);
  function select(file) {
    d.active = file;
    edit.value = d.files[file];
    edit.setSelectionRange(0, 0);
    edit.scrollTop = edit.scrollLeft = 0;
    paint();
    get('.crumb span').textContent = file.split('/').join('  /  ');
    const ext = file.split('.').pop().toLowerCase();
    const langs = {
      js: 'JavaScript',
      ts: 'TypeScript',
      py: 'Python',
      md: 'Markdown',
      css: 'CSS',
      html: 'HTML',
      jsx: 'React',
      tsx: 'React',
      json: 'JSON',
    };
    get('.language').textContent = Object.hasOwn(langs, ext) ? langs[ext] : 'Text';
    status();
    const active = nav.querySelector('.active');
    nav.scrollLeft = active.offsetLeft;
  }
  function draw() {
    nav.replaceChildren();
    list.replaceChildren();
    const folders = new Map();
    const files = Object.keys(d.files);
    for (const file of files) {
      const parts = file.split('/'),
        base = parts.pop();
      let host = list,
        path = '';
      for (const name of parts) {
        path += name + '/';
        if (!folders.has(path)) {
          const folder = document.createElement('details');
          folder.open = true;
          folder.innerHTML = '<summary>' + icons.ChevronRight + esc(name) + '</summary>';
          host.append(folder);
          folders.set(path, folder);
        }
        host = folders.get(path);
      }
      for (const target of [host, nav]) {
        const b = action(
          base,
          () => {
            select(file);
            if (root.clientWidth < 600) hideFiles(true);
          },
          target,
          file,
        );
        b.dataset.file = file;
        b.innerHTML =
          (file.endsWith('.md') ? icons.FileText : icons.FileCode2) +
          '<span>' +
          esc(base) +
          '</span>';
      }
    }
    get('.newFile').disabled = files.length >= 8;
    select(d.active);
  }
  const creator = get('.fileCreator'),
    pathInput = get('.fileCreator input'),
    problem = get('.fileCreator small');
  function closeCreator() {
    creator.hidden = true;
    problem.textContent = pathInput.value = '';
    get('.newFile').focus();
  }
  get('.newFile').onclick = () => {
    creator.hidden = false;
    pathInput.focus();
  };
  get('.cancelFile').onclick = closeCreator;
  pathInput.onkeydown = (event) => {
    if (event.key === 'Escape') closeCreator();
    if (event.key === 'Enter') {
      event.preventDefault();
      get('.addFile').click();
    }
  };
  get('.addFile').onclick = () => {
    const file = pathInput.value.trim();
    if (
      !/^[a-zA-Z0-9][\w./-]{0,89}$/.test(file) ||
      file
        .split('/')
        .some((x) => ['', '.', '..', '__proto__', 'constructor', 'prototype'].includes(x)) ||
      Object.hasOwn(d.files, file) ||
      Object.keys(d.files).length >= 8
    ) {
      problem.textContent = Object.hasOwn(d.files, file)
        ? 'This file already exists.'
        : 'Use a relative path such as src/tests.js.';
      pathInput.focus();
      return;
    }
    closeCreator();
    if (root.clientWidth < 600) hideFiles(true);
    d.files[file] = '';
    d.active = file;
    draw();
    save();
    edit.focus();
  };
  get('.undoFile').onclick = () => {
    if (!confirm('Discard edits to ' + d.active + '?')) return;
    if (!Object.hasOwn(original, d.active) && Object.keys(d.files).length > 1) {
      delete d.files[d.active];
      d.active = Object.keys(d.files)[0];
    } else d.files[d.active] = disk(d.active);
    draw();
    save();
  };
  edit.oninput = () => {
    d.files[d.active] = edit.value;
    status();
    save();
  };
  draw();
  if (openPatch) setReview(true);
}
