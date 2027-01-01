export interface JobResultsConfig {
  selected_cutoff?: number;
  borderline_cutoff?: number;
  sort_by?: 'score_desc' | 'score_asc' | 'name_asc' | 'recent';
  show_selected?: boolean;
  show_borderline?: boolean;
  show_rejected?: boolean;
  show_pending?: boolean;
  show_skills?: boolean;
  show_summary?: boolean;
  show_contact?: boolean;
  show_proctor?: boolean;
  export_scope?: 'all' | 'selected' | 'shortlisted';
  report_title?: string;
}

export interface JobRecord {
  company_research?: boolean;
  hiring_closed?: number;
  id: string;
  org_id: string;
  title: string;
  jd_text: string;
  skills: string;
  qualifications?: string;
  level: string;
  max_minutes: number;
  max_questions: number;
  interview_type: string;
  question_mode: string;
  custom_questions?: string;
  terminal_required?: number;
  word_editor_required?: number;
  resume_required?: number;
  purpose?: string;
  experience_required?: string;
  assessment_rules?: string;
  leetcode_problem?: string;
  compiler_languages?: string;
  category?: string;
  show_timer?: number;
  auto_submit_timer?: number;
  dsa_time_limit_ms?: number;
  dsa_memory_limit_mb?: number;
  dsa_question_mode?: string;
  dsa_questions_count?: number;
  dsa_blind_mode?: number;
  selected_threshold?: number;
  borderline_threshold?: number;
  results_config?: JobResultsConfig;
  company_name?: string;
  total_candidates?: number;
  completed_candidates?: number;
  selected_candidates?: number;
  borderline_candidates?: number;
  rejected_candidates?: number;
  pending_candidates?: number;
  avg_score?: number | null;
  created_at?: string;
}

export interface DsaSubmissionEntry {
  problemId?: string;
  problemTitle?: string;
  lang?: string;
  mode?: string;
  verdict?: string;
  status?: string;
  passedCount?: number;
  totalCount?: number;
  runtimeMs?: number;
  timeLimitMs?: number;
  memoryMb?: number;
  memoryLimitMb?: number;
  code?: string;
  error?: string | null;
  timestamp?: string;
}

export interface SkillScoreItem {
  skill?: string;
  name?: string;
  score?: number;
  max_score?: number;
  confidence?: string | number;
  gaps?: string[];
}

export interface EnrichedInterviewRow {
  interview_id: string;
  job_id: string;
  job_title?: string;
  job_skills?: string;
  interview_type?: string;
  candidate_id: string;
  candidate_name: string;
  candidate_email: string;
  candidate_phone?: string;
  candidate_source?: string;
  interview_source?: string;
  dispatch_status?: string;
  dispatch_channel?: string;
  link_timer_minutes?: number;
  expires_at?: string | null;
  resume_text?: string;
  report_id?: string | null;
  state: string;
  score: number | null;
  verdict: string | null;
  category: 'selected' | 'borderline' | 'rejected' | 'pending';
  manual_decision: string | null;
  reviewed_by?: string | null;
  reviewer_note?: string | null;
  proctor_warnings?: number;
  proctor_logs?: Array<{ time?: string; reason?: string; warningNumber?: number }>;
  disqualified_reason?: string | null;
  duration_seconds?: number | null;
  summary?: string;
  skills?: SkillScoreItem[];
  report?: {
    overall_score?: number;
    candidate_verdict?: string;
    recommendation?: string;
    hiring_clarification?: string;
    overall_summary?: string;
    summary?: string;
    disqualified?: boolean;
    disqualified_reason?: string;
    red_flags?: string[];
    skills?: SkillScoreItem[];
  } | null;
  dsa_result?: {
    problemId?: string;
    problemTitle?: string;
    lang?: string;
    verdict?: string;
    passedCount?: number;
    totalCount?: number;
    runtimeMs?: number;
    memoryMb?: number;
    submissions?: Record<string, DsaSubmissionEntry>;
  } | null;
  started_at?: string | null;
  ended_at?: string | null;
}

export interface LeetCodeSummary {
  id: string;
  frontend_id?: number;
  title: string;
  difficulty: string;
  topics?: string | string[];
  description?: string;
  examples?: Array<{ input?: string; output?: string; explanation?: string }>;
}

export interface OrgCustomProblem {
  id: string;
  title: string;
  difficulty: string;
  description: string;
  function_name_js?: string;
  function_name_py?: string;
  starter_js?: string;
  starter_py?: string;
  starter_sql?: string;
  test_cases?: Array<{ id?: number; type?: string; input?: unknown; expected?: unknown }>;
  created_at?: string;
}

export interface PlannedQuestionItem {
  question?: string;
  text?: string;
  type?: string;
  skill?: string;
}
