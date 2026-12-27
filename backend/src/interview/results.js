import crypto from 'crypto';
import { db } from '../db/database.js';

export function normalizeThresholds(selectedThreshold, borderlineThreshold) {
  let selectedCutoff = parseInt(selectedThreshold, 10);
  let borderlineCutoff = parseInt(borderlineThreshold, 10);
  if (!Number.isFinite(selectedCutoff)) selectedCutoff = 70;
  if (!Number.isFinite(borderlineCutoff)) borderlineCutoff = 50;
  selectedCutoff = Math.max(0, Math.min(100, selectedCutoff));
  borderlineCutoff = Math.max(0, Math.min(selectedCutoff, borderlineCutoff));
  return { selectedCutoff, borderlineCutoff };
}

export function parseResultsConfig(rawConfig) {
  if (!rawConfig) return {};
  if (typeof rawConfig === 'object') return rawConfig;
  try {
    return JSON.parse(rawConfig) || {};
  } catch {
    return {};
  }
}

function classifyCandidateResult(
  { state, score, verdict, manualDecision },
  selectedCutoff = 70,
  borderlineCutoff = 50,
) {
  const cleanState = String(state || '').toLowerCase();
  if (cleanState === 'disqualified') return 'rejected';

  const manual = String(manualDecision || '').toLowerCase();
  if (manual === 'selected' || manual === 'borderline' || manual === 'rejected') {
    return manual;
  }

  if (verdict === 'NEEDS_REVIEW' || verdict === 'needs_review') return 'pending';

  if (typeof score === 'number' && Number.isFinite(score)) {
    if (score >= selectedCutoff) return 'selected';
    if (score >= borderlineCutoff) return 'borderline';
    return 'rejected';
  }

  const cleanVerdict = String(verdict || '')
    .toUpperCase()
    .trim();
  if (
    cleanVerdict === 'DISQUALIFIED' ||
    cleanVerdict === 'NOT_RECOMMENDED' ||
    cleanVerdict === 'DO_NOT_HIRE' ||
    cleanVerdict === 'REJECT' ||
    cleanVerdict.includes('REJECT')
  ) {
    return 'rejected';
  }
  if (
    cleanVerdict === 'RECOMMENDED_HIRE' ||
    cleanVerdict === 'STRONG_HIRE' ||
    cleanVerdict === 'SELECTED' ||
    cleanVerdict === 'ADVANCE' ||
    cleanVerdict === 'HIRE'
  ) {
    return 'selected';
  }
  if (
    cleanVerdict === 'POTENTIAL_HIRE' ||
    cleanVerdict === 'MAYBE' ||
    cleanVerdict.includes('CONSIDER') ||
    cleanState === 'completed' ||
    cleanState === 'report_ready'
  ) {
    return 'borderline';
  }
  return 'pending';
}

export function enrichInterviewRow(row, selectedCutoff = 70, borderlineCutoff = 50) {
  let score = null;
  let verdict = null;
  let summary = '';
  let skills = [];
  let manualDecision = row.manual_decision || null;
  let dsaResult = null;

  if (row.report_json) {
    try {
      const parsed = JSON.parse(row.report_json);
      const rawScore =
        parsed.evaluation_status === 'needs_review' ? null : (parsed.overall_score ?? parsed.score);
      if (
        rawScore !== null &&
        rawScore !== undefined &&
        rawScore !== '' &&
        Number.isFinite(Number(rawScore))
      ) {
        score = Math.round(Number(rawScore));
      }
      verdict = parsed.candidate_verdict || parsed.recommendation || null;
      summary = parsed.hiring_clarification || parsed.overall_summary || parsed.summary || '';
      skills = Array.isArray(parsed.skills) ? parsed.skills : [];
      if (!manualDecision && parsed.manual_decision) manualDecision = parsed.manual_decision;
    } catch {}
  }

  if (row.state === 'disqualified') {
    score = 0;
    verdict = 'DISQUALIFIED';
  }

  if (row.dsa_result) {
    try {
      dsaResult = JSON.parse(row.dsa_result);
    } catch {}
  }

  let proctorLogs = [];
  if (row.proctor_logs) {
    try {
      proctorLogs = JSON.parse(row.proctor_logs);
    } catch {}
  }

  let durationSeconds = null;
  if (row.started_at && row.ended_at) {
    const startMs = new Date(row.started_at).getTime();
    const endMs = new Date(row.ended_at).getTime();
    if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs) {
      durationSeconds = Math.round((endMs - startMs) / 1000);
    }
  }

  const category = classifyCandidateResult(
    { state: row.state, score, verdict, manualDecision },
    selectedCutoff,
    borderlineCutoff,
  );

  return {
    ...row,
    score,
    verdict,
    summary,
    skills,
    manual_decision: manualDecision,
    category,
    duration_seconds: durationSeconds,
    proctor_logs: Array.isArray(proctorLogs) ? proctorLogs : [],
    dsa_result: dsaResult,
  };
}

