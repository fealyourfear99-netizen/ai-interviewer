// I1 contract. The invitation resolves the room. Client timestamps never order turns.
import { z } from 'zod';

const id = z.string().min(1).max(64);
const stamp = {
  version: z.literal(1),
  timestamp: z.iso.datetime(),
  eventId: z.string().min(1).max(80),
};
export const questionContext = z.strictObject({
  interviewId: id,
  turnId: id,
  revision: z.int().positive(),
});
const turn = { ...stamp, ...questionContext.shape };
const text = z.string().trim().min(1);
export const roomEvents = {
  'session.started': z
    .strictObject({
      ...stamp,
      type: z.literal('session.started'),
      interviewId: id,
      turnId: z.null(),
      revision: z.literal(0),
    })
    .refine((e) => e.eventId === 'start:' + e.interviewId),
  'question.ready': z.strictObject({
    ...turn,
    type: z.literal('question.ready'),
    text,
    spokenText: text,
    mode: z.enum(['voice', 'coding']),
  }),
  'transcript.final': z.strictObject({
    ...turn,
    type: z.literal('transcript.final'),
    eventId: z.uuid(),
    text,
  }),
  'answer.final': z
    .strictObject({ ...turn, type: z.literal('answer.final'), text: text.max(50000) })
    .refine((e) => e.eventId === 'answer:' + e.turnId),
  'integrity.event': z.strictObject({
    ...turn,
    type: z.literal('integrity.event'),
    eventId: z.uuid(),
    signal: z.enum([
      'microphone_interruption',
      'tab_switch',
      'focus_interruption',
      'fullscreen_interruption',
    ]),
    reportedReason: z.enum(['call', 'browser', 'other']).optional(),
  }),
};
const answerRequest = z.strictObject({
  event: z.union([roomEvents['session.started'], roomEvents['answer.final']]),
});
const integrityRequest = z.strictObject({ event: roomEvents['integrity.event'] });
function checked(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success) throw Object.assign(new Error('Invalid interview event.'), { status: 400 });
  return result.data;
}
// Legacy clients use flat bodies. An invalid or misdirected event must never
// fall through to the old null-answer start path.
export function readRoomEvent(body, integrity = false) {
  const legacyFields = integrity
    ? ['type', 'eventId', 'reportedReason']
    : ['answerText', 'text', 'questionIndex'];
  if (
    body &&
    typeof body === 'object' &&
    !Array.isArray(body) &&
    Object.keys(body).every((key) => legacyFields.includes(key))
  )
    return null;
  return checked(integrity ? integrityRequest : answerRequest, body).event;
}

export function readContext(raw) {
  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    value = null;
  }
  return checked(questionContext, value);
}
export function conflict() {
  throw Object.assign(
    new Error('This event does not match the current question. Reload the interview.'),
    { status: 409 },
  );
}
export function requireCurrent({ interview, turns }, context) {
  const last = turns.at(-1);
  if (
    interview.state !== 'in_progress' ||
    interview.id !== context.interviewId ||
    last?.role !== 'ai' ||
    last.id !== context.turnId ||
    last.idx !== context.revision
  )
    conflict();
}

export function questionReady(interviewId, row) {
  if (row?.role !== 'ai') return null;
  const created = row.created_at;
  // SQLite CURRENT_TIMESTAMP is UTC without an offset. pg returns a Date.
  const utc =
    typeof created === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(created)
      ? created.replace(' ', 'T') + 'Z'
      : created;
  const timestamp = new Date(utc).toISOString();
  return roomEvents['question.ready'].parse({
    version: 1,
    type: 'question.ready',
    interviewId,
    turnId: row.id,
    revision: row.idx,
    eventId: 'question:' + row.id,
    timestamp,
    text: row.text,
    spokenText: row.text,
    mode: row.skill === 'LeetCode DSA Challenge' ? 'coding' : 'voice',
  });
}

// A saved answer immediately after its prompt is the durable receipt. Only an
// identical retry can recover the same next prompt, including after a restart.
export function checkSubmission(session, event) {
  const { interview, turns } = session;
  if (event.interviewId !== interview.id || interview.state === 'disqualified') conflict();
  if (event.type === 'session.started') {
    if (
      interview.state !== 'in_progress' ||
      turns.length > 1 ||
      (turns.length && turns[0].role !== 'ai')
    )
      conflict();
    return turns.length === 1;
  }
  const question = turns.find(
    (t) => t.id === event.turnId && t.idx === event.revision && t.role === 'ai',
  );
  if (!question) conflict();
  const last = turns.at(-1);
  if (last === question) {
    requireCurrent(session, event);
    return false;
  }
  const saved = turns.find((t) => t.idx === question.idx + 1 && t.role === 'candidate');
  if (!saved || saved.text !== event.text) conflict();
  if (interview.state === 'in_progress' && last.role === 'ai' && last.idx === saved.idx + 1)
    return true;
  if (['completed', 'report_ready'].includes(interview.state) && last === saved) return true;
  conflict();
}
