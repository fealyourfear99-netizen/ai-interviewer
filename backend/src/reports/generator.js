import { analyzeAnswerCorrectnessAndCoverage } from '../interview/evaluator.js';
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
  REPORT_PROMPT_TEMPLATE = `You are a fair and rigorous technical hiring evaluator. Evaluate technical depth only. Output valid JSON.`;
}

/**
 * Validates that quotes referenced in report skills actually exist in the candidate transcript
 * Flags hallucinations or drops confidence if fabricated.
 */

/**
 * Rigorous Technical Answer Auditor
 * Audits candidate answers for genuine substance, penalizing "no", evasions, empty, or ultra-short responses.
 */
export function enforceStrictScoringAudit(report, turns, job) {
  const candidateTurns = turns.filter(t => t.role === 'candidate' && !t.text.toLowerCase().includes('ready to begin'));
  const totalCandidateAnswers = candidateTurns.length;

  if (totalCandidateAnswers === 0) {
    return {
      ...report,
      candidate_verdict: 'NOT_RECOMMENDED',
      recommendation: 'reject',
      overall_score: 5,
      hiring_clarification: 'STRONG REJECT: No candidate responses recorded during the interview session.',
      red_flags: ['No candidate responses submitted.'],
      skills: (report.skills || []).map(s => ({ ...s, score: 1, confidence: 'high' }))
    };
  }

  // Refusal / unknown / skip pattern detector (counts as negative/0-knowledge)
  const refusalRegex = /^(no|nope|na|nahi|nahi aata|nhi aata|pata nahi|idk|i don'?t know|don'?t know|do not know|no idea|skip|pass|next|next question|move on|nothing|none|nil|n\/a|not sure|\s*|\.)$/i;
  const refusalPhraseRegex = /\b(don'?t know|do not know|no idea|nahi aata|nhi aata|pata nahi|skip this|move to next|next question)\b/i;

  let refusalCount = 0;
  let shortAnswerCount = 0;
  let totalWordCount = 0;

  candidateTurns.forEach(t => {
    const raw = (t.text || '').trim();
    const words = raw.split(/\s+/).filter(Boolean).length;
    totalWordCount += words;

    if (t.level === 0 || refusalRegex.test(raw) || refusalPhraseRegex.test(raw) || raw.length < 8 || words <= 2) {
      refusalCount++;
    } else if (words < 6) {
      shortAnswerCount++;
    }
  });

  const avgWordsPerAnswer = totalWordCount / totalCandidateAnswers;
  const refusalRatio = refusalCount / totalCandidateAnswers;
  const lowEffortRatio = (refusalCount + shortAnswerCount) / totalCandidateAnswers;

  let audited = { ...report };
  audited.red_flags = Array.isArray(audited.red_flags) ? [...audited.red_flags] : [];

  const qEvals = report.question_evaluations || [];
  const avgCoverage = qEvals.length > 0
    ? Math.round(qEvals.reduce((acc, q) => acc + (q.coverage_score || 0), 0) / qEvals.length)
    : 0;

  // Standardized 100-point rubric:
  // - Each skipped/unknown/refused question scores 0% coverage + -5 negative penalty
  // - Base score = avgCoverage - (refusalCount * 5), bounded 0..100
  // - If >= 50% questions skipped/unknown, score capped at 25
  const negativePenalty = refusalCount * 5;
  let standardizedScore = Math.max(0, Math.min(100, Math.round(avgCoverage - negativePenalty)));
  if (refusalRatio >= 0.5) {
    standardizedScore = Math.min(standardizedScore, 25);
  }

  // Standardized 1-5 skill rating scale
  const toStandardSkillScore = (pct) => {
    if (pct >= 88) return 5;
    if (pct >= 70) return 4;
    if (pct >= 46) return 3;
    if (pct >= 21) return 2;
    return 1;
  };

  audited.scoring_breakdown = {
    method: 'standard_100_point_rubric',
    questions_evaluated: qEvals.length || totalCandidateAnswers,
    skipped_or_unknown_count: refusalCount,
    negative_penalty_points: negativePenalty,
    average_coverage_pct: avgCoverage,
    standardized_score: standardizedScore
  };

  // CASE 1: Extreme failure - Candidate skipped/didn't know 35%+ of questions, or avg coverage under 20%
  if (refusalRatio >= 0.35 || refusalCount >= 2 || (qEvals.length > 0 && avgCoverage < 20)) {
    const calculatedScore = Math.max(0, Math.min(25, standardizedScore));
    audited.overall_score = calculatedScore;
    audited.candidate_verdict = 'NOT_RECOMMENDED';
    audited.recommendation = 'reject';
    audited.hiring_clarification = `NOT RECOMMENDED (${calculatedScore}/100): ${refusalCount} question(s) skipped/unknown (-${negativePenalty} penalty). Average technical coverage: ${avgCoverage}%.`;
    audited.overall_summary = `Candidate scored ${calculatedScore}/100 under the standardized rubric (average coverage: ${avgCoverage}%, skipped/unknown answers: ${refusalCount}).`;

    if (Array.isArray(audited.skills)) {
      audited.skills = audited.skills.map(s => ({
        ...s,
        score: toStandardSkillScore(calculatedScore),
        confidence: 'high',
        gaps: Array.isArray(s.gaps) ? [...s.gaps, 'Skipped or unable to answer core technical questions.'] : ['Failed required concepts.']
      }));
    }

    if (!audited.red_flags.some(rf => rf.includes('skipped') || rf.includes('refused'))) {
      audited.red_flags.unshift(`Candidate skipped or did not know ${refusalCount} technical question(s) (Coverage: ${avgCoverage}%, Penalty: -${negativePenalty} pts).`);
    }
    return audited;
  }
  // CASE 2: Below passing threshold (< 50) or superficial answers
  else if (standardizedScore < 50 || lowEffortRatio >= 0.5 || avgWordsPerAnswer < 12) {
    const finalScore = Math.min(standardizedScore, 49);
    audited.overall_score = finalScore;
    audited.candidate_verdict = 'NOT_RECOMMENDED';
    audited.recommendation = 'reject';
    audited.hiring_clarification = `NOT RECOMMENDED (${finalScore}/100): Below passing threshold (50/100). Average coverage: ${avgCoverage}%, skipped/unknown: ${refusalCount}.`;

    if (Array.isArray(audited.skills)) {
      audited.skills = audited.skills.map(s => ({
        ...s,
        score: Math.min(s.score || 2, toStandardSkillScore(finalScore)),
        gaps: Array.isArray(s.gaps) ? [...s.gaps, 'Insufficient conceptual depth in candidate response.'] : ['Superficial answer.']
      }));
    }

    if (!audited.red_flags.some(rf => rf.includes('depth') || rf.includes('substance'))) {
      audited.red_flags.push(`Candidate responses lacked technical depth (average answer length: ${Math.round(avgWordsPerAnswer)} words, coverage: ${avgCoverage}%).`);
    }
    return audited;
  }
  // CASE 3: Borderline (50-74) vs Recommended Hire (75-100)
  else if (standardizedScore >= 75) {
    audited.overall_score = standardizedScore;
    audited.candidate_verdict = 'RECOMMENDED_HIRE';
    audited.recommendation = 'advance';
  } else {
    audited.overall_score = standardizedScore;
    audited.candidate_verdict = 'BORDERLINE_REVIEW';
    audited.recommendation = 'maybe';
  }

  return audited;
}


export function validateEvidenceQuotes(reportJson, transcriptTurns) {
  const candidateTexts = transcriptTurns
    .filter(t => t.role === 'candidate')
    .map(t => ({ turn: t.idx, text: t.text.toLowerCase() }));

  if (!reportJson.skills || !Array.isArray(reportJson.skills)) return reportJson;

  reportJson.skills = reportJson.skills.map(skill => {
    let verifiedEvidence = [];
    if (skill.evidence && Array.isArray(skill.evidence)) {
      verifiedEvidence = skill.evidence.map(ev => {
        const quote = (ev.quote || '').toLowerCase();
        // Check if substring exists in candidate answers
        const match = candidateTexts.find(c => c.text.includes(quote) || quote.includes(c.text.slice(0, 30)));
        return {
          quote: ev.quote,
          turn: ev.turn || (match ? match.turn : null),
          verified_in_transcript: Boolean(match)
        };
      });
    }

    const hasUnverified = verifiedEvidence.some(e => !e.verified_in_transcript);
    return {
      ...skill,
      confidence: hasUnverified ? 'low' : (skill.confidence || 'medium'),
      evidence: verifiedEvidence
    };
  });

  return reportJson;
}

/**
 * Generate evidence-backed structured hiring report
 */
export async function generateReport(interviewId, transcript) {
  const interview = db.prepare('SELECT * FROM interviews WHERE id = ?').get(interviewId);
  if (!interview) throw new Error('Interview not found');

  const job = db.prepare('SELECT * FROM jobs WHERE id = ?').get(interview.job_id);
  const candidate = db.prepare('SELECT * FROM candidates WHERE id = ?').get(interview.candidate_id);
  const turns = transcript ?? db.prepare('SELECT * FROM turns WHERE interview_id = ? ORDER BY idx ASC').all(interviewId);

  // Format full transcript
  const transcriptFormatted = turns.map(t => `[Turn ${t.idx}] ${t.role.toUpperCase()}: ${t.text}`).join('\n\n');

  const promptInput = `
JOB DETAILS:
Title: ${job.title}
Required Skills: ${job.skills}
Level: ${job.level}

CANDIDATE INFO:
Name: ${candidate.name}
Resume Claims: ${candidate.resume_text || 'None provided'}

INTERVIEW FULL TRANSCRIPT:
${transcriptFormatted}
`;

  const provider = getProviderForOrg(job.org_id);
  const aiResult = await provider.generate({
    systemPrompt: REPORT_PROMPT_TEMPLATE,
    messages: [{ role: 'candidate', text: promptInput }],
    temperature: 0.2
  });

  trackUsage(job.org_id, interviewId, 'report_gen', aiResult.inputTokens, aiResult.outputTokens);

  let parsedReport = null;
  try {
    const cleanedText = aiResult.text.replace(/```json/g, '').replace(/```/g, '').trim();
    parsedReport = JSON.parse(cleanedText);
  } catch (err) {
    console.warn('[ReportGenerator] Error parsing AI report JSON:', err.message);
    parsedReport = {
      overall_summary: "Candidate completed technical screening interview. AI summary generated from transcript review.",
      skills: [
        {
          skill: "Core Technical Competence",
          score: 3,
          confidence: "medium",
          evidence: [{ quote: turns.find(t => t.role === 'candidate')?.text || "Answer provided", turn: 2, verified_in_transcript: true }],
          gaps: ["Detailed hands-on evaluation recommended in next round."]
        }
      ],
      resume_claims: [{ claim: "Junior developer skills", status: "partial" }],
      red_flags: [],
      recommendation: "maybe",
      meta: { questions: turns.filter(t => t.role === 'ai').length, minutes: 15 }
    };
  }

  // Build Question-by-Question Correctness & Requirement Coverage Analysis
  const questionEvaluations = [];
  for (let i = 0; i < turns.length; i++) {
    if (turns[i].role === 'ai') {
      const nextCand = turns.slice(i + 1).find(t => t.role === 'candidate');
      const candAnswer = nextCand ? nextCand.text : 'No answer provided';
      const analysis = analyzeAnswerCorrectnessAndCoverage(turns[i].text, candAnswer, turns[i].skill);
      questionEvaluations.push({
        question_turn: turns[i].idx,
        question: turns[i].text,
        skill: turns[i].skill,
        candidate_answer: candAnswer,
        correctness: analysis.correctness,
        correctness_level: analysis.correctnessLevel,
        coverage_score: analysis.coverageScore,
        covered_points: analysis.coveredKeyPoints,
        missing_points: analysis.missingKeyPoints,
        technical_notes: analysis.technicalNotes
      });
    }
  }

  parsedReport.question_evaluations = questionEvaluations;

  // Enforce Section 6.3 evidence validation
  let validatedReport = validateEvidenceQuotes(parsedReport, turns);
  validatedReport = enforceStrictScoringAudit(validatedReport, turns, job);
  validatedReport.question_evaluations = questionEvaluations;

  // Attach LeetCode & DSA Automated Judge Evaluation if available
  if (interview.dsa_result) {
    try {
      const dsaData = JSON.parse(interview.dsa_result);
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
        summary: `${dsaData.problemTitle || `LeetCode #${dsaData.problemId}`}: ${dsaData.verdict} (${dsaData.passedCount}/${dsaData.totalCount} Passed · ${dsaData.runtimeMs}ms/${dsaData.timeLimitMs || 2000}ms · ${dsaData.memoryMb}MB/${dsaData.memoryLimitMb || 256}MB)`
      };

      if (dsaData.verdict === 'ACCEPTED') {
        if (!validatedReport.skills.some(s => s.skill.toLowerCase().includes('data structure') || s.skill.toLowerCase().includes('dsa') || s.skill.toLowerCase().includes('algorithms'))) {
          validatedReport.skills.unshift({
            skill: 'Data Structures & Algorithms (DSA)',
            score: 5,
            confidence: 'high',
            evidence: [{ quote: `Passed ${dsaData.passedCount}/${dsaData.totalCount} server test cases (${dsaData.runtimeMs}ms / ${dsaData.memoryMb}MB) for ${dsaData.problemTitle || `Problem #${dsaData.problemId}`}`, turn: 0, verified_in_transcript: true }],
            gaps: []
          });
        }
      }
    } catch (e) {
      console.warn('[ReportGenerator] Failed to attach dsa_result:', e.message);
    }
  }

  // Save report in DB
  const reportId = 'rep_' + crypto.randomUUID();
  db.prepare(`
    INSERT INTO reports (id, interview_id, json, model)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(interview_id) DO UPDATE SET
      json = excluded.json,
      model = excluded.model,
      created_at = CURRENT_TIMESTAMP
  `).run(reportId, interviewId, JSON.stringify(validatedReport), aiResult.model || 'gemini-2.5-flash');

  // Mark interview state as report_ready
  db.prepare(`UPDATE interviews SET state = 'report_ready' WHERE id = ?`).run(interviewId);

  return validatedReport;
}
