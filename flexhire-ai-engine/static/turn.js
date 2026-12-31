let redo = [];
try {
  const stored = JSON.parse(localStorage.getItem(aKey + '.versions'));
  if (stored && stored.version === state.version) {
    undo = stored.undo;
    redo = stored.redo;
  }
} catch {}

async function planTurn(raw, record = true) {
  const revision = localStorage.getItem(aKey);
  const result = await api('turn', {
    message: raw,
    role: state.role,
    count: state.count,
    budget: state.budget,
    items: state.items,
    preferences: (state.preferences || '').slice(0, 600),
    jobDescription: state.jd
      ? state.jd.skills
          .map((s) => s.name)
          .join(', ')
          .slice(0, 2400)
      : (state.hiring?.jd_text || '').slice(0, 2400),
    last: state.last || '',
    interviewLanguage: state.interviewLanguage || 'English',
    summary: state.summary || '',
    pending: state.pending || '',
    memories: await recallMemory(raw),
    recent: state.history.slice(-12).map(([who, text]) => who + ' ' + text.slice(0, 120)),
  });
  if (result.fallback) return false;
  if (localStorage.getItem(aKey) !== revision) {
    state = JSON.parse(localStorage.getItem(aKey)) || blank();
    undo.length = redo.length = 0;
    throw Error('Another tab changed this draft. Check the latest version and retry.');
  }
  if (result.confirm && !window.confirm(result.confirm)) return true;
  let reply = result.reply;
  switch (result.action) {
    case 'reset':
    case 'coding':
    case 'repository':
      if (result.action === 'reset')
        modal(
          'Start a new interview?',
          '<p>Clear the current draft?</p>',
          btn('close', 'Cancel') + btn('clear', 'Start over', 'RotateCcw', 'primary'),
        );
      else if (stage() !== 'build') throw Error('Set the position and question count first.');
      else if (result.action === 'coding') chooseCoding();
      else openEditor('repo', -1, '', raw.match(/https:\/\/github\.com\/[^\s,]+/)?.[0]);
      input.value = '';
      return true;
    case 'review':
      if (!readyToFinish()) throw Error('Finish the questions and check the time before review.');
      input.value = '';
      review();
      return true;
    case 'undo':
    case 'redo': {
      const back = result.action === 'undo';
      const from = back ? undo : redo;
      if (!from.length) throw Error('Nothing to ' + result.action + '.');
      (back ? redo : undo).push(state);
      state = from.pop();
      reply = back ? 'Previous draft restored.' : 'Change reapplied.';
      break;
    }
  }
  if (result.draft) {
    if (state.jd && result.draft.role !== state.role)
      throw Error('Attach the new job description first.');
    await mapJD(result.draft.items);
    for (const q of result.draft.items) {
      const old = state.items.find((x) => x.id === q.id);
      prepareFormat(q);
      q.confirmed =
        !!old?.confirmed &&
        q.minutes === old.minutes &&
        q.difficulty === old.difficulty &&
        q.text === old.text;
      if (old && q.text !== old.text) {
        delete q.expectedAnswer;
        if (isChoice(q.mode)) q.correct = [];
        if (q.expectedPoints?.join() === old.expectedPoints?.join()) delete q.expectedPoints;
      }
    }
    const duplicate = duplicates(result.draft.items);
    if (duplicate) throw Error(duplicate);
    snapshot();
    state = {
      ...(result.draft.role === state.role ? state : blank()),
      ...result.draft,
      history: state.history,
    };
  }
  if (result.draft && state.items.some(needsReview)) reviewTimes();
  state.pending = result.pending || '';
  if (result.changes && !state.memoryOff)
    state.summary = [state.summary, ...result.changes].filter(Boolean).join(' · ').slice(-1000);
  if (result.last) state.last = result.last;
  input.value = '';
  if (record && result.changes) await rememberTurn(raw, result.changes);
  if (record) message(raw, 'user');
  message(reply);
  conversation = { planned: true, raw, text: reply };
  activePrompt = '';
  return true;
}
