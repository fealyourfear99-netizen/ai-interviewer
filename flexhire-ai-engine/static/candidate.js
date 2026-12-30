const $ = (s) => document.querySelector(s),
  view = $('#content'),
  warn = $('#warning');
const room = location.hash.slice(1);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
let info, session, turn, recording, releaseVoice;
async function call(path, payload) {
  const r = await fetch(
    '/api/candidate/' + path,
    payload
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      : {},
  );
  const data = await r.json();
  if (!r.ok)
    throw Error(
      typeof data.detail === 'string' ? data.detail : 'Please check the input and retry.',
    );
  return data;
}
const resumeKey = 'lab-session-' + room + (window.websiteCall ? '.' + websiteTab : '');
let work = {},
  draftKey = '';
function keep() {
  if (!draftKey) return;
  dirtyAnswer();
  work.incomplete = Boolean($('#incomplete')?.checked);
  work.answer = $('#answer')?.value || '';
  work.selected = [...view.querySelectorAll('[name=selection]:checked')].map((x) =>
    Number(x.value),
  );
  try {
    sessionStorage.setItem(draftKey, JSON.stringify(work));
    if ($('#autosave')) $('#autosave').textContent = 'Saved in this tab';
  } catch {
    warn.textContent = 'Could not save this draft. Keep the tab open.';
  }
}
async function openRoom() {
  if (!/^[A-Za-z0-9_-]+$/.test(room)) throw Error('Open the approved interview link.');
  info = await call(room);
  const previous = info.resuming ? 'website' : sessionStorage.getItem(resumeKey);
  if (previous) {
    session = previous;
    try {
      return await advance(await call('recover', { session, turn: 0 }));
    } catch (e) {
      if (!/expired/i.test(e.message)) throw e;
      stopClock();
      sessionStorage.removeItem(resumeKey);
    }
  }
  $('#step').textContent = 'Before you start';
  view.innerHTML =
    '<h1>' +
    esc(info.role) +
    '</h1><p>' +
    info.count +
    ' planned questions · ' +
    mmss(info.timing.total) +
    ' total · ' +
    info.timing.mode +
    ' timing</p><p>Closing reserve ' +
    mmss(info.timing.closing) +
    '. Connection grace ' +
    info.timing.grace +
    's. Time starts at the first question. Only answers saved on the server count when time expires.</p>' +
    (info.resumeRequired
      ? '<label>Resume PDF · required<input id="upload" type="file" accept=".pdf,application/pdf"></label><p>Text PDFs only, up to 5 MB and 15 pages. We check evidence for ' +
        esc(info.skills.join(', ')) +
        '. The match score is informational. You can continue at any score.</p>' +
        (info.provider !== 'Manual' && !info.adaptive
          ? '<label><input id="ai" type="checkbox"> Allow ' +
            esc(info.provider) +
            ' to review relevant excerpts and resume answers for adaptive follow-ups. Leave unchecked for local matching and standard questions.</label>'
          : '')
      : '') +
    (info.adaptive && info.provider !== 'Manual'
      ? '<label><input id="ai" type="checkbox"> Allow ' +
        esc(info.provider) +
        ' to review excerpts from the resume, questions and recent spoken or written answers for adaptive follow-ups and provisional evidence review. Leave off for the standard plan.</label>'
      : '') +
    (window.websiteCall
      ? '<p>Responses are saved for the hiring team. '
      : '<p>The local studio processes extracted text and temporarily keeps skill evidence and responses for the recruiter. No PDF file is stored. ') +
    (window.websiteCall
      ? ''
      : info.recovery
        ? 'Windows saves encrypted recovery data including work and answers.'
        : 'This session runs in memory only.') +
    (window.websiteCall ? '' : ' Access lasts two hours, extended for longer sessions.') +
    '</p><button class="primary" id="begin" ' +
    (info.resumeRequired ? 'disabled' : '') +
    '>' +
    (info.resumeRequired ? 'Check resume' : 'Start interview') +
    '</button>';
  if ($('#upload'))
    $('#upload').onchange = () => {
      warn.textContent = '';
      $('#begin').disabled = !$('#upload').files.length;
    };
  $('#begin').onclick = () =>
    busy(async () => {
      const pages = info.resumeRequired ? await readPDF($('#upload').files[0]) : [];
      const result = await call('start', { room, pages, useAI: !!$('#ai')?.checked });
      session = result.session;
      if (!result.report) return start(result);
      const r = result.report;
      $('#step').textContent = 'Resume reviewed';
      view.innerHTML =
        '<h1>Resume evidence</h1><div class="score">' +
        r.score +
        '/100</div><p>' +
        esc(r.method) +
        (r.fallback ? ' (AI review unavailable)' : '') +
        ' · 0 missing, 1 listed, 2 applied. Required skills have double weight. This describes the document, not a hiring decision.</p>' +
        r.skills
          .map(
            (s) =>
              '<details><summary>' +
              esc(s.skill) +
              ' · ' +
              s.points +
              '/2</summary><p>' +
              (s.page
                ? 'Page ' + s.page + ' · ' + esc(s.evidence)
                : 'No relevant evidence found.') +
              '</p></details>',
          )
          .join('') +
        '<p>' +
        (result.resumeQuestions
          ? result.resumeQuestions + ' resume questions, then the approved interview.'
          : 'No matching claims found. Continue with the approved interview.') +
        '</p><button id="start" class="primary">Start interview</button>';
      $('#start').onclick = () => start(result);
    });
}
function start(result) {
  sessionStorage.setItem(resumeKey, session);
  window.dispatchEvent(
    new CustomEvent('flexhire:interview-ready', {
      detail: { role: info.role, resumeChecked: info.resumeRequired },
    }),
  );
  return advance(result);
}
async function busy(fn) {
  warn.textContent = '';
  const controls = [...view.querySelectorAll('button,input,textarea')];
  const saved = controls.map((el) => el.disabled);
  controls.forEach((el) => (el.disabled = true));
  try {
    await fn();
  } catch (e) {
    warn.textContent = e.message;
  } finally {
    controls.forEach((el, i) => (el.disabled = saved[i]));
  }
}
async function advance(state, backup = false) {
  releaseVoice?.();
  releaseVoice = null;
  stopClock();
  view.inert = false;
  view.oninput = null;
  if (state.done) return show(state);
  view.innerHTML = '<p role="status">Preparing the next workspace…</p>';
  try {
    await new Promise((resolve) => requestAnimationFrame(() => resolve()));
    const data = await call('ready', { session, turn: state.turn, backup });
    if (data.awaitingReady) return advance(data);
    show(data);
  } catch (error) {
    warn.textContent = error.message;
    view.innerHTML = '<button id="retry">Retry opening question</button>';
    $('#retry').onclick = () => busy(() => advance(state));
  }
}
function show(data) {
  window.scrollTo(0, 0);
  if (data.done) {
    delete view.dataset.mode;
    stopClock();
    sessionStorage.removeItem(resumeKey);
    document.body.classList.remove('wideLab');
    $('#step').textContent = 'Complete';
    view.innerHTML =
      '<h1>Thank you</h1><p>Your answers have been submitted to the hiring team.</p>';
    if (data.timedOut)
      view.insertAdjacentHTML(
        'beforeend',
        '<p>Time expired on ' +
          data.timedOut +
          ' question(s). Your last server-saved work was submitted.</p>',
      );
    if (data.closing) {
      view.insertAdjacentHTML(
        'beforeend',
        '<p id="closingNote">Answers are locked. You can close this tab.</p>',
      );
      const end = performance.now() + 1000 * data.closing;
      const id = setInterval(() => {
        const left = (end - performance.now()) / 1000;
        $('#closingNote').textContent =
          left > 0
            ? 'Answers are locked. You can close this tab. Closing · ' + mmss(left)
            : 'Interview complete. You can close this tab.';
        if (left <= 0) clearInterval(id);
      }, 1000);
    }
    return;
  }
  if (data.turn !== turn && turn !== undefined && data.turn > turn + 1)
    warn.textContent = 'Time expired. Your latest server-saved work was submitted.';
  turn = data.turn;
  const q = data.question;
  if (!Object.hasOwn(roomModes, q.mode))
    throw Error('This question needs an updated workspace. Reload or contact your recruiter.');
  const mode = roomModes[q.mode];
  view.dataset.mode = q.mode;
  // The hosted bridge uses the same placeholder session for every candidate.
  draftKey = 'work-' + (data.draftScope || session) + '-' + turn + '-' + q.mode;
  let local;
  work = {};
  try {
    const value = JSON.parse(sessionStorage.getItem(draftKey) || 'null');
    if (value && typeof value === 'object' && !Array.isArray(value)) local = work = value;
  } catch {
    warn.textContent = 'Local draft unavailable. Using the last server save.';
  }
  if (!local && data.draft) {
    work = {
      incomplete: data.draft.incomplete,
      answer: data.draft.answer,
      selected: data.draft.selected,
    };
    if (advanced(q.mode) && work.answer) {
      try {
        work = JSON.parse(work.answer);
        work.answer = work.notes || '';
      } catch {}
    }
  }
  view.oninput = null;
  document.body.classList.toggle('wideLab', !!mode.wide);
  $('#step').textContent =
    (data.resume ? 'Resume · ' : '') +
    data.number +
    ' of ' +
    data.total +
    (q.minutes
      ? ' · ' +
        mmss(q.timeBudgetSeconds) +
        ' target · ' +
        q.difficulty +
        ' · ' +
        q.marks +
        ' pts' +
        (q.penalty ? ' / −' + q.penalty + ' incorrect' : '')
      : '') +
    (q.depth ? ' · Follow-up ' + q.depth : '');
  const voice = q.mode === 'voice';
  const defaultOutputs = new Set([
    'Spoken explanation',
    'Repository analysis',
    'JavaScript solve(input)',
    'SQLite · SELECT query',
    'One choice',
    'All matching choices',
    'Written response',
  ]);
  const wave = voice
    ? '<div class="soundWave" aria-hidden="true">' +
      [9, 18, 26, 16, 32, 44, 22, 35, 51, 32, 17, 27, 40, 26, 16, 10]
        .map(
          (h, i) => '<i style="height:' + h + 'px;animation-delay:-' + (i % 5) * 0.12 + 's"></i>',
        )
        .join('') +
      '</div>'
    : '';
  view.innerHTML = `<div class="turnBody ${mode.wide ? 'split' : ''}">
      <section class="brief">
        <div class="roomType">${mode.label}</div>
        ${wave}
        ${data.transition ? '<p class="bridge">' + esc(data.transition) + '</p>' : ''}
        <h1 id="prompt" tabindex="-1">${esc(q.text)}</h1>
        ${q.evidence ? '<blockquote>Resume · Page ' + esc(q.page) + (q.text.includes(q.evidence) ? '' : '<br>' + esc(q.evidence)) + '</blockquote>' : ''}
        ${q.mode === 'repo' && q.repo ? '<p><a href="' + esc(q.repo) + '" target="_blank" rel="noopener noreferrer">Open source on GitHub ↗</a></p>' : ''}
        ${q.expectedOutput && q.expectedOutput !== mode.label && !defaultOutputs.has(q.expectedOutput) ? '<p>' + esc(q.expectedOutput) + '</p>' : ''}
        ${q.mode === 'sql' ? sampleTables(q) : ''}
        ${q.phase === 'explain' ? '<details><summary>Your submitted code</summary><pre>' + esc(q.starter) + '</pre></details>' : ''}
      </section>
      <section class="response">${mode.render(q)}</section>
    </div>
    <div class="submitRow"><button id="skip">Skip</button><button id="sendAnswer" class="primary">Submit answer</button></div>`;
  $('#prompt').focus({ preventScroll: true });
  const tools = document.createElement('div');
  tools.className = 'boardTools';
  tools.innerHTML = '<small id="autosave">Auto-save on</small>';
  view.append(tools);
  if (q.fallback)
    action(
      'Use written backup',
      () => {
        if (confirm('Switch permanently to the approved written alternative?')) {
          sessionStorage.removeItem(draftKey);
          advance(data, true);
        }
      },
      tools,
    );
  if (advanced(q.mode) || ['sql', 'code', 'debug', 'hybrid'].includes(q.mode)) {
    const tip = document.createElement('p');
    view.append(tip);
    const help = action(
      'Approach hint',
      async () => {
        help.disabled = true;
        try {
          const r = await fetch('/api/workspaces/hint', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mode: q.mode, text: q.text, step: work.hints || 0 }),
          });
          if (!r.ok) throw Error();
          tip.textContent = (await r.json()).tip;
          work.hints = (work.hints || 0) + 1;
          keep();
        } catch {
          tip.textContent = 'Hints unavailable. Retry when online.';
        }
        help.disabled = work.hints >= 2;
      },
      tools,
    );
    help.disabled = work.hints >= 2;
  }
  if ($('#answer') && work.answer !== undefined) $('#answer').value = work.answer;
  for (const el of view.querySelectorAll('[name=selection]'))
    el.checked = work.selected?.includes(Number(el.value)) || false;
  try {
    mountLab(q, work, keep);
  } catch {
    warn.textContent = 'Workspace unavailable. Retry or use an approved backup.';
  }
  view.oninput = keep;
  if ($('#runTask')) mountEditor(q);
  if (voice) releaseVoice = mountSpeech(q, !work.answer && !work.incomplete);
  const coaching = conversationControls(q, tools, voice, () => submit(true));
  startClock(data);
  if (local) dirtyAnswer();
  function submit(skip) {
    const { answer, selected } = readAnswer(q, skip);
    if (!skip && coaching?.(answer)) return;
    if (!skip && !answer && !selected.length) {
      warn.textContent = 'Answer the question or select Skip.';
      return;
    }
    if (recording && !skip) {
      warn.textContent = 'Stop recording and check the transcript first.';
      return;
    }
    busy(async () => {
      const c = timerState;
      c.submitting = true;
      $('#timerNotice').textContent = 'Reviewing your answer…';
      let result;
      try {
        result = await call('answer', {
          session,
          turn,
          answer,
          selected,
          incomplete: Boolean($('#incomplete')?.checked),
          eventId: 'answer-' + turn,
        });
      } catch (e) {
        c.submitting = false;
        await pollClock(c);
        if (c === timerState) throw e;
        return;
      }
      sessionStorage.removeItem(draftKey);
      draftKey = '';
      await advance(result);
    });
  }
  $('#sendAnswer').onclick = () => submit(false);
  $('#skip').onclick = () => submit(true);
}
openRoom().catch((e) => {
  view.textContent = 'Interview unavailable';
  warn.textContent = e.message;
});

