const sounds = [];
window.pausePractice = () => sounds.forEach((s) => s());
window.addEventListener('pagehide', pausePractice);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pausePractice();
});
function voiceControls(field, prompt) {
  const group = document.createElement('div');
  group.className = 'soundTools';
  field.before(group);
  group.innerHTML = `<button type="button" class="outline listen">${icons.Volume2} Listen</button><button type="button" class="outline record">${icons.Mic} Record</button>
 <audio hidden controls></audio><button hidden class="outline discard" type="button">${icons.Trash2} Delete recording</button><small role="status">Record locally or type an answer. No audio is uploaded.</small>`;
  const get = (s) => group.querySelector(s),
    audio = get('audio'),
    record = get('.record'),
    listen = get('.listen'),
    discard = get('.discard'),
    status = get('small');
  let recorder,
    clip,
    reading,
    request = 0;
  const speech = window.speechSynthesis;
  function stopReading() {
    if (reading) speech.cancel();
    reading = null;
    listen.innerHTML = icons.Volume2 + ' Listen';
  }
  function pause() {
    request++;
    if (recorder?.state === 'recording') recorder.stop();
    stopReading();
    audio.pause();
  }
  sounds.push(pause);
  listen.onclick = () => {
    if (reading) return stopReading();
    if (!speech) {
      status.textContent = 'Speech playback is unavailable. Read the question above.';
      return;
    }
    pausePractice();
    const u = new SpeechSynthesisUtterance(prompt);
    reading = u;
    u.onend = () => {
      if (reading === u) stopReading();
    };
    u.onerror = () => {
      if (reading === u) {
        stopReading();
        status.textContent = 'Speech unavailable. Use the written prompt.';
      }
    };
    listen.innerHTML = icons.Square + ' Stop reading';
    speech.speak(u);
  };
  discard.onclick = () => {
    URL.revokeObjectURL(clip);
    clip = null;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    audio.hidden = discard.hidden = true;
    status.textContent = 'Recording deleted.';
    group.dispatchEvent(new Event('input', { bubbles: true }));
  };
  record.onclick = async () => {
    if (recorder?.state === 'recording') {
      recorder.stop();
      return;
    }
    pausePractice();
    const attempt = ++request;
    record.disabled = true;
    status.textContent = 'Waiting for microphone…';
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (attempt !== request || window.frameElement.hidden) {
        stream.getTracks().forEach((t) => t.stop());
        status.textContent = 'Recording cancelled.';
        return;
      }
      const chunks = [],
        r = new MediaRecorder(stream);
      recorder = r;
      let failed = false;
      const timer = setTimeout(() => {
        if (r.state === 'recording') r.stop();
      }, 120000);
      r.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      r.onerror = () => {
        failed = true;
      };
      r.onstop = () => {
        clearTimeout(timer);
        stream.getTracks().forEach((t) => t.stop());
        record.innerHTML = icons.Mic + ' Record';
        record.setAttribute('aria-pressed', 'false');
        discard.disabled = false;
        if (failed || !chunks.length) {
          status.textContent = 'No audio captured. Retry or type below.';
          return;
        }
        if (clip) URL.revokeObjectURL(clip);
        clip = URL.createObjectURL(new Blob(chunks, { type: r.mimeType }));
        audio.src = clip;
        audio.hidden = discard.hidden = false;
        status.textContent = 'Play back your answer. Recording again replaces this clip.';
        group.dispatchEvent(new Event('input', { bubbles: true }));
      };
      r.start();
      discard.disabled = true;
      audio.pause();
      record.innerHTML = icons.Square + ' Stop recording';
      record.setAttribute('aria-pressed', 'true');
      status.textContent = 'Recording · stops after two minutes';
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      status.textContent = 'Microphone unavailable. Allow access and retry, or type below.';
    } finally {
      record.disabled = false;
    }
  };
  return () => !!(field.value.trim() || clip) && recorder?.state !== 'recording';
}
