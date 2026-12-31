// One controller per spoken turn. No microphone access until the candidate asks.
function spokenFields() {
  const dictation = window.SpeechRecognition || window.webkitSpeechRecognition;
  return `<div class="voiceTools">
    <button id="listen" type="button">Replay question</button>
    ${dictation ? '<button type="button" id="mic" class="primary">Speak</button>' : ''}
    <span id="voiceStatus" role="status"></span>
    </div>
    <p class="speechNote">${dictation ? 'Your browser may send audio to a dictation service. Check the text before submitting.' : 'Dictation is unavailable in this browser. Type your answer below.'}</p>
    <label>Your answer<textarea id="answer" rows="4" maxlength="20000" placeholder="${dictation ? 'Tap Speak or type your answer' : 'Type your answer here'}"></textarea></label>
    <p id="interim"></p>
    <label class="shuffleLabel"><input id="incomplete" type="checkbox" ${work.incomplete ? 'checked' : ''}> Transcript incomplete? Leave this answer ungraded.</label>`;
}
let roomPaused = false;
let pauseVoice;
window.addEventListener('message', (event) => {
  if (
    event.source !== window.parent ||
    event.origin !== location.origin ||
    event.data?.type !== 'flexhire-room-gate' ||
    typeof event.data.paused !== 'boolean'
  )
    return;
  roomPaused = event.data.paused;
  if (roomPaused) pauseVoice?.();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseVoice?.();
});
window.addEventListener('pagehide', () => pauseVoice?.());

function mountSpeech(q, autoplay) {
  const field = $('#answer'),
    button = $('#mic'),
    replay = $('#listen'),
    status = $('#voiceStatus');
  const synth = window.speechSynthesis;
  const heading = $('#prompt');
  let cursor = 0,
    current,
    utterance,
    estimate,
    startDeadline;
  const words = q.text.split(/(\s+)/).map((text) => {
    const span = document.createElement('span');
    span.textContent = text;
    const start = cursor;
    cursor += text.length;
    return { span, start, end: cursor };
  });
  heading.replaceChildren(...words.map((w) => w.span));
  const highlight = (word) => {
    current?.span.classList.remove('speaking');
    current = word;
    current?.span.classList.add('speaking');
  };
  function resetSpeech() {
    clearInterval(estimate);
    clearTimeout(startDeadline);
    utterance = null;
    highlight(null);
    view.classList.remove('reading');
    replay.textContent = 'Replay question';
    status.textContent = '';
  }
  function stop() {
    if (!utterance) return;
    resetSpeech();
    synth.cancel();
  }
  function read() {
    if (utterance) return stop();
    if (roomPaused || document.hidden || recording || !synth || !window.SpeechSynthesisUtterance)
      return;
    const u = (utterance = new SpeechSynthesisUtterance(q.text));
    u.lang = /[\u0900-\u097f]/.test(q.text) ? 'hi-IN' : 'en-IN';
    const spoken = words.filter((w) => w.span.textContent.trim());
    u.onstart = () => {
      if (u !== utterance) return;
      clearTimeout(startDeadline);
      status.textContent = 'Interviewer speaking';
      view.classList.add('reading');
      highlight(spoken[0]);
      // Some browser voices do not emit word boundaries.
      let i = 1;
      estimate = setInterval(() => {
        if (i >= spoken.length) return clearInterval(estimate);
        highlight(spoken[i++]);
      }, 385);
    };
    u.onboundary = (e) => {
      if (u !== utterance || e.name === 'sentence') return;
      const word = words.find((w) => w.start <= e.charIndex && e.charIndex < w.end);
      if (word) {
        clearInterval(estimate);
        highlight(word);
      }
    };
    u.onend = () => {
      if (u === utterance) resetSpeech();
    };
    u.onerror = () => {
      if (u !== utterance) return;
      resetSpeech();
      status.textContent = 'Audio unavailable. Read the question or try replay.';
    };
    replay.textContent = 'Stop playback';
    startDeadline = setTimeout(() => {
      if (utterance === u) {
        stop();
        status.textContent = 'Playback did not start. Tap Replay question or read above.';
      }
    }, 4500);
    try {
      synth.speak(u);
    } catch {
      u.onerror();
    }
  }
  replay.onclick = read;
  if (!synth || !window.SpeechSynthesisUtterance) replay.disabled = true;
  else if (autoplay) read();
  if (button)
    button.onclick = () => {
      if (roomPaused || document.hidden) return;
      if (recording) {
        recording.stop();
        return;
      }
      stop();
      const retry = () => {
        if (!field.isConnected) return;
        $('#incomplete').checked = true;
        warn.textContent =
          'Dictation interrupted. Retry or type your answer. Clear the incomplete flag after checking it.';
        keep();
      };
      try {
        const r = new (window.SpeechRecognition || window.webkitSpeechRecognition)();
        r.lang = /[\u0900-\u097f]/.test(q.text) ? 'hi-IN' : 'en-IN';
        r.continuous = true;
        r.interimResults = true;
        let heard = false;
        const active = () => recording === r && field.isConnected;
        r.onresult = (e) => {
          if (!active()) return;
          let interim = '';
          for (let i = e.resultIndex; i < e.results.length; i++) {
            const text = e.results[i][0].transcript;
            if (!e.results[i].isFinal) {
              interim += text;
              continue;
            }
            if (text.trim()) {
              heard = true;
              const transcript = (field.value + ' ' + text).trim();
              if (transcript.length > field.maxLength) {
                retry();
                warn.textContent = 'Transcript limit reached. Shorten your answer before retrying.';
                r.stop();
                return;
              }
              field.value = transcript;
              field.dispatchEvent(new Event('input', { bubbles: true }));
            }
          }
          $('#interim').textContent = interim;
        };
        r.onerror = () => {
          if (active()) retry();
        };
        r.onend = () => {
          if (!active()) return;
          recording = null;
          view.classList.remove('listening');
          status.textContent = 'Review your answer';
          $('#interim').textContent = '';
          button.textContent = 'Speak';
          replay.disabled = !synth || !window.SpeechSynthesisUtterance;
          $('#sendAnswer').disabled = false;
          if (!heard) retry();
        };
        r.start();
        recording = r;
        replay.disabled = true;
        $('#sendAnswer').disabled = true;
        button.textContent = 'Stop recording';
        view.classList.add('listening');
        status.textContent = 'Listening…';
        warn.textContent = '';
      } catch {
        retry();
      }
    };
  pauseVoice = () => {
    stop();
    if (!recording) return;
    const interrupted = recording;
    recording = null;
    interrupted.abort();
    view.classList.remove('listening');
    button.textContent = 'Speak';
    replay.disabled = !synth || !window.SpeechSynthesisUtterance;
    $('#interim').textContent = '';
    $('#sendAnswer').disabled = false;
    $('#incomplete').checked = true;
    status.textContent = 'Recording paused. Retry or type your answer, then check the transcript.';
    keep();
  };
  return () => {
    pauseVoice = null;
    stop();
    const r = recording;
    recording = null;
    r?.abort();
    view.classList.remove('listening');
  };
}