function readAnswer(q, skip) {
  const selected = skip
    ? []
    : [...view.querySelectorAll('[name=selection]:checked')].map((el) => Number(el.value));
  let answer = skip ? '' : $('#answer')?.value.trim() || '';
  if (!skip && advanced(q.mode)) {
    const payload = {
      notes: answer,
      ...(q.mode === 'repo'
        ? { files: work.files }
        : q.mode === 'notebook'
          ? {
              cells: work.cells,
              csv: work.csv,
              results: [...view.querySelectorAll('.output')].map((x) => x.innerText.slice(0, 1500)),
            }
          : { nodes: work.nodes, edges: work.edges }),
    };
    if (q.mode === 'whiteboard' && !work.nodes?.length) {
      return { answer: '', selected };
    }
    answer = JSON.stringify(payload, null, 2);
  }
  return { answer, selected, incomplete: Boolean($('#incomplete')?.checked) };
}

function conversationControls(q, tools, voice, skip) {
  if (!voice && q.mode !== 'written') return;
  const message = document.createElement('p');
  message.setAttribute('role', 'status');
  tools.after(message);
  const field = $('#answer');
  const respond = (type) => {
    if (type === 'skip') {
      if (confirm('Skip this question and continue?')) skip();
      return;
    }
    let line;
    if (type === 'repeat') line = q.text;
    if (type === 'clarify')
      line =
        'Please focus on ' +
        (q.skill || q.outputHint || q.expectedOutput) +
        '. Describe your approach with an example. You can state any assumptions.';
    if (type === 'hint') {
      const hints = [
        'Start with what you are trying to achieve. Which constraint matters most?',
        'Think about one failure case and how you would check your result.',
      ];
      line =
        hints[work.coaching || 0] ||
        'You have used both hints. Take a moment to explain your reasoning.';
      work.coaching = Math.min(2, (work.coaching || 0) + 1);
    }
    if (recording) recording.stop();
    message.textContent = line;
    if (voice && type === 'repeat' && !recording) {
      if (view.classList.contains('reading')) $('#listen').click();
      $('#listen').click();
    }
  };
  action('Repeat', () => respond('repeat'), tools);
  action('Clarify', () => respond('clarify'), tools);
  action('Small hint', () => respond('hint'), tools);
  const silence = setTimeout(() => {
    if (
      field.isConnected &&
      !field.value.trim() &&
      !recording &&
      !view.inert &&
      !timerState?.submitting &&
      !message.textContent
    )
      message.textContent =
        'Take your time. I can repeat the question or explain the expected format.';
  }, 18000);
  field.addEventListener('input', () => clearTimeout(silence), { once: true });
  return (text) => {
    const t = text
      .toLowerCase()
      .trim()
      .replace(/[.?!]+$/, '')
      .replace(/^(please |can you |could you |kya aap )/, '');
    let type;
    if (
      /^(repeat( (the )?question| that| karo)?|say that again|dobara (bolo|poocho)|phir se bolo)$/.test(
        t,
      )
    )
      type = 'repeat';
    if (/^(clarify( the question)?|what do you mean|question samjhao|samajh nahi aaya)$/.test(t))
      type = 'clarify';
    if (/^(give me (a )?hint|hint( do)?|small hint)$/.test(t)) type = 'hint';
    if (/^(skip( this question| karo)?|next question|agla sawal)$/.test(t)) type = 'skip';
    if (!type) return false;
    field.value = '';
    respond(type);
    if (field.isConnected) keep();
    return true;
  };
}
