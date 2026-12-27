import { requireCurrent, conflict } from './events.js';
import { history } from './consent.js';
import { randomUUID } from 'node:crypto';
import { db } from '../db/database.js';
import { changeInterviewSession } from './sessionStore.js';

export const escapeReason = 'The browser reported Escape during the fullscreen interview.';

const reasons = {
  fullscreen_interruption: 'The browser left fullscreen.',
  tab_switch: 'The interview tab became hidden.',
  focus_interruption: 'The interview window lost focus.',
  microphone_interruption: 'The microphone stream was interrupted.',
  fullscreen_escape: escapeReason,
};
export function recordProctorEvent(token, type, eventId, explanation, context) {
  return changeInterviewSession(token, async ({ interview, client, turns }) => {
    const exit = type === 'fullscreen_escape';
    if (exit && interview.state === 'disqualified')
      return { duplicate: true, reason: interview.disqualified_reason };
    if (interview.state !== 'in_progress') {
      throw Object.assign(new Error('Interview is not active.'), { status: 409 });
    }
    if (context && context.interviewId !== interview.id) conflict();
    const logs = history(interview);
    const previous = eventId && logs.find((e) => e.eventId === eventId);
    if (previous) {
      if (
        previous.turnId !== context?.turnId ||
        previous.revision !== context?.revision ||
        (explanation && previous.reportedReason && previous.reportedReason !== explanation)
      )
        conflict();
    } else if (context) {
      requireCurrent({ interview, turns }, context);
    }
    if (previous && previous.type !== type)
      throw Object.assign(new Error('Interruption type mismatch.'), { status: 409 });
    if (previous && (!explanation || previous.reportedReason))
      return { duplicate: true, reason: previous.reason, warnings: interview.proctor_warnings };
    const warnings = Number(interview.proctor_warnings || 0) + (exit || previous ? 0 : 1);
    const reason = reasons[type];
    const event = previous || {
      type,
      reason,
      time: new Date().toISOString(),
      action: exit ? 'disqualified' : 'warning',
      eventId: eventId || randomUUID(),
      ...(context && {
        turnId: context.turnId,
        revision: context.revision,
        reportedAtClient: context.timestamp,
      }),
      ...(exit ? {} : { warningNumber: warnings }),
    };
    if (explanation) {
      event.reportedReason = explanation;
      event.reportedAt = new Date().toISOString();
    }
    if (!previous) logs.push(event);
    const id = interview.id;
    const params = [warnings, JSON.stringify(logs), id];
    const turn = [
      'turn_' + randomUUID(),
      id,
      (turns.at(-1)?.idx || 0) + 1,
      'system',
      reason,
      'proctor',
      0,
    ];
    const report = [
      'rep_' + randomUUID(),
      id,
      JSON.stringify({
        candidate_verdict: 'DISQUALIFIED',
        recommendation: 'reject',
        overall_score: 0,
        disqualified: true,
        disqualified_reason: reason,
        overall_summary: reason,
        hiring_clarification: reason,
        red_flags: [reason],
        proctor_violations: logs.filter((e) => e.type !== 'consent'),
        skills: [],
        question_evaluations: [],
        meta: { disqualified: true, warnings },
      }),
      'ai-proctor-v1',
    ];
    if (client) {
      await client.query(
        'UPDATE interviews SET proctor_warnings=$1, proctor_logs=$2 WHERE id=$3',
        params,
      );
      if (exit) {
        await client.query(
          "UPDATE interviews SET state='disqualified', answer_draft=NULL, disqualified_reason=$1, ended_at=NOW() WHERE id=$2",
          [reason, id],
        );
        await client.query(
          'INSERT INTO turns(id,interview_id,idx,role,text,skill,level) VALUES($1,$2,$3,$4,$5,$6,$7)',
          turn,
        );
        await client.query(
          'INSERT INTO reports(id,interview_id,json,model) VALUES($1,$2,$3,$4)',
          report,
        );
      }
    } else {
      db.transaction(() => {
        db.prepare('UPDATE interviews SET proctor_warnings=?, proctor_logs=? WHERE id=?').run(
          ...params,
        );
        if (exit) {
          db.prepare(
            "UPDATE interviews SET state='disqualified', answer_draft=NULL, disqualified_reason=?, ended_at=CURRENT_TIMESTAMP WHERE id=?",
          ).run(reason, id);
          db.prepare(
            'INSERT INTO turns(id,interview_id,idx,role,text,skill,level) VALUES(?,?,?,?,?,?,?)',
          ).run(...turn);
          db.prepare('INSERT INTO reports(id,interview_id,json,model) VALUES(?,?,?,?)').run(
            ...report,
          );
        }
      })();
    }
    return { reason, warnings, id };
  });
}
