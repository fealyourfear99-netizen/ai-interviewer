import { codingReport } from './coding.js';
import {
  pairQuestions,
  evidenceFor,
  scoreAnswers,
  enforceStrictScoringAudit,
} from './questionScoring.js';
export { enforceStrictScoringAudit };
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { db } from '../db/database.js';
import { getProviderForOrg, trackUsage } from '../interview/engine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROMPT_PATH = path.resolve(__dirname, '../../../prompts/report.txt');

let REPORT_PROMPT_TEMPLATE = '';
try {
  REPORT_PROMPT_TEMPLATE = fs.readFileSync(PROMPT_PATH, 'utf8');
} catch (e) {
  REPORT_PROMPT_TEMPLATE = `Return JSON with skills [{skill,score:1-5,evidence:[]}] and question_evaluations [{question_turn,criteria:[{point,source}]}]. Use the exact source ID from this question or null for missing points.`;
}

export function validateEvidenceQuotes(reportJson, transcriptTurns) {
  const sources = new Map(
    pairQuestions(transcriptTurns).flatMap((pair) =>
      Object.entries(evidenceFor(pair)).map(([id, quote]) => [
        id,
        { quote, turn: pair.answer_turn },
      ]),
    ),
  );
  const candidateTexts = transcriptTurns
    .filter((t) => t.role === 'candidate')
    .map((t) => ({ turn: t.idx, text: t.text.toLowerCase() }));

  if (!reportJson.skills || !Array.isArray(reportJson.skills)) return reportJson;

  reportJson.skills = reportJson.skills.map((skill) => {
    let verifiedEvidence = [];
    if (skill.evidence && Array.isArray(skill.evidence)) {
      verifiedEvidence = skill.evidence.map((ev) => {
        if (ev?.source != null) {
          const source = sources.get(ev.source);
          if (source && (ev.turn == null || Number(ev.turn) === source.turn))
            return { ...source, verified_in_transcript: true };
          return { turn: null, verified_in_transcript: false };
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
export async function generateReport(interviewId, transcript, codingResult) {
  const interview = db.prepare('SELECT * FROM interviews WHERE id = ?').get(interviewId);
  if (!interview) throw new Error('Interview not found');

  const job = db.prepare('SELECT * FROM jobs WHERE id = ?').get(interview.job_id);
  const candidate = db.prepare('SELECT * FROM candidates WHERE id = ?').get(interview.candidate_id);
  const turns =
    transcript ??
    db.prepare('SELECT * FROM turns WHERE interview_id = ? ORDER BY idx ASC').all(interviewId);

  if (job.interview_type === 'coding_only') {
    const result = codingResult ?? interview.dsa_result;
    return saveReport(
      interviewId,
      codingReport(job, typeof result === 'string' ? JSON.parse(result) : result),
      'coding-tests',
    );
  }
  const pairs = pairQuestions(turns);
  const promptInput = JSON.stringify({
    title: job.title,
    skills: job.skills,
    level: job.level,
    resume_claims: candidate?.resume_text || '',
    questions: pairs.map((pair) => ({
      question_turn: pair.question_turn,
      question: pair.question,
      answer_sources: evidenceFor(pair),
    })),
  });

  let aiResult;
  let parsedReport;
  try {
    const provider = getProviderForOrg(job.org_id);
    aiResult = await provider.generate({
      systemPrompt: REPORT_PROMPT_TEMPLATE,
      messages: [{ role: 'candidate', text: promptInput }],
      temperature: 0,
    });
    trackUsage(job.org_id, interviewId, 'report_gen', aiResult.inputTokens, aiResult.outputTokens);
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

  // Attach LeetCode & DSA Automated Judge Evaluation if available
  const submittedCode = codingResult ?? interview.dsa_result;
  if (submittedCode) {
    try {
      const dsaData = typeof submittedCode === 'string' ? JSON.parse(submittedCode) : submittedCode;
      validatedReport.dsa_evaluation = {
        problem_id: dsaData.problemId,
        problem_title: dsaData.problemTitle || `Problem #${dsaData.problemId}`,
        language: dsaData.lang,
        question_mode: dsaData.mode || 'solve',
        verdict: dsaData.verdict,
        passed_tests: dsaData.passedCount,
        total_tests: dsaData.totalCount,
        runtime_ms: dsaData.runtimeMs,
        time_limit_ms: dsaData.timeLimitMs || 2000,
        memory_mb: dsaData.memoryMb,
        memory_limit_mb: dsaData.memoryLimitMb || 256,
        submissions: dsaData.submissions || null,
        summary: `${dsaData.problemTitle || `LeetCode #${dsaData.problemId}`}: ${dsaData.verdict} (${dsaData.passedCount}/${dsaData.totalCount} Passed · ${dsaData.runtimeMs}ms/${dsaData.timeLimitMs || 2000}ms · ${dsaData.memoryMb}MB/${dsaData.memoryLimitMb || 256}MB)`,
      };

      if (dsaData.verdict === 'ACCEPTED' && validatedReport.evaluation_status !== 'needs_review') {
        if (
          !validatedReport.skills.some(
            (s) =>
              s.skill.toLowerCase().includes('data structure') ||
              s.skill.toLowerCase().includes('dsa') ||
              s.skill.toLowerCase().includes('algorithms'),
          )
        ) {
          validatedReport.skills.unshift({
            skill: 'Data Structures & Algorithms (DSA)',
            score: 5,
            confidence: 'high',
            evidence: [
              {
                quote: `Passed ${dsaData.passedCount}/${dsaData.totalCount} server test cases (${dsaData.runtimeMs}ms / ${dsaData.memoryMb}MB) for ${dsaData.problemTitle || `Problem #${dsaData.problemId}`}`,
                turn: 0,
                verified_in_transcript: true,
              },
            ],
            gaps: [],
          });
        }
      }
    } catch (e) {
      console.warn('[ReportGenerator] Failed to attach dsa_result:', e.message);
    }
  }

  return saveReport(interviewId, validatedReport, aiResult?.model || 'unavailable');
}
function saveReport(interviewId, validatedReport, model) {
  const reportId = 'rep_' + crypto.randomUUID();
  db.prepare(
    `
    INSERT INTO reports (id, interview_id, json, model)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(interview_id) DO UPDATE SET
      json = excluded.json,
      model = excluded.model,
      created_at = CURRENT_TIMESTAMP
  `,
  ).run(reportId, interviewId, JSON.stringify(validatedReport), model);

  // Mark interview state as report_ready
  db.prepare(`UPDATE interviews SET state = 'report_ready' WHERE id = ?`).run(interviewId);

  return validatedReport;
}
