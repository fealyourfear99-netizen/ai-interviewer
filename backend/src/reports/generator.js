import { isLimitFailure } from '../services/judge/metrics.js';
import { codingReport } from './coding.js';
import {
  pairQuestions,
  evidenceFor,
  scoreAnswers,
  enforceStrictScoringAudit,
} from './questionScoring.js';
export { enforceStrictScoringAudit };
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { db } from '../db/database.js';
import { sessionProvider } from '../interview/engine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROMPT_PATH = path.resolve(__dirname, '../../../prompts/report.txt');

let REPORT_PROMPT_TEMPLATE = '';
try {
  REPORT_PROMPT_TEMPLATE = fs.readFileSync(PROMPT_PATH, 'utf8');
} catch (e) {
  REPORT_PROMPT_TEMPLATE = `Return JSON with skills [{skill,score:1-5,evidence:[]}] and question_evaluations [{question_turn,criteria:[{point,source}]}]. Use one criterion for a simple yes/no question and accept a correct short answer. Use the exact source ID from this question or null for missing points.`;
}

export function validateEvidenceQuotes(reportJson, transcriptTurns) {
  const candidateTexts = transcriptTurns
    .filter((t) => t.role === 'candidate')
    .map((t) => ({ turn: t.idx, text: t.text.toLowerCase() }));

  if (!reportJson.skills || !Array.isArray(reportJson.skills)) return reportJson;

  // Skill references use the same sentence IDs as question scoring. Resolve
  // against the original turn, even if another answer contains identical text.
  const sources = new Map();
  for (const pair of pairQuestions(transcriptTurns)) {
    for (const [id, quote] of Object.entries(evidenceFor(pair))) {
      sources.set(id, { quote, turn: pair.answer_turn });
    }
  }

  reportJson.skills = reportJson.skills.map((skill) => {
    let verifiedEvidence = [];
    if (skill.evidence && Array.isArray(skill.evidence)) {
      verifiedEvidence = skill.evidence.map((ev) => {
        if (ev?.source != null) {
          const cited = sources.get(ev.source);
          if (
            cited &&
            cited.turn === Number(ev.turn) &&
            (ev.quote == null || ev.quote === cited.quote)
          ) {
            return { ...cited, verified_in_transcript: true };
          }
          return { quote: '', turn: null, verified_in_transcript: false };
        }
        const quote = typeof ev?.quote === 'string' ? ev.quote.trim().toLowerCase() : '';
        // Check if substring exists in candidate answers
        const match =
          quote &&
          candidateTexts.find(
            (c) =>
              c.text.includes(quote) && (ev.turn == null || Number(ev.turn) === Number(c.turn)),
          );
        return {
          quote: ev?.quote,
          turn: match ? match.turn : null,
          verified_in_transcript: Boolean(match),
        };
      });
    }

    const hasUnverified =
      !verifiedEvidence.length || verifiedEvidence.some((e) => !e.verified_in_transcript);
    return {
      ...skill,
      confidence: hasUnverified ? 'low' : skill.confidence || 'medium',
      evidence: verifiedEvidence,
    };
  });

  return reportJson;
}

/**
 * Generate evidence-backed structured hiring report
 */
