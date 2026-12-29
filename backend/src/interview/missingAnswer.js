// Match only whole markers. Preserve answers that discuss silence or include usable speech.
const noSpeech =
  /^(?:inaudible|unintelligible|silence|no (?:speech|audio)(?: detected| captured| recogni[sz]ed)?|(?:recording|audio) (?:failed|unavailable|not captured)|missing audio)$/i;
export function missingAnswerStatus(text) {
  const value = typeof text === 'string' ? text.trim() : '';
  if (!value) return 'unanswered';
  const parts = value
    .split(/[\[\]()]/u)
    .map((s) => s.replace(/[\s.!?,।…-]+$/u, '').trim())
    .filter(Boolean);
  return parts.every((part) => noSpeech.test(part)) ? 'recording_failed' : null;
}
