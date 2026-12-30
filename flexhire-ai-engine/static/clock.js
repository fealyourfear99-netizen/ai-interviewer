let timerState = null;
const clockBox = document.querySelector('#interviewClock');
function mmss(s) {
  s = Math.ceil(Math.max(0, s));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
function stopClock() {
  const c = timerState;
  timerState = null;
  if (c) {
    clearInterval(c.interval);
    clearTimeout(c.pending);
  }
  clockBox.hidden = true;
}
function applyClock(c, clock) {
  c.last = performance.now();
  c.clock = clock;
  c.revision = clock.revision;
  c.offline = false;
  tick(c);
}
function tick(c) {
  if (c !== timerState || c.submitting) return;
  const elapsed = (performance.now() - c.last) / 1000;
  const left = Math.max(0, c.clock.remaining - elapsed);
  $('#slotLeft').textContent = mmss(left);
  $('#allLeft').textContent = mmss(c.clock.totalRemaining - elapsed);
  clockBox.classList.toggle('urgent', left <= 10);
  const whole = c.clock.totalRemaining - elapsed;
  const wholeLimit = [10, 60, 300].find((s) => whole <= s && c.previousTotal > s);
  if (wholeLimit)
    $('#timerNotice').textContent =
      mmss(wholeLimit) + ' left in this interview, including the closing reserve.';
  c.previousTotal = whole;
  const limit = [10, 60, 300].find((s) => left <= s && c.previous > s);
  if (limit) {
    if (limit === 10 && recording && window.speechSynthesis) {
      recording.stop();
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(
        new SpeechSynthesisUtterance(
          'Please wrap up. Ten seconds remain. You can still edit your transcript.',
        ),
      );
    }
    $('#timerNotice').textContent =
      limit === 10
        ? 'Please wrap up. Your last synced answer will be submitted automatically.'
        : mmss(limit) + ' remaining. Please focus on the key points.';
  }
  c.previous = left;
  if (left <= 0) {
    if (!c.frozen) {
      c.frozen = true;
      view.inert = true;
      recording?.stop();
      window.speechSynthesis?.cancel();
      $('#timerNotice').textContent = 'Time reached. Checking the last saved answer…';
    }
  }
  if (!c.polling && performance.now() - c.pollAt > (c.frozen ? 900 : 3000)) pollClock(c);
}
async function pollClock(c) {
  if (c !== timerState || c.polling || c.submitting) return;
  c.polling = true;
  c.pollAt = performance.now();
  try {
    const data = await call('clock', { session, turn: c.turn });
    if (c !== timerState || c.submitting || data.processing) return;
    if (!data.clock) {
      stopClock();
      sessionStorage.removeItem(draftKey);
      draftKey = '';
      await advance(data);
      return;
    }
    if (c.saving) return;
    if (data.clock.revision > c.revision) {
      c.dirty = false;
      $('#timerNotice').textContent =
        'A newer draft is on the server. Check the answer before submitting.';
    }
    if (data.clock.revision < c.revision) return;
    if (c.frozen && data.clock.remaining > 0) {
      view.inert = false;
      c.frozen = false;
      $('#timerNotice').textContent = 'Server time synchronized.';
    }
    applyClock(c, data.clock);
    if (c.dirty) syncAnswer(c);
  } catch {
    if (timerState === c)
      $('#timerNotice').textContent =
        'Connection interrupted. Only server-saved work counts at the deadline.';
  } finally {
    c.polling = false;
  }
}
function dirtyAnswer() {
  const c = timerState;
  if (!c || c.submitting || c.frozen) return;
  c.dirty = true;
  if (!c.pending)
    c.pending = setTimeout(
      () => {
        c.pending = null;
        syncAnswer(c);
      },
      Math.min(500, Math.max(0, c.previous * 100)),
    );
}
async function syncAnswer(c) {
  if (c !== timerState || c.saving || !c.dirty || c.submitting || c.frozen) return;
  c.saving = true;
  c.dirty = false;
  try {
    const data = await call('checkpoint', {
      session,
      turn: c.turn,
      revision: c.revision + 1,
      ...readAnswer(c.question, false),
    });
    if (timerState !== c || c.submitting) return;
    applyClock(c, data);
    if (!c.dirty && $('#autosave')) $('#autosave').textContent = 'Saved on server';
  } catch (error) {
    if (c !== timerState) return;
    c.dirty = true;
    if ($('#autosave')) $('#autosave').textContent = 'Unsynced · saved in tab';
    if (error.message.includes('Draft changed')) {
      const response = await call('clock', { session, turn: c.turn }).catch(() => null);
      if (response?.clock && timerState === c) c.revision = response.clock.revision;
    }
  } finally {
    c.saving = false;
  }
}
function startClock(data) {
  stopClock();
  view.inert = false;
  const c = (timerState = {
    turn: data.turn,
    question: data.question,
    pollAt: performance.now(),
    previousTotal: Math.ceil(data.clock.totalRemaining) + 1,
    previous: Math.ceil(data.clock.remaining) + 1,
  });
  clockBox.hidden = false;
  clockBox.innerHTML =
    '<div><span>' +
    (data.clock.mode === 'section'
      ? 'Section'
      : data.clock.mode === 'flexible'
        ? 'With rollover'
        : 'Question') +
    '</span><b id="slotLeft"></b></div><div><span>Interview</span><b id="allLeft"></b></div><small role="status" id="timerNotice"></small>';
  applyClock(c, data.clock);
  c.interval = setInterval(() => tick(c), 250);
}
window.addEventListener('online', () => {
  if (timerState) pollClock(timerState);
});
document.addEventListener('visibilitychange', () => {
  if (timerState) {
    if (document.hidden) syncAnswer(timerState);
    else pollClock(timerState);
  }
});