export async function prepareReport(
  interviewId,
  transcript,
  { recordingFailedAt = null, codingResult, session } = {},
) {
  const client = session?.client;
  const interview =
    session?.interview ?? db.prepare('SELECT * FROM interviews WHERE id = ?').get(interviewId);
  if (!interview) throw new Error('Interview not found');

  const job =
    interview.room_job ?? db.prepare('SELECT * FROM jobs WHERE id = ?').get(interview.job_id);
  let result = codingResult === undefined ? interview.dsa_result : codingResult;
  if (typeof result === 'string') {
    try {
      result = JSON.parse(result);
    } catch {
      result = { verdict: 'RUNNER_ERROR' };
    }
  }
  if (job.interview_type === 'coding_only') {
    return { report: codingReport(job, result), model: 'coding-tests' };
  }
  const candidate = client
    ? { resume_text: interview.room_resume }
    : db.prepare('SELECT * FROM candidates WHERE id = ?').get(interview.candidate_id);
  const turns =
    transcript ??
    db.prepare('SELECT * FROM turns WHERE interview_id = ? ORDER BY idx ASC').all(interviewId);

  const pairs = pairQuestions(turns);
  const last = pairs.at(-1);
  if (last && last.question_turn === recordingFailedAt && last.candidate_answer == null) {
    last.answer_status = 'recording_failed';
  }
  const rules = job.assessment_rules ?? '';
  const promptInput = JSON.stringify({
    title: job.title,
    assessment_rules: (typeof rules === 'string' ? rules : JSON.stringify(rules)).slice(0, 4000),
    job_description: (job.jd_text || '').slice(0, 12000),
    skills: job.skills,
    level: job.level,
    resume_claims: candidate?.resume_text || '',
    questions: pairs.map((pair) => ({
      question_turn: pair.question_turn,
      question: pair.question,
      answer_turn: pair.answer_turn,
      answer_sources: evidenceFor(pair),
    })),
  });

  let aiResult;
  let parsedReport;
  try {
    const provider = await sessionProvider(job.org_id, client);
    aiResult = await provider.generate({
      systemPrompt: REPORT_PROMPT_TEMPLATE,
      messages: [{ role: 'candidate', text: promptInput }],
      temperature: 0,
      context: { report: true },
    });
    if (aiResult.model === 'strict-evaluator-engine')
      throw new Error('Provider returned simulated evaluation');
    const cleanedText = aiResult.text
      .replace(/```json/g, '')
      .replace(/```/g, '')
      .trim();
    parsedReport = JSON.parse(cleanedText);
    if (
      !Array.isArray(parsedReport?.skills) ||
      !parsedReport.skills.length ||
      !parsedReport.skills.every(
        (skill) =>
          typeof skill?.skill === 'string' &&
          Number.isInteger(skill.score) &&
          skill.score >= 1 &&
          skill.score <= 5,
      )
    ) {
      throw new Error('Invalid skill ratings');
    }
  } catch (err) {
    console.warn('[ReportGenerator] AI evaluation unavailable:', err.message);
    parsedReport = {
      overall_summary: 'Needs manual review. The automated evaluation could not be generated.',
      evaluation_status: 'needs_review',
      overall_score: null,
      candidate_verdict: 'NEEDS_REVIEW',
      recommendation: 'needs_review',
      skills: [],
      resume_claims: [],
      red_flags: [],
    };
  }

  parsedReport.question_evaluations = scoreAnswers(pairs, parsedReport.question_evaluations);
  const validatedReport = enforceStrictScoringAudit(validateEvidenceQuotes(parsedReport, turns));

  if (result) {
    const coding = codingReport(job, result);
    const evaluation = coding.dsa_evaluation;
    validatedReport.dsa_evaluation = evaluation;
    // There is no approved weighting between verbal and coding tasks. Keep the
    // individual marks, but hold the combined decision when a limit or runner fails.
    if (coding.evaluation_status === 'needs_review' || isLimitFailure(evaluation.verdict)) {
      delete validatedReport.scoring_breakdown;
      Object.assign(validatedReport, {
        evaluation_status: 'needs_review',
        overall_score: null,
        candidate_verdict: 'NEEDS_REVIEW',
        recommendation: 'needs_review',
        hiring_clarification: evaluation.summary,
        overall_summary:
          evaluation.summary + ' Review the combined interview before assigning a final score.',
      });
    } else if (
      evaluation.verdict === 'ACCEPTED' &&
      validatedReport.evaluation_status !== 'needs_review' &&
      !validatedReport.skills.some((s) => /data structure|dsa|algorithms/i.test(s.skill))
    ) {
      validatedReport.skills.unshift({
        skill: 'Data Structures & Algorithms (DSA)',
        score: 5,
        confidence: 'high',
        evidence: [{ quote: evaluation.summary, turn: 0, verified_in_transcript: true }],
        gaps: [],
      });
    }
  }
  return {
    report: validatedReport,
    model: aiResult?.model || 'unavailable',
    usage: aiResult && { input: aiResult.inputTokens ?? 0, output: aiResult.outputTokens ?? 0 },
  };
}
