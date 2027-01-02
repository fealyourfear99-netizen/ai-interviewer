import { planRubrics } from './rubric.js';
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
import { getProviderForOrg } from '../interview/engine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROMPT_PATH = path.resolve(__dirname, '../../../prompts/report.txt');

const REPORT_PROMPT_TEMPLATE = fs.existsSync(PROMPT_PATH)
  ? fs.readFileSync(PROMPT_PATH, 'utf8')
  : null;

export function validateEvidenceQuotes(reportJson, transcriptTurns) {
  const candidateTexts = transcriptTurns
    .filter((t) => t.role === 'candidate')
    .map((t) => ({ turn: t.idx, text: t.text.toLowerCase() }));

  if (!reportJson.skills || !Array.isArray(reportJson.skills)) return reportJson;

  reportJson.skills = reportJson.skills.map((skill) => {
    let verifiedEvidence = [];
    if (Array.isArray(skill.evidence)) {
      verifiedEvidence = skill.evidence.map((ev) => {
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
export async function generateReport(interviewId, transcript, code) {
  const interview = db.prepare('SELECT * FROM interviews WHERE id = ?').get(interviewId);
  if (!interview) throw new Error('Interview not found');

  const job = db.prepare('SELECT * FROM jobs WHERE id = ?').get(interview.job_id);
  const candidate = db.prepare('SELECT * FROM candidates WHERE id = ?').get(interview.candidate_id);
  const turns =
    transcript ??
    db.prepare('SELECT * FROM turns WHERE interview_id = ? ORDER BY idx ASC').all(interviewId);

  const pairs = pairQuestions(turns);
  const role = { title: job.title, skills: job.skills, level: job.level };
  let parsedReport, rubrics, scorer;
  const started = Date.now();
  const usage = { inputTokens: 0, outputTokens: 0 };
  try {
    if (!REPORT_PROMPT_TEMPLATE) throw Error('Missing evaluator instructions');
    const provider = getProviderForOrg(job.org_id);
    const generate = async (systemPrompt, input, retry = false) => {
      const aiResult = await provider.generate({
        systemPrompt,
        messages: [{ role: 'candidate', text: JSON.stringify(input) }],
        temperature: 0,
        timeoutMs: retry ? 7000 : 8500,
        maxRetries: retry ? 0 : 1,
        context: { roleDraft: true },
      });
      if (['strict-evaluator-engine', 'adaptive-engine'].includes(aiResult.model))
        throw Error('Evaluation unavailable');
      if (!retry && input.questions.some((q) => q.answer_sources)) scorer = aiResult.model;
      usage.inputTokens += aiResult.inputTokens || 0;
      usage.outputTokens += aiResult.outputTokens || 0;
      return JSON.parse(aiResult.text.replace(/^`{3}(json)?|`{3}$/gi, '').trim());
    };
    rubrics = await planRubrics(role, pairs, generate);
    const input = {
      ...role,
      resume_claims: candidate?.resume_text || '',
      questions: pairs.map((pair) => ({
        question_turn: pair.question_turn,
        question: pair.question,
        points: rubrics.get(pair.question_turn).map((point, i) => ({ id: i + 1, point })),
        answer_turn: pair.answer_turn,
        answer_sources: evidenceFor(pair),
      })),
    };
    parsedReport = await generate(REPORT_PROMPT_TEMPLATE, input);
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
    // Reassess only unverifiable turns, once, with unchanged criteria and no
    // previous model judgments. Preserve other answers even if the retry fails.
    const rows = Array.isArray(parsedReport.question_evaluations)
      ? parsedReport.question_evaluations
      : [];
    const review = new Set(
      scoreAnswers(pairs, rows, rubrics)
        .filter((r) => r.coverage_score == null)
        .map((r) => r.question_turn),
    );
    if (review.size && Date.now() - started < 27000) {
      try {
        const retry = await generate(
          REPORT_PROMPT_TEMPLATE +
            '\nRecheck only the supplied turns. Give question_evaluations only. Use separate, exact short phrases within sentences, not the same sentence twice. Check all evidence of identity, including interview ID, unique receipt or locking the matching record. Mark missing if genuinely absent. Never force a match.',
          { ...role, questions: input.questions.filter((q) => review.has(q.question_turn)) },
          true,
        );
        if (Array.isArray(retry?.question_evaluations)) {
          parsedReport.question_evaluations = [
            ...rows.filter((r) => !review.has(r?.question_turn)),
            ...retry.question_evaluations.filter((r) => review.has(r?.question_turn)),
          ];
        }
      } catch {
        console.warn('[ReportGenerator] Unverified criteria remain for manual review.');
      }
    }
  } catch {
    console.warn('[ReportGenerator] AI evaluation unavailable or invalid.');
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

  parsedReport.question_evaluations = scoreAnswers(
    pairs,
    parsedReport.question_evaluations,
    rubrics,
  );
  const validatedReport = enforceStrictScoringAudit(validateEvidenceQuotes(parsedReport, turns));

  // Attach LeetCode & DSA Automated Judge Evaluation if available
  if (code || interview.dsa_result) {
    try {
      const dsaData = JSON.parse(code || interview.dsa_result);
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

  return {
    report: validatedReport,
    model: scorer || 'unavailable',
    usage: usage.inputTokens || usage.outputTokens ? usage : undefined,
  };
}
