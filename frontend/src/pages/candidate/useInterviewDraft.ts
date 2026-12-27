import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, apiFetch } from '@/lib/api';
import { contextOf, type QuestionContext } from '@/lib/roomEvents';
import type { InterviewSessionPayload } from './types';

type Fields = { answer: string; code: string; lang: string };
type Change = Partial<Fields>;
type Pending = { turn: string; version: number; changes: Change; sending?: Change };
type Draft = {
  token: string;
  key: string;
  fields: Fields;
  pending: Pending;
  context?: QuestionContext;
  task?: Promise<boolean>;
  timer?: number;
  conflict?: boolean;
};
const initial = { answer: '', code: '// Write your solution here\n', lang: 'javascript' };

// Only unacknowledged edits live in this tab. Do not store the invitation,
// the interview transcript, or a copy of an already saved answer.
function persist(draft: Draft) {
  try {
    if (Object.keys(draft.pending.changes).length || draft.pending.sending)
      sessionStorage.setItem(draft.key, JSON.stringify(draft.pending));
    else sessionStorage.removeItem(draft.key);
    return true;
  } catch {
    return false;
  }
}

export function useInterviewDraft(token: string) {
  const current = useRef<Draft | null>(null);
  const [fields, setFields] = useState(initial);
  const [draftNote, setNote] = useState('');
  const [hasConflict, setConflict] = useState(false);
  const [draftSaving, setSaving] = useState(false);

  const flush = useCallback(function save(): Promise<boolean> {
    const room = current.current;
    if (!room?.context || room.conflict) return Promise.resolve(false);
    if (room.task) return room.task;
    window.clearTimeout(room.timer);
    const pending = room.pending;
    if (!Object.keys(pending.changes).length && !pending.sending) return Promise.resolve(true);
    setSaving(true);
    const drain = async () => {
      while (current.current === room && (pending.sending || Object.keys(pending.changes).length)) {
        // Retry an unconfirmed write before any later edits, even across a reload.
        if (!pending.sending) {
          pending.sending = pending.changes;
          pending.changes = {};
          persist(room);
        }
        const patch = pending.sending;
        const result = await apiFetch<{ version: number }>(
          '/i/' + encodeURIComponent(room.token) + '/draft',
          {
            method: 'POST',
            skipAuth: true,
            signal: AbortSignal.timeout(10000),
            body: JSON.stringify({
              context: room.context,
              version: pending.version,
              ...patch,
              ...(patch.code !== undefined ? { keyframe: { t: Date.now() } } : {}),
            }),
          },
        );
        if (current.current !== room) return false;
        if (!Number.isInteger(result.version)) throw new Error('No draft receipt');
        pending.version = result.version;
        delete pending.sending;
        persist(room);
      }
      if (current.current !== room) return false;
      setNote('Draft saved');
      return true;
    };
    room.task = drain()
      .catch((error: unknown) => {
        if (current.current !== room) return false;
        if (
          error instanceof ApiError &&
          error.status >= 400 &&
          error.status < 500 &&
          error.status !== 429
        ) {
          if (error.status === 409) {
            room.conflict = true;
            setConflict(true);
          } else {
            // A rejected payload must not block subsequent corrected edits.
            pending.changes = { ...pending.sending, ...pending.changes };
            delete pending.sending;
            persist(room);
          }
          setNote(
            error.status === 409
              ? 'The question or draft changed elsewhere. Copy your edits before loading the saved version.'
              : error.message,
          );
        } else {
          setNote(
            persist(room)
              ? 'Not synced yet. Keep this tab open. Retrying…'
              : 'Not saved. Keep this page open. Retrying…',
          );
          room.timer = window.setTimeout(save, 4000);
        }
        return false;
      })
      .finally(() => {
        room.task = undefined;
        if (current.current === room) setSaving(false);
      });
    return room.task;
  }, []);

  const restore = useCallback(
    (data: InterviewSessionPayload, lang: string) => {
      if (!data.id) return;
      window.clearTimeout(current.current?.timer);
      const context = data.currentQuestion ? contextOf(data.currentQuestion) : undefined;
      const key = 'flexhire:interview-draft:' + data.id;
      const pending: Pending = {
        turn: context?.turnId ?? '',
        version: data.draft_version ?? 0,
        changes: {},
      };
      const fields = {
        answer: data.answer_draft ?? '',
        lang,
        code:
          data.code_draft ??
          data.leetcode_problems?.[0]?.starterCode ??
          data.custom_problem?.starterCode ??
          initial.code,
      };
      let conflict = false;
      try {
        const cached = JSON.parse(sessionStorage.getItem(key) ?? 'null') as Pending | null;
        if (context && cached?.turn === context.turnId && cached.changes) {
          // A refresh can race an acknowledgement. Only replay against the
          // exact version or an identical already-committed payload.
          if (cached.version !== pending.version) {
            if (
              cached.sending &&
              cached.version + 1 === pending.version &&
              Object.entries(cached.sending).every(([k, v]) => fields[k as keyof Fields] === v)
            ) {
              delete cached.sending;
              cached.version = pending.version;
            } else conflict = true;
          }
          Object.assign(pending, cached);
          Object.assign(fields, cached.sending, cached.changes);
        }
      } catch {
        /* Private browsing may disable storage. Server saves still work. */
      }
      const room = { token, key, fields, pending, context, conflict };
      setConflict(conflict);
      current.current = room;
      persist(room);
      setFields(fields);
      setSaving(false);
      setNote(
        conflict
          ? 'The draft changed elsewhere. Copy your edits before loading the saved version.'
          : '',
      );
      if (!conflict && context) void flush();
    },
    [token, flush],
  );

  const advance = (question?: QuestionContext) => {
    const room = current.current;
    if (!room) return;
    window.clearTimeout(room.timer);
    room.pending = { version: room.pending.version, turn: question?.turnId ?? '', changes: {} };
    room.context = question ? contextOf(question) : undefined;
    room.fields = { ...room.fields, answer: '' };
    persist(room);
    setFields(room.fields);
    setNote('');
  };

  const edit = (changes: Change) => {
    const room = current.current;
    if (!room?.context || room.token !== token) return;
    room.fields = { ...room.fields, ...changes };
    if (changes.code !== undefined || changes.lang !== undefined) {
      changes.code = room.fields.code;
      changes.lang = room.fields.lang;
    }
    Object.assign(room.pending.changes, changes);
    setFields(room.fields);
    const local = persist(room);
    if (room.conflict) return;
    setNote(
      !navigator.onLine && local ? 'Offline. Keeping your edits in this tab.' : 'Saving draft…',
    );
    window.clearTimeout(room.timer);
    room.timer = window.setTimeout(flush, 600);
  };
  useEffect(() => {
    const reconnect = () => void flush();
    window.addEventListener('online', reconnect);
    return () => {
      window.removeEventListener('online', reconnect);
      window.clearTimeout(current.current?.timer);
      current.current = null;
    };
  }, [token, flush]);
  const discardAndReload = () => {
    if (!current.current?.conflict) return;
    sessionStorage.removeItem(current.current.key);
    window.location.reload();
  };
  return {
    fields,
    edit,
    restore,
    flush,
    advance,
    draftNote,
    draftSaving,
    hasConflict,
    discardAndReload,
  };
}
