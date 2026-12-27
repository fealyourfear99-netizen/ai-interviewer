// Only whole transcription markers count. A sentence discussing silence is still an answer.
const noSpeech =
  /^(?:inaudible|unintelligible|silence|no (?:speech|audio)(?: detected| captured)?|(?:recording|audio) (?:failed|unavailable)|missing audio)$/i;
export function missingAnswerStatus(text) {
  const value = typeof text === 'string' ? text.trim() : '';
  if (!value) return 'unanswered';
  const marker = value.replace(/^[[(]|[\])\s.!?,।…-]+$/gu, '').trim();
  return !marker || noSpeech.test(marker) ? 'recording_failed' : null;
}
