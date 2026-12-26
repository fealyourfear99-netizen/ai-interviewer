import { type FinalReport } from '@/components/candidate/CandidateScorecard';

export interface InterviewTurn {
  idx?: number;
  role: 'ai' | 'candidate' | 'system' | string;
  text: string;
  skill?: string;
  level?: number;
  isFollowUp?: boolean;
}

export interface CodingProblem {
  id: string;
  title?: string;
  difficulty?: string;
  description?: string;
  problem_statement?: string;
  starter?: Record<string, string>;
  buggy_starter?: Record<string, string>;
  constraints?: string;
  starterCode?: string;
  starter_code?: string;
  starter_code_map?: Record<string, string>;
  test_cases?: Array<{ type?: string; input?: unknown; expected?: unknown }>;
  examples?: Array<{ input?: string; output?: string; explanation?: string }>;
}

export interface InterviewSessionPayload {
  interview_type?: string;
  drafts?: { problemId: string; lang: string; code: string }[];
  solutions?: Record<string, { lang: string; code: string }>;
  terminal_required?: number;
  word_editor_required?: number;
  compiler_languages?: string;
  resume_required?: number;
  resume_attached?: boolean;
  finalReport?: FinalReport | null;
  isJobLink?: boolean;
  jobId?: string;
  jobTitle?: string;
  companyName?: string;
  id?: string;
  job_id?: string;
  job_title?: string;
  company_name?: string;
  candidate_name?: string;
  candidate_email?: string;
  consentAccepted?: boolean;
  state?: string;
  max_minutes?: number;
  max_questions?: number;
  show_timer?: number | boolean;
  remainingSeconds?: number;
  dsa_question_mode?: string;
  leetcode_problem?: string;
  leetcode_problems?: CodingProblem[];
  custom_problem?: CodingProblem | null;
  code_draft?: string;
  code_lang?: string;
  disqualified_reason?: string;
  proctor_warnings?: number;
  ageRequired?: boolean;
  turns?: InterviewTurn[];
}

export type Stage =
  | 'entry'
  | 'loading'
  | 'error'
  | 'hiring_closed'
  | 'age_check'
  | 'job_register'
  | 'consent'
  | 'preflight'
  | 'in_progress'
  | 'completed'
  | 'disqualified';
