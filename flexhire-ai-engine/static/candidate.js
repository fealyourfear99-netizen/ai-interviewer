const $ = (s) => document.querySelector(s),
  view = $('#content'),
  warn = $('#warning');
const room = location.hash.slice(1);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
let info, session, turn, recording, releaseVoice, bench;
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
function countWords() {
  if ($('#wordCount')) {
    const n = $('#answer').value.trim().split(/\s+/).filter(Boolean).length;
    $('#wordCount').textContent = n + (n === 1 ? ' word' : ' words');
  }
}
function keep() {
  if (!draftKey) return;
  countWords();
  dirtyAnswer();
  work.incomplete = Boolean($('#incomplete')?.checked);
  work.answer = bench?.read() ?? $('#answer')?.value ?? '';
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
    (info.rehearsal
      ? '<p>Practice only. This temporary session ends when you close the preview. '
      : window.websiteCall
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
  const controls = [...view.querySelectorAll('button,input,textarea,select')];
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
  bench = null;
  stopClock();
  view.inert = false;
  view.oninput = null;
  if (state.done || (state.question && state.clock)) return show(state);
  view.innerHTML = '<p role="status">Preparing the next workspace…</p>';
  try {
    await new Promise((resolve) => requestAnimationFrame(() => resolve()));
    const data = await call('ready', { session, turn: state.turn, backup });
    if (data.awaitingReady) return advance(data);
    show(data);
  } catch (error) {
    warn.textContent = error.message;
    if (info?.rehearsal && error.message === 'Restart this preview.') {
      view.innerHTML = '<button id="retry">Restart preview</button>';
      $('#retry').onclick = () => {
        sessionStorage.removeItem(resumeKey);
        busy(openRoom);
      };
      return;
    }
    view.innerHTML = '<button id="retry">Retry opening question</button>';
    $('#retry').onclick = () => busy(() => advance(state));
  }
}
const roomIcons = {
  repo: 'GitFork',
  code: 'Code2',
  debug: 'SquareTerminal',
  hybrid: 'Braces',
  custom: 'LayoutList',
  email: 'Send',
  mcq: 'CircleCheck',
  multi: 'CheckCheck',
  voice: 'AudioLines',
  roleplay: 'MessagesSquare',
  written: 'PenLine',
  workspace: 'PanelsTopLeft',
  sql: 'Database',
  whiteboard: 'GitBranch',
  notebook: 'ChartNoAxesColumn',
};
function taskEmblem(mode) {
  return `<div class="emblem" aria-hidden="true">
  <svg viewBox="0 0 240 100" fill="none" stroke="currentColor">
  <path d="M0 50h51l30-17h80l30 17h49M20 78h37l32-17h62l32 17h37" stroke-dasharray="3 4"/>
  <path d="M73 64l47 25 47-25-47-25z" fill="#125346"/>
  <path d="M73 51l47 25 47-25-47-25z" fill="#177360"/>
  <path d="M73 38l47 25 47-25-47-25z" fill="#b8f4cb"/>
  <circle cx="51" cy="50" r="3" fill="#b8f4cb"/><circle cx="189" cy="50" r="3" fill="#b8f4cb"/></svg>${icons[roomIcons[mode]]}</div>`;
}
function show(data) {
  window.scrollTo(0, 0);
  if (data.done) {
    delete view.dataset.mode;
    stopClock();
    sessionStorage.removeItem(resumeKey);
    document.body.classList.remove('wideLab');
    $('#step').textContent = 'Complete';
    $('#track').replaceChildren();
    if (data.rehearsalReport) {
      const { responses, criteria, turns } = data.rehearsalReport;
      view.innerHTML =
        '<h1>Preview results</h1><p>No candidate record was created. AI findings are provisional.</p>' +
        responses
          .map(
            (r, i) =>
              '<section><h2>' +
              (i + 1) +
              '. ' +
              esc(r.question) +
              '</h2><p>' +
              esc(r.answer || 'Skipped') +
              '</p><strong>' +
              esc(
                r.auto ||
                  (r.insufficient ? 'Insufficient evidence' : 'Reviewer assessment required'),
              ) +
              '</strong>' +
              turns
                .filter((t) => t.questionId === r.questionId && t.probe)
                .map((t) => '<p>Follow-up: ' + esc(t.probe) + '</p>')
                .join('') +
              '<p>' +
              esc(r.route) +
              '</p>' +
              criteria
                .filter((c) => c.questionId === r.questionId)
                .map(
                  (c) =>
                    '<p>' + esc(c.axis) + ' · ' + esc(c.rating) + ' · ' + esc(c.reason) + '</p>',
                )
                .join('') +
              '</section>',
          )
          .join('');
      return;
    }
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
  if (data.hintsUsed !== undefined) work.hints = data.hintsUsed;
  view.oninput = null;
  document.body.classList.toggle('wideLab', !!mode.wide);
  $('#role').textContent = info.role;
  $('#step').textContent =
    (data.resume ? 'Resume' : 'Question') +
    ' ' +
    data.number +
    ' of ' +
    data.total +
    (q.depth ? ' · Follow-up ' + q.depth : '');
  $('#track').innerHTML = Array.from(
    { length: data.total },
    (_, i) =>
      '<i class="' + (i < data.number - 1 ? 'past' : i === data.number - 1 ? 'now' : '') + '"></i>',
  ).join('');
  const voice = ['voice', 'roleplay'].includes(q.mode);
  const defaultOutputs = new Set([
    'Spoken explanation',
    'Repository analysis',
    'JavaScript solve(input)',
    'SQLite · SELECT query',
    'One choice',
    'All matching choices',
    'Written response',
    'Read-only SQLite query',
    'Corrected JavaScript solve(input)',
    'Architecture diagram',
    'Python analysis notebook',
    'Complete the requested fields',
    'Draft an email',
  ]);
  const dialogue =
    q.dialogue
      ?.map(
        (v, i) => '<div class="reply"><b>' + (i ? 'You' : 'Customer') + '</b>' + esc(v) + '</div>',
      )
      .join('') || '';
  view.innerHTML = `<div class="turnBody ${mode.wide ? 'split' : voice ? 'spoken' : ''}">
      <section class="brief" aria-labelledby="prompt">
        <div class="meta"><div class="roomType">${icons[roomIcons[q.mode]]}${mode.label}</div>${q.marks ? '<span>' + esc(q.marks) + ' pts' + (q.penalty ? ' · −' + esc(q.penalty) + ' incorrect' : '') + '</span>' : ''}</div>${voice ? voiceRibbon() : taskEmblem(q.mode)}${dialogue}
        ${voice && data.transition ? '<p class="bridge">' + esc(data.transition) + '</p>' : ''}
        <h1 id="prompt" tabindex="-1">${esc(q.text)}</h1>
        <button type="button" id="jumpResponse">Go to answer</button>
        ${q.minutes ? '<div class="taskInfo"><span>' + icons.ChartNoAxesColumn + esc(q.difficulty) + '</span><span>' + icons.Clock3 + esc(q.minutes) + ' min target</span>' + (data.clock?.mode === 'flexible' ? '<span>Unused time carries forward</span>' : '') + '</div>' : ''}
        ${q.mode === 'workspace' ? benchNavigation(q) : roomGuide(q.mode)}
        ${q.evidence ? '<blockquote>Resume · Page ' + esc(q.page) + (q.text.includes(q.evidence) ? '' : '<br>' + esc(q.evidence)) + '</blockquote>' : ''}
        ${q.expectedOutput && q.expectedOutput !== mode.label && !defaultOutputs.has(q.expectedOutput) ? '<p>' + esc(q.expectedOutput) + '</p>' : ''}
        ${q.mode === 'sql' ? sampleTables(q) : ''}
        ${q.phase === 'explain' ? '<details><summary>Your submitted code</summary><pre>' + esc(q.starter) + '</pre></details>' : ''}
      </section>
      <section class="response" aria-label="Answer workspace" tabindex="-1">${voice ? '<div class="transcriptHead"><strong>' + icons.Mic + ' Transcript</strong><small id="wordCount">0 words</small></div>' : q.mode === 'written' ? '<div class="transcriptHead"><strong>' + icons.PenLine + ' Response</strong><small id="wordCount">0 words</small></div>' : ''}${mode.render(q)}</section>
    </div>
    <div class="submitRow" role="group" aria-label="Answer actions"><small id="autosave" role="status">Auto-save on</small><button id="endEarly" type="button" style="background:#dc2626;color:#fff;border-color:#dc2626">End interview</button><button id="skip">Skip / Next question</button><button id="sendAnswer" class="primary">Submit answer</button></div>`;
  if (q.mode === 'repo') {
    const notes = $('.response > label');
    notes.className = 'reviewNotes';
    notes.insertAdjacentHTML('afterbegin', icons.MessageSquare);
    $('#answer').placeholder = 'Explain what you changed and how you would test it…';
    $('.turnBody').append(notes);
  }
  $('#prompt').focus({ preventScroll: true });
  $('#jumpResponse').onclick = () => {
    const response = $('.turnBody > .response');
    response.focus({ preventScroll: true });
    response.scrollIntoView({ block: 'start' });
  };
  const tools = document.createElement('div');
  tools.className = 'boardTools';
  $('.brief').append(tools);
  if (mode.wide) {
    const focus = action(
      'Expand workspace',
      () => {
        const active = $('.turnBody').classList.toggle('expanded');
        $('.response').scrollIntoView({ block: 'nearest' });
        focus.textContent = active ? 'Show question' : 'Expand workspace';
        focus.setAttribute('aria-pressed', String(active));
      },
      $('.submitRow'),
    );
    $('#skip').before(focus);
  }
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
    tools.after(tip);
    const help = action(
      'Approach hint',
      async () => {
        help.disabled = true;
        try {
          const r = await fetch('/api/workspaces/hint', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ turn, mode: q.mode, text: q.text, step: work.hints || 0 }),
          });
          if (!r.ok) throw Error();
          const hint = await r.json();
          if (!tip.isConnected) return;
          tip.textContent = hint.tip;
          work.hints = hint.count ?? (work.hints || 0) + 1;
          keep();
        } catch {
          tip.textContent = 'Hints unavailable. Retry when online.';
        }
        help.disabled = work.hints >= 2;
      },
      tools,
    );
    help.disabled = work.hints >= 2;
    help.insertAdjacentHTML('afterbegin', icons.Lightbulb);
  }
  if (q.mode === 'workspace') bench = mountBench(view, q, work.answer, keep);
  else if ($('#answer') && work.answer !== undefined) $('#answer').value = work.answer;
  mountParts();
  countWords();
  for (const el of view.querySelectorAll('[name=selection]'))
    el.checked = work.selected?.includes(Number(el.value)) || false;
  try {
    mountLab(q, work, keep);
  } catch {
    warn.textContent = 'Workspace unavailable. Retry or use an approved backup.';
  }
  view.oninput = keep;
  if ($('#runTask')) mountEditor(q);
  if (voice || (bench && q.tools.includes('voice')))
    releaseVoice = mountSpeech(q, !info.rehearsal && !work.answer && !work.incomplete);
  const coaching = conversationControls(q, tools, voice, () => submit(true));
  startClock(data);
  if (local) dirtyAnswer();
  function submit(skip) {
    if (bench && !skip) {
      const issue = bench.issue();
      if (issue) {
        warn.textContent = issue;
        warn.scrollIntoView({ block: 'nearest' });
        return;
      }
    }
    if (!skip)
      for (const field of view.querySelectorAll('[data-part]')) {
        field.setCustomValidity(field.value && !field.value.trim() ? 'Enter an answer.' : '');
        if (!field.reportValidity()) return;
      }
    if (
      !skip &&
      q.mode === 'notebook' &&
      $('.kernelStatus')?.textContent.match(/^(Loading local Python|Running)/)
    ) {
      warn.textContent = 'Wait for the notebook to finish running before submitting.';
      return;
    }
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
      const submittedAt = performance.now();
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
      if (info.rehearsal && timerState && timerState !== c) {
        const elapsed = Math.round(performance.now() - submittedAt);
        const timing = document.createElement('small');
        timing.textContent = 'Preview · Next question ready in ' + elapsed + ' ms';
        if (result.previewTiming) {
          const { setup, runtime } = result.previewTiming;
          timing.title = `Plan and ticket ${setup} ms · Engine round trip ${runtime} ms`;
        }
        $('#step').append(document.createElement('br'), timing);
      }
    });
  }
  $('#sendAnswer').onclick = () => submit(false);
  $('#skip').onclick = () => submit(true);
  $('#endEarly').onclick = () => {
    if (confirm('End this interview now?')) {
      busy(async () => {
        const result = await call('answer', {
          session,
          turn,
          answer: '',
          selected: [],
          endEarly: true,
          eventId: 'end-' + turn,
        });
        await advance(result);
      });
    }
  };
}
openRoom().catch((e) => {
  view.textContent = 'Interview unavailable';
  warn.textContent = e.message;
});

function readAnswer(q, skip) {
  const selected = skip
    ? []
    : [...view.querySelectorAll('[name=selection]:checked')].map((el) => Number(el.value));
  let answer = skip ? '' : (bench?.read() ?? $('#answer')?.value.trim() ?? '');
  if (!skip && advanced(q.mode)) {
    const payload = {
      notes: answer,
      ...(q.mode === 'repo'
        ? { files: work.files }
        : q.mode === 'notebook'
          ? {
              cells: work.cells,
              csv: work.csv,
              results: work.results || [],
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
  if (!voice) action('Repeat', () => respond('repeat'), tools);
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
