// Mirrors the server's versioned room contract. Never put an invitation token in an event.
export type QuestionContext = { interviewId: string; turnId: string; revision: number };
type TurnEvent = QuestionContext & { version: 1; eventId: string; timestamp: string };
export type QuestionReady = TurnEvent & {
  type: 'question.ready';
  text: string;
  spokenText: string;
  mode: 'voice' | 'coding';
};
export type FinalTranscript = TurnEvent & { type: 'transcript.final'; text: string };
export type Signal =
  'tab_switch' | 'focus_interruption' | 'fullscreen_interruption' | 'microphone_interruption';
export type Warning = TurnEvent & { type: 'integrity.event'; signal: Signal };

export function contextOf({ interviewId, turnId, revision }: QuestionContext): QuestionContext {
  return { interviewId, turnId, revision };
}
export function sameQuestion(event: QuestionContext, question: QuestionContext) {
  return (
    event.interviewId === question.interviewId &&
    event.turnId === question.turnId &&
    event.revision === question.revision
  );
}
function stamp(eventId: string) {
  return { version: 1 as const, eventId, timestamp: new Date().toISOString() };
}
export function startRoom(interviewId: string) {
  return {
    event: {
      ...stamp('start:' + interviewId),
      type: 'session.started',
      interviewId,
      turnId: null,
      revision: 0,
    },
  };
}
export function submitTranscript(question: QuestionReady, text: string) {
  return {
    event: {
      ...stamp('answer:' + question.turnId),
      ...contextOf(question),
      type: 'answer.final',
      text,
    },
  };
}
export function warningFor(question: QuestionReady, signal: Signal): Warning {
  return { ...stamp(crypto.randomUUID()), ...contextOf(question), type: 'integrity.event', signal };
}