export function getOrgJobOrNull(jobId, orgId) {
  return db
    .prepare(
      `
    SELECT * FROM jobs
    WHERE id = ? AND org_id = ?
  `,
    )
    .get(jobId, orgId);
}

export function fetchEnrichedJobInterviews(job, orgId, selectedCutoff, borderlineCutoff) {
  // Auto-heal: Ensure any candidates belonging to this organization have an interview row for this job
  try {
    const orphanedCandidates = db
      .prepare(
        `
      SELECT c.id, c.name, c.email, c.phone, c.source, c.resume_text
      FROM candidates c
      WHERE c.org_id = ?
        AND c.deleted_at IS NULL
        AND c.name != '[DELETED_DPDP]'
        AND NOT EXISTS (SELECT 1 FROM interviews i WHERE i.candidate_id = c.id)
    `,
      )
      .all(job.org_id || orgId);

    if (orphanedCandidates.length > 0) {
      const timerMins = (job.max_minutes || 15) + 10080;
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      const insertIv = db.prepare(`
        INSERT OR IGNORE INTO interviews (id, job_id, candidate_id, token_hash, state, link_timer_minutes, expires_at, source, dispatch_status)
        VALUES (?, ?, ?, ?, 'created', ?, ?, ?, 'dispatched')
      `);
      db.transaction(() => {
        for (const c of orphanedCandidates) {
          const ivId = 'int_' + crypto.randomUUID();
          const mockToken = crypto.randomBytes(32).toString('hex');
          const tokenHash = crypto.createHash('sha256').update(mockToken).digest('hex');
          insertIv.run(
            ivId,
            job.id,
            c.id,
            tokenHash,
            timerMins,
            expiresAt,
            c.source || 'direct_invite',
          );
        }
      })();
    }
  } catch (healErr) {
    console.warn('[fetchEnrichedJobInterviews] Auto-heal notice:', healErr.message);
  }

  const rows = db
    .prepare(
      `
    SELECT
      i.id as interview_id,
      i.job_id,
      i.state,
      i.started_at,
      i.ended_at,
      i.expires_at,
      i.dispatch_status,
      i.dispatch_channel,
      i.source as interview_source,
      i.proctor_warnings,
      i.disqualified_reason,
      i.proctor_logs,
      i.dsa_result,
      c.id as candidate_id,
      c.org_id as candidate_org_id,
      c.name as candidate_name,
      c.email as candidate_email,
      c.phone as candidate_phone,
      c.source as candidate_source,
      r.id as report_id,
      r.json as report_json,
      r.reviewed_by,
      r.reviewer_note,
      r.manual_decision
    FROM interviews i
    JOIN candidates c ON i.candidate_id = c.id
    JOIN jobs j ON i.job_id = j.id
    LEFT JOIN reports r ON r.interview_id = i.id
    WHERE j.id = ?
      AND (c.deleted_at IS NULL AND c.name != '[DELETED_DPDP]')
    ORDER BY COALESCE(i.ended_at, i.started_at, i.expires_at) DESC, i.id DESC
  `,
    )
    .all(job.id);

  return rows.map((r) => enrichInterviewRow(r, selectedCutoff, borderlineCutoff));
}
