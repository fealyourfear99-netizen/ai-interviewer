import { z } from 'zod';
import { db } from '../db/database.js';
import { changeInterviewSession } from './sessionStore.js';
import { questionContext, requireCurrent, conflict } from './events.js';
import { permitsCompiler } from './problemAccess.js';

const payload = z.object({
  context: questionContext.optional(),
  version: z.int().nonnegative().optional(),
  answer: z.string().max(50000).optional(),
  code: z.string().max(100000).optional(),
  lang: z.string().min(1).max(32).optional(),
  keyframe: z.object({ t: z.number().optional(), pasteDelta: z.number().optional() }).optional(),
});

export async function saveDraft(token, body, details) {
  const result = payload.safeParse(body);
  if (!result.success) throw Object.assign(new Error('Invalid draft.'), { status: 400 });
  const { context, version, answer, code, lang = 'javascript', keyframe } = result.data;
  // Old clients save only code. New answer drafts always identify their prompt.
  if (
    (code === undefined && answer === undefined) ||
    (answer !== undefined && !context) ||
    Boolean(context) !== (version !== undefined)
  )
    throw Object.assign(new Error('Specify the current question and draft version.'), {
      status: 400,
    });
  return changeInterviewSession(token, async (session) => {
    const { interview: row, client } = session;
    if (row.state !== 'in_progress') conflict();
    if (context) requireCurrent(session, context);
    if (code !== undefined && !permitsCompiler(row.room_job ?? details, lang))
      throw Object.assign(new Error('Language not enabled.'), { status: 403 });
    const nextAnswer = answer ?? row.answer_draft;
    if (version !== undefined && version !== row.draft_version) {
      // A response may have been lost just after commit. An exact retry is safe.
      if (
        nextAnswer === row.answer_draft &&
        (code === undefined || (code === row.code_draft && lang === row.code_lang))
      )
        return { success: true, version: row.draft_version };
      conflict();
    }
    if (code === undefined) {
      // Avoid rewriting the entire editor history while typing a response.
      if (client)
        await client.query(
          'UPDATE interviews SET answer_draft=$1,draft_version=draft_version+1 WHERE id=$2',
          [answer, row.id],
        );
      else
        db.prepare(
          'UPDATE interviews SET answer_draft=?,draft_version=draft_version+1 WHERE id=?',
        ).run(answer, row.id);
      return { success: true, version: row.draft_version + 1 };
    }
    let frames =
      typeof row.code_history === 'string'
        ? JSON.parse(row.code_history || '[]')
        : row.code_history;
    if (!Array.isArray(frames)) frames = [];
    if (keyframe) {
      frames.push({
        t: keyframe.t || Date.now(),
        lang,
        len: code.length,
        pasteDelta: keyframe.pasteDelta || 0,
        code: code.slice(0, 20000),
      });
      frames = frames.slice(-60);
    }
    const values = [nextAnswer, code, lang, JSON.stringify(frames), row.id];
    if (client)
      await client.query(
        'UPDATE interviews SET answer_draft=$1,code_draft=$2,code_lang=$3,code_history=$4,draft_version=draft_version+1 WHERE id=$5',
        values,
      );
    else
      db.prepare(
        'UPDATE interviews SET answer_draft=?,code_draft=?,code_lang=?,code_history=?,draft_version=draft_version+1 WHERE id=?',
      ).run(...values);
    return {
      success: true,
      version: row.draft_version + 1,
      savedBytes: code.length,
      lang,
      keyframesCount: frames.length,
    };
  });
}
