import { PrivacyLink } from '@/components/layout/PrivacyLink';
import { questionCount, QuestionCount } from '@/components/shared/QuestionCount';
import { compilerLanguages } from '@/data/roleCatalog';
import { InterviewTools } from '@/components/app/interviews/InterviewTools';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Eye,
  FileUp,
  MessageSquare,
  Send,
  Share2,
  Users,
  X,
} from 'lucide-react';
import { QuestionPreviewModal } from '@/components/app/interviews/QuestionPreviewModal';
import { ShareJobModal } from '@/components/app/interviews/ShareJobModal';
import { RecruiterShell } from '@/components/layout/RecruiterShell';
import MagicBento, { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import { EXPERIENCE_OPTIONS, PURPOSE_OPTIONS, ROLE_CATEGORIES } from '@/data/roleCatalog';
import { apiFetch, getAuthToken } from '@/lib/api';
import { useDocumentHead } from '@/lib/seo';
import type {
  EnrichedInterviewRow,
  JobRecord,
  LeetCodeSummary,
  OrgCustomProblem,
} from '@/types/app';

export function InterviewDetailPage() {
  const { id = '' } = useParams<{ id: string }>();

  const [job, setJob] = useState<JobRecord | null>(null);
  const [interviews, setInterviews] = useState<EnrichedInterviewRow[]>([]);
  const [problems, setProblems] = useState<LeetCodeSummary[]>([]);
  const [orgProblems, setOrgProblems] = useState<OrgCustomProblem[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Editable full job configuration
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Software & Tech');
  const [purpose, setPurpose] = useState('job');
  const [experienceRequired, setExperienceRequired] = useState('1-3 Yrs');
  const [qualifications, setQualifications] = useState('');
  const [skills, setSkills] = useState('');
  const [jdText, setJdText] = useState('');
  const [assessmentRules, setAssessmentRules] = useState('');
  const [questionMode, setQuestionMode] = useState('ai_adaptive');
  const [customQuestions, setCustomQuestions] = useState('');
  const [maxMinutes, setMaxMinutes] = useState(20);
  const [maxQuestions, setMaxQuestions] = useState(6);
  const [showTimer, setShowTimer] = useState(true);
  const [autoSubmitTimer, setAutoSubmitTimer] = useState(true);
  const [codingOnly, setCodingOnly] = useState(false);
  const [terminalRequired, setTerminalRequired] = useState(false);
  const [wordEditorRequired, setWordEditorRequired] = useState(false);
  const [compilerLangs, setCompilerLangs] = useState<string[]>(['javascript', 'python', 'sql']);
  const [leetcodeProblem, setLeetcodeProblem] = useState('');
  const [dsaQuestionMode, setDsaQuestionMode] = useState<'solve' | 'fix_bug'>('solve');
  const [dsaTimeLimit, setDsaTimeLimit] = useState(2000);
  const [dsaMemLimit, setDsaMemLimit] = useState(256);
  const [dsaBlindMode, setDsaBlindMode] = useState(true);
  const [selectedCutoff, setSelectedCutoff] = useState(70);
  const [borderlineCutoff, setBorderlineCutoff] = useState(50);
  const [saving, setSaving] = useState(false);

  // Resume Parser + Single candidate invite
  const [parsingResume, setParsingResume] = useState(false);
  const [parsedSkills, setParsedSkills] = useState<string[]>([]);
  const [parsedExp, setParsedExp] = useState('');
  const [candName, setCandName] = useState('');
  const [candEmail, setCandEmail] = useState('');
  const [candPhone, setCandPhone] = useState('');
  const [candResumeText, setCandResumeText] = useState('');
  const [linkExpiryMins, setLinkExpiryMins] = useState(1440);
  const [sendEmail, setSendEmail] = useState(true);
  const [inviting, setInviting] = useState(false);
  const [generatedLink, setGeneratedLink] = useState('');
  const [generatedWaUrl, setGeneratedWaUrl] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  // Batch dispatch
  const [batchLines, setBatchLines] = useState('');
  const [batchChannel, setBatchChannel] = useState<'both' | 'email' | 'whatsapp'>('both');
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchResults, setBatchResults] = useState<
    Array<{
      candidate_name?: string;
      email?: string;
      phone?: string;
      whatsappUrl?: string;
      token?: string;
    }>
  >([]);

  // Modals
  const [params, setParams] = useSearchParams();
  const showShareModal = params.get('invite') === '1';
  function setShowShareModal(open: boolean) {
    const next = new URLSearchParams(params);
    if (open) next.set('invite', '1');
    else next.delete('invite');
    setParams(next, { replace: true });
  }
  const [showPreviewModal, setShowPreviewModal] = useState(false);

  useDocumentHead({
    title: job ? `${job.title} | Interview setup` : 'Interview setup | FlexHire',
    description:
      'Choose the skills, questions and exercises for this role, then invite candidates.',
  });

  const refreshData = () => {
    setLoading(true);
    setError('');
    Promise.all([
      apiFetch<JobRecord>(`/jobs/${encodeURIComponent(id)}`),
      apiFetch<EnrichedInterviewRow[]>(`/jobs/${encodeURIComponent(id)}/interviews`).catch(() => {
        setError('Candidate responses could not be loaded. Refresh to try again.');
        return [];
      }),
    ])
      .then(([j, ivs]) => {
        setJob(j);
        setTitle(j.title);
        setCategory(j.category || 'Software & Tech');
        setPurpose(j.purpose || 'job');
        setExperienceRequired(j.experience_required || '1-3 Yrs');
        setQualifications(j.qualifications || '');
        setSkills(j.skills || '');
        setJdText(j.jd_text || '');
        setAssessmentRules(j.assessment_rules || '');
        setQuestionMode(j.question_mode || 'ai_adaptive');
        setCustomQuestions(j.custom_questions || '');
        setMaxMinutes(j.max_minutes || 20);
        setMaxQuestions(questionCount(j.max_questions));
        setShowTimer(j.show_timer !== 0);
        setAutoSubmitTimer(j.auto_submit_timer !== 0);
        setCodingOnly(j.interview_type === 'coding_only');
        setTerminalRequired(Boolean(j.terminal_required));
        setWordEditorRequired(Boolean(j.word_editor_required));
        setCompilerLangs(compilerLanguages(j.compiler_languages));
        setLeetcodeProblem(j.leetcode_problem || '');
        setDsaQuestionMode(j.dsa_question_mode === 'fix_bug' ? 'fix_bug' : 'solve');
        setDsaTimeLimit(j.dsa_time_limit_ms || 2000);
        setDsaMemLimit(j.dsa_memory_limit_mb || 256);
        setDsaBlindMode(j.dsa_blind_mode !== 0);
        setSelectedCutoff(j.selected_threshold ?? 70);
        setBorderlineCutoff(j.borderline_threshold ?? 50);
        setInterviews(Array.isArray(ivs) ? ivs : []);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to load interview.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    refreshData();
    apiFetch<{ problems?: LeetCodeSummary[]; items?: LeetCodeSummary[] }>(
      '/api/leetcode/problems?limit=60',
      { skipAuth: true },
    )
      .then((res) => setProblems(res.problems || res.items || []))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Unable to load data. Please retry.'),
      );
    apiFetch<{ problems?: OrgCustomProblem[] }>('/org/problems')
      .then((res) => setOrgProblems(res.problems || []))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Unable to load data. Please retry.'),
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const handleSaveConfig = async (e: FormEvent) => {
    e.preventDefault();
    if ((terminalRequired || codingOnly) && !leetcodeProblem)
      return setError('Choose a coding problem or select AI only.');
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await apiFetch(`/jobs/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify({
          title,
          category,
          purpose,
          experience_required: experienceRequired,
          qualifications,
          skills,
          jd_text: jdText,
          assessment_rules: assessmentRules,
          question_mode: questionMode,
          custom_questions: customQuestions,
          max_minutes: maxMinutes,
          max_questions: maxQuestions,
          show_timer: showTimer ? 1 : 0,
          auto_submit_timer: autoSubmitTimer ? 1 : 0,
          terminal_required: terminalRequired || Boolean(leetcodeProblem) ? 1 : 0,
          word_editor_required: !codingOnly && wordEditorRequired ? 1 : 0,
          resume_required: 1,
          compiler_languages: compilerLangs.join(',') || 'javascript,python,sql',
          leetcode_problem: leetcodeProblem,
          dsa_questions_count: leetcodeProblem.split(',').filter(Boolean).length || 1,
          dsa_question_mode: dsaQuestionMode,
          dsa_time_limit_ms: dsaTimeLimit,
          dsa_memory_limit_mb: dsaMemLimit,
          dsa_blind_mode: dsaBlindMode ? 1 : 0,
          interview_type: codingOnly
            ? 'coding_only'
            : terminalRequired || leetcodeProblem
              ? 'coding'
              : wordEditorRequired
                ? 'written'
                : 'technical',
        }),
      });
      await apiFetch(`/jobs/${encodeURIComponent(id)}/results-settings`, {
        method: 'PUT',
        body: JSON.stringify({
          selected_threshold: selectedCutoff,
          borderline_threshold: borderlineCutoff,
        }),
      });
      setMessage('All role settings, compiler limits, rules & cutoffs saved cleanly.');
      refreshData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleResumeUpload = async (file: File | undefined) => {
    if (!file) return;
    setParsingResume(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('resume', file);
      const token = getAuthToken();
      const res = await fetch('/api/resume/parse', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Resume parse failed');
      const d = json.data || {};
      if (d.name) setCandName(d.name);
      if (d.email) setCandEmail(d.email);
      if (d.summary) setCandResumeText(d.summary);
      setParsedSkills(Array.isArray(d.skills) ? d.skills : []);
      setParsedExp(d.experienceYears ? `${d.experienceYears} yrs exp` : 'Resume processed');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse resume file.');
    } finally {
      setParsingResume(false);
    }
  };

  const handleInviteCandidate = async (e: FormEvent) => {
    e.preventDefault();
    if (!candEmail.trim() && !candPhone.trim()) {
      setError('Enter an email address or a WhatsApp number.');
      return;
    }
    setInviting(true);
    setError('');
    setMessage('');
    try {
      const channel =
        candEmail.trim() && candPhone.trim() ? 'both' : candPhone.trim() ? 'whatsapp' : 'email';
      const res = await apiFetch<{
        token: string;
        inviteUrl: string;
        whatsappUrl?: string | null;
        emailSent?: boolean;
      }>(`/jobs/${encodeURIComponent(id)}/interviews`, {
        method: 'POST',
        body: JSON.stringify({
          name: candName.trim(),
          email: candEmail.trim(),
          phone: candPhone.trim() || undefined,
          resume_text: candResumeText.trim() || undefined,
          link_timer_minutes: linkExpiryMins,
          dispatch_channel: channel,
          send_notification: sendEmail,
        }),
      });
      const spaLink = `${window.location.origin}/interview/${encodeURIComponent(res.token)}`;
      setGeneratedLink(spaLink);
      setGeneratedWaUrl(res.whatsappUrl || '');
      setCandName('');
      setCandEmail('');
      setCandPhone('');
      setCandResumeText('');
      setParsedSkills([]);
      setMessage(
        res.emailSent
          ? 'Invitation sent by email.'
          : 'Your link is ready. Copy it below and send it to the candidate.',
      );
      refreshData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to invite candidate.');
    } finally {
      setInviting(false);
    }
  };

  const handleBatchDispatch = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = batchLines
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line) => {
        const parts = line.split(',').map((s) => s.trim());
        if (parts.length >= 3) return { name: parts[0], email: parts[1], phone: parts[2] };
        if (parts[1] && parts[1].includes('@')) return { name: parts[0], email: parts[1] };
        if (parts[1]) return { name: parts[0], email: '', phone: parts[1] };
        if (parts[0]?.includes('@')) return { email: parts[0] };
        return { phone: parts[0] };
      });
    if (parsed.length === 0) return;

    setBatchBusy(true);
    setError('');
    setMessage('');
    try {
      const res = await apiFetch<{
        results?: Array<{
          candidate_name?: string;
          email?: string;
          phone?: string;
          whatsappUrl?: string;
          token?: string;
        }>;
      }>(`/jobs/${encodeURIComponent(id)}/dispatch-batch`, {
        method: 'POST',
        body: JSON.stringify({
          candidates: parsed,
          channel: batchChannel,
          link_timer_minutes: linkExpiryMins,
          expiresInMinutes: linkExpiryMins,
        }),
      });
      setBatchResults(res.results || []);
      setBatchLines('');
      setMessage(`Batch dispatch processed for ${parsed.length} candidate(s).`);
      refreshData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Batch dispatch failed.');
    } finally {
      setBatchBusy(false);
    }
  };

  return (
    <RecruiterShell
      title={job?.title || 'Interview setup'}
      actions={
        <div className="flex flex-wrap gap-2">
          <Link to="/app/interviews" className="r1-btn-secondary h-[38px] text-[13px] no-underline">
            <ArrowLeft className="h-4 w-4" />
            Interviews
          </Link>
          <button
            type="button"
            onClick={() => setShowPreviewModal(true)}
            className="r1-btn-secondary h-[38px] text-[13px]"
          >
            <Eye className="h-4 w-4" />
            Preview questions
          </button>
          {job && !job.hiring_closed && (
            <button
              type="button"
              onClick={() => setShowShareModal(true)}
              className="r1-btn-secondary h-[38px] text-[13px]"
            >
              <Share2 className="h-4 w-4 text-[var(--accent)]" />
              Invite candidates
            </button>
          )}
          <Link
            to={`/app/interviews/${id}/results`}
            className="r1-btn-primary h-[38px] text-[13px] no-underline"
          >
            Results ({interviews.length}) <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      }
    >
      {showShareModal && !!job?.hiring_closed && (
        <p className="mb-4 text-sm" role="status">
          Hiring is paused.{' '}
          <Link to="/app/interviews" className="underline">
            Reopen the role in Interviews
          </Link>{' '}
          to invite candidates.
        </p>
      )}
      {error && (
        <div
          className="mb-5 rounded-[8px] border px-4 py-3 text-[14px]"
          style={{
            borderColor: 'var(--status-red-text)',
            backgroundColor: 'var(--status-red-bg)',
            color: 'var(--status-red-text)',
          }}
        >
          {error}{' '}
          <button type="button" className="r1-btn-secondary" onClick={refreshData}>
            Refresh
          </button>
        </div>
      )}
      {message && (
        <div
          className="mb-5 rounded-[8px] border px-4 py-3 text-[14px]"
          style={{
            borderColor: 'var(--status-green-text)',
            backgroundColor: 'var(--status-green-bg)',
            color: 'var(--status-green-text)',
          }}
        >
          {message}
        </div>
      )}

      {loading ? (
        <p className="font-mono text-[13px] text-[var(--muted)]">Loading interview settings…</p>
      ) : !job ? null : (
        <div className="space-y-6">
          <MagicBento
            columns={4}
            minCellWidth={180}
            rowHeight={106}
            autoHeight
            interactive
            intro={false}
            textAutoHide={false}
            gap={12}
            radius={12}
            items={[
              {
                id: 'det-cadence',
                label: 'Interview length',
                title: `${maxMinutes} min · ${maxQuestions} questions`,
                description: `${category} · ${questionMode.replace(/_/g, ' ')}`,
              },
              {
                id: 'det-cutoffs',
                label: 'Score thresholds',
                title: `Select at ${selectedCutoff}%`,
                description: `Borderline from ${borderlineCutoff}%`,
              },
              {
                id: 'det-judge',
                label: 'Answer format',
                title:
                  [
                    terminalRequired || leetcodeProblem ? 'Compiler' : '',
                    wordEditorRequired ? 'Written docs' : '',
                  ]
                    .filter(Boolean)
                    .join(' + ') || 'Standard interview',
                description: leetcodeProblem
                  ? `Problem #${leetcodeProblem} · ${dsaQuestionMode}`
                  : !terminalRequired
                    ? wordEditorRequired
                      ? 'Long-form responses'
                      : 'Voice and text responses'
                    : `${compilerLangs.length} compiler lang${compilerLangs.length === 1 ? '' : 's'} enabled`,
              },
              {
                id: 'det-roster',
                label: 'Candidate progress',
                title: `${interviews.length} Candidate${interviews.length === 1 ? '' : 's'}`,
                description: `${interviews.filter((iv) => iv.state === 'completed').length} completed · ${interviews.filter((iv) => iv.state !== 'completed').length} pending`,
              },
            ]}
          />

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            {/* Left 7: Complete Role Configuration */}
            <MagicBentoPanel
              as="form"
              onSubmit={handleSaveConfig}
              className="xl:col-span-7"
              bodyClassName="space-y-4 p-6"
              radius={12}
            >
              <h2 className="font-sans text-[17px] font-semibold text-[var(--text)]">
                Role and scoring
              </h2>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-mono text-xs text-[var(--muted)]">Role title</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="mt-1 h-[40px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[14px]"
                  />
                </div>
                <div>
                  <label className="block font-mono text-xs text-[var(--muted)]">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="mt-1 h-[40px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[13px]"
                  >
                    {ROLE_CATEGORIES.map((grp) => (
                      <option key={grp.category} value={grp.category}>
                        {grp.category}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-mono text-xs text-[var(--muted)]">Purpose</label>
                  <select
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value)}
                    className="mt-1 h-[40px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[13px]"
                  >
                    {PURPOSE_OPTIONS.map((p) => (
                      <option key={p.key} value={p.key}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-mono text-xs text-[var(--muted)]">
                    Experience Tier
                  </label>
                  <select
                    value={experienceRequired}
                    onChange={(e) => setExperienceRequired(e.target.value)}
                    className="mt-1 h-[40px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[13px]"
                  >
                    {EXPERIENCE_OPTIONS.map((exp) => (
                      <option key={exp} value={exp}>
                        {exp}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-mono text-xs text-[var(--muted)]">
                  Qualifications
                </label>
                <input
                  type="text"
                  value={qualifications}
                  onChange={(e) => setQualifications(e.target.value)}
                  className="mt-1 h-[40px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[13px]"
                />
              </div>

              <div>
                <label className="block font-mono text-xs text-[var(--muted)]">Target Skills</label>
                <input
                  type="text"
                  value={skills}
                  onChange={(e) => setSkills(e.target.value)}
                  className="mt-1 h-[40px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[14px]"
                />
              </div>

              <div>
                <label className="block font-mono text-xs text-[var(--muted)]">
                  Job Description
                </label>
                <textarea
                  rows={3}
                  value={jdText}
                  onChange={(e) => setJdText(e.target.value)}
                  className="mt-1 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3 text-[14px]"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-mono text-xs text-[var(--muted)]">
                    Question Mode
                  </label>
                  <select
                    value={questionMode}
                    onChange={(e) => setQuestionMode(e.target.value)}
                    className="mt-1 h-[40px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[13px]"
                  >
                    <option value="ai_adaptive">AI Adaptive Follow-Up</option>
                    <option value="custom_questions">Custom Rubric Questions</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-mono text-xs text-[var(--muted)]">Minutes</label>
                    <input
                      type="number"
                      min={3}
                      max={120}
                      value={maxMinutes}
                      onChange={(e) => setMaxMinutes(Number(e.target.value))}
                      className="mt-1 h-[40px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 font-mono text-[13px]"
                    />
                  </div>
                  <div>
                    <QuestionCount value={maxQuestions} onChange={setMaxQuestions} />
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-mono text-xs text-[var(--muted)]">
                  Custom Rubric Questions (one per line)
                </label>
                <textarea
                  rows={3}
                  value={customQuestions}
                  onChange={(e) => setCustomQuestions(e.target.value)}
                  placeholder="One prompt per line..."
                  className="mt-1 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-[12px]"
                />
              </div>

              <div>
                <label className="block font-mono text-xs text-[var(--muted)]">
                  Assessment &amp; Proctoring Rules
                </label>
                <textarea
                  rows={2}
                  value={assessmentRules}
                  onChange={(e) => setAssessmentRules(e.target.value)}
                  placeholder="Camera & Microphone Active&#10;Browser Focus & Anti-Tab Switch"
                  className="mt-1 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-[12px]"
                />
              </div>

              <InterviewTools
                codingOnly={codingOnly}
                onCodingOnly={setCodingOnly}
                compiler={terminalRequired || Boolean(leetcodeProblem)}
                written={wordEditorRequired}
                hasTasks={Boolean(leetcodeProblem)}
                languages={compilerLangs}
                onLanguages={setCompilerLangs}
                onWritten={setWordEditorRequired}
                onCompiler={(enabled) => {
                  setTerminalRequired(enabled);
                  if (!enabled) setLeetcodeProblem('');
                }}
              />

              <div className="grid grid-cols-2 gap-2.5 rounded-[10px] border border-[var(--border)] bg-[var(--bg)] p-3.5 text-[13px] sm:grid-cols-3">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={showTimer}
                    onChange={(e) => setShowTimer(e.target.checked)}
                  />
                  Live Timer
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={autoSubmitTimer}
                    onChange={(e) => setAutoSubmitTimer(e.target.checked)}
                  />
                  Auto-Submit
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={dsaBlindMode}
                    onChange={(e) => setDsaBlindMode(e.target.checked)}
                  />
                  Blind Judge
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-mono text-xs text-[var(--muted)]">
                    Primary Coding Problem / Custom ID
                  </label>
                  <select
                    disabled={!terminalRequired && !leetcodeProblem}
                    value={leetcodeProblem.split(',')[0] || ''}
                    onChange={(e) => setLeetcodeProblem(e.target.value)}
                    className="mt-1 h-[40px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[13px]"
                  >
                    <option value="">No coding task</option>
                    {orgProblems.length > 0 && (
                      <optgroup label="Org Custom Problems">
                        {orgProblems.map((cp) => (
                          <option key={cp.id} value={cp.id}>
                            {cp.title} ({cp.difficulty} · Custom)
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <optgroup label="LeetCode Benchmark Catalog">
                      {problems.map((p) => (
                        <option key={p.id} value={String(p.id)}>
                          #{p.frontend_id || p.id} · {p.title} ({p.difficulty})
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block font-mono text-xs text-[var(--muted)]">Mode</label>
                    <select
                      value={dsaQuestionMode}
                      onChange={(e) => setDsaQuestionMode(e.target.value as 'solve' | 'fix_bug')}
                      className="mt-1 h-[40px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-2 text-[12px]"
                    >
                      <option value="solve">Solve</option>
                      <option value="fix_bug">Fix Bug</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-mono text-xs text-[var(--muted)]">Time ms</label>
                    <input
                      type="number"
                      min={200}
                      max={15000}
                      value={dsaTimeLimit}
                      onChange={(e) => setDsaTimeLimit(Number(e.target.value))}
                      className="mt-1 h-[40px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-2 font-mono text-[12px]"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-xs text-[var(--muted)]">Mem MB</label>
                    <input
                      type="number"
                      min={16}
                      max={1024}
                      value={dsaMemLimit}
                      onChange={(e) => setDsaMemLimit(Number(e.target.value))}
                      className="mt-1 h-[40px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-2 font-mono text-[12px]"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-[10px] border border-[var(--border)] bg-[var(--bg)] p-3.5">
                <div>
                  <label className="block font-mono text-xs text-[var(--muted)]">
                    Selected Cutoff (%)
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={99}
                    value={selectedCutoff}
                    onChange={(e) => setSelectedCutoff(Number(e.target.value))}
                    className="mt-1 h-[38px] w-full rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-3 font-mono text-[14px]"
                  />
                </div>
                <div>
                  <label className="block font-mono text-xs text-[var(--muted)]">
                    Borderline Cutoff (%)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={95}
                    value={borderlineCutoff}
                    onChange={(e) => setBorderlineCutoff(Number(e.target.value))}
                    className="mt-1 h-[38px] w-full rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-3 font-mono text-[14px]"
                  />
                </div>
              </div>

              <button type="submit" disabled={saving} className="r1-btn-primary">
                {saving ? 'Saving...' : 'Save rubric configuration'}
              </button>
              <PrivacyLink />
            </MagicBentoPanel>

            {/* Right 5: Resume Parser + Invite + Batch Dispatch */}
            <div className="space-y-6 xl:col-span-5">
              {/* Drag/Drop Resume Parser */}
              <MagicBentoPanel bodyClassName="p-5" radius={12}>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="inline-flex items-center gap-2 font-sans text-[16px] font-semibold text-[var(--text)]">
                    <FileUp className="h-4 w-4 text-[var(--accent)]" />
                    Resume Auto-Fill (PDF / DOCX / TXT)
                  </h2>
                  {parsedSkills.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setParsedSkills([]);
                        setParsedExp('');
                        setCandResumeText('');
                      }}
                      className="font-mono text-xs text-[var(--muted)]"
                    >
                      <X className="inline h-3 w-3" /> Clear
                    </button>
                  )}
                </div>

                <label className="mt-3 flex cursor-pointer flex-col items-center justify-center rounded-[10px] border border-dashed border-[var(--border-strong)] bg-[var(--bg)] p-4 text-center hover:border-[var(--accent)]">
                  <input
                    type="file"
                    accept=".pdf,.docx,.txt,application/pdf,text/plain"
                    onChange={(e) => handleResumeUpload(e.target.files?.[0])}
                    className="sr-only"
                  />
                  <span className="font-mono text-[12px] text-[var(--text)]">
                    {parsingResume
                      ? 'Extracting skills & contact info...'
                      : 'Click to upload resume to auto-fill invite'}
                  </span>
                  <span className="mt-0.5 font-mono text-xs text-[var(--muted)]">
                    Auto-detects Name, Email, Experience &amp; Key Skills
                  </span>
                </label>

                {parsedSkills.length > 0 && (
                  <div className="mt-3 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3">
                    <p className="font-mono text-xs text-[var(--accent)]">
                      {parsedExp} · {parsedSkills.length} skills extracted
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {parsedSkills.slice(0, 10).map((sk) => (
                        <span
                          key={sk}
                          className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 font-mono text-xs"
                        >
                          {sk}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                <PrivacyLink />
              </MagicBentoPanel>

              <MagicBentoPanel
                as="form"
                onSubmit={handleInviteCandidate}
                bodyClassName="space-y-3.5 p-6"
                radius={12}
              >
                <h2 className="font-sans text-[17px] font-semibold text-[var(--text)]">
                  Invite a candidate
                </h2>
                {job?.hiring_closed ? (
                  <p className="text-sm">
                    Hiring is paused.{' '}
                    <Link to="/app/interviews" className="underline">
                      Reopen this role in Interviews
                    </Link>{' '}
                    to invite candidates.
                  </p>
                ) : (
                  <p className="text-sm text-[var(--muted)]">
                    Enter an email address or a WhatsApp number. Each candidate gets a personal
                    link.
                  </p>
                )}
                <fieldset
                  disabled={!!job?.hiring_closed || inviting}
                  className="min-w-0 space-y-3.5 disabled:opacity-60"
                >
                  <div>
                    <label
                      htmlFor="invite-name"
                      className="block font-mono text-xs text-[var(--muted)]"
                    >
                      Candidate name
                    </label>
                    <input
                      id="invite-name"
                      type="text"
                      value={candName}
                      onChange={(e) => setCandName(e.target.value)}
                      placeholder="Rohan Mehta"
                      className="mt-1 h-[38px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[14px]"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="invite-email"
                        className="block font-mono text-xs text-[var(--muted)]"
                      >
                        Email
                      </label>
                      <input
                        id="invite-email"
                        type="email"
                        value={candEmail}
                        onChange={(e) => setCandEmail(e.target.value)}
                        placeholder="rohan@example.com"
                        className="mt-1 h-[38px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[13px]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="invite-phone"
                        className="block font-mono text-xs text-[var(--muted)]"
                      >
                        WhatsApp / Phone
                      </label>
                      <input
                        id="invite-phone"
                        type="tel"
                        value={candPhone}
                        onChange={(e) => setCandPhone(e.target.value)}
                        placeholder="+919876543210"
                        className="mt-1 h-[38px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[13px]"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="invite-expiry"
                      className="block font-mono text-xs text-[var(--muted)]"
                    >
                      Link expires after
                    </label>
                    <select
                      id="invite-expiry"
                      value={linkExpiryMins}
                      onChange={(e) => setLinkExpiryMins(Number(e.target.value))}
                      className="mt-1 h-[38px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 font-mono text-[12px]"
                    >
                      <option value={60}>1 hour</option>
                      <option value={1440}>24 hours</option>
                      <option value={4320}>3 days</option>
                      <option value={10080}>7 days</option>
                    </select>
                  </div>

                  <textarea
                    rows={2}
                    aria-label="Candidate resume summary or notes"
                    value={candResumeText}
                    onChange={(e) => setCandResumeText(e.target.value)}
                    placeholder="Optional candidate resume summary or notes..."
                    className="w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-2.5 text-[12px]"
                  />

                  <label className="flex items-center gap-2 text-[13px] text-[var(--muted)]">
                    <input
                      type="checkbox"
                      checked={sendEmail}
                      onChange={(e) => setSendEmail(e.target.checked)}
                    />
                    Send the invitation automatically
                  </label>

                  <button type="submit" disabled={inviting} className="r1-btn-primary w-full">
                    <Send className="h-4 w-4" />
                    {inviting ? 'Generating invite...' : 'Generate interview link'}
                  </button>
                </fieldset>

                {generatedLink && (
                  <div className="rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3">
                    <p className="font-mono text-xs text-[var(--muted)]">Interview link</p>
                    <p className="mt-1 overflow-x-auto whitespace-nowrap select-all font-mono text-[12px] text-[var(--text)]">
                      {generatedLink}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(generatedLink);
                            setCopiedLink(true);
                            setTimeout(() => setCopiedLink(false), 2000);
                          } catch {
                            setError('Select the invitation link and copy it manually.');
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 font-mono text-xs"
                      >
                        {copiedLink ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        {copiedLink ? 'Copied' : 'Copy link'}
                      </button>
                      <a
                        href={generatedLink}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 font-mono text-xs text-[var(--text)] no-underline"
                      >
                        Open portal
                      </a>
                      {generatedWaUrl && (
                        <a
                          href={generatedWaUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-[6px] border px-2.5 py-1 font-mono text-xs no-underline"
                          style={{
                            color: 'var(--status-green-text)',
                            borderColor: 'var(--status-green-text)',
                          }}
                        >
                          <MessageSquare className="h-3 w-3" /> WhatsApp Web
                        </a>
                      )}
                    </div>
                  </div>
                )}
                <PrivacyLink />
              </MagicBentoPanel>

              <MagicBentoPanel
                as="form"
                onSubmit={handleBatchDispatch}
                bodyClassName="space-y-3 p-6"
                radius={12}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-[var(--accent)]" />
                    <h2 className="font-sans text-[16px] font-semibold text-[var(--text)]">
                      Invite multiple candidates
                    </h2>
                  </div>
                  <select
                    aria-label="Send invitations by"
                    disabled={!!job?.hiring_closed}
                    value={batchChannel}
                    onChange={(e) =>
                      setBatchChannel(e.target.value as 'both' | 'email' | 'whatsapp')
                    }
                    className="h-[30px] rounded border border-[var(--border)] bg-[var(--bg)] px-2 font-mono text-xs"
                  >
                    <option value="both">Email + WhatsApp</option>
                    <option value="email">Email only</option>
                    <option value="whatsapp">WhatsApp only</option>
                  </select>
                </div>
                <label className="block text-sm" htmlFor="batch-lines">
                  Enter one candidate per line
                </label>
                <textarea
                  id="batch-lines"
                  disabled={!!job?.hiring_closed}
                  rows={3}
                  value={batchLines}
                  onChange={(e) => setBatchLines(e.target.value)}
                  placeholder={'Alex Kim, alex@domain.com, +919876543210\njordan@domain.com'}
                  className="w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-[12px]"
                />
                <button
                  type="submit"
                  disabled={batchBusy || !!job?.hiring_closed}
                  className="r1-btn-secondary w-full text-[13px]"
                >
                  {batchBusy ? 'Sending…' : 'Send invitations'}
                </button>

                {batchResults.length > 0 && (
                  <div className="space-y-1.5 border-t border-[var(--border)] pt-2 font-mono text-xs">
                    {batchResults.map((r, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-2">
                        <span className="truncate">{r.candidate_name || r.email || r.phone}</span>
                        <div className="flex gap-2">
                          {r.whatsappUrl && (
                            <a
                              href={r.whatsappUrl}
                              target="_blank"
                              rel="noreferrer"
                              style={{ color: 'var(--status-green-text)' }}
                            >
                              WhatsApp
                            </a>
                          )}
                          {r.token && (
                            <button
                              type="button"
                              onClick={() =>
                                navigator.clipboard?.writeText(
                                  `${window.location.origin}/interview/${encodeURIComponent(r.token || '')}`,
                                )
                              }
                              className="underline"
                            >
                              Copy URL
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <PrivacyLink />
              </MagicBentoPanel>
            </div>
          </div>
        </div>
      )}

      {showShareModal && job && !job.hiring_closed && (
        <ShareJobModal
          job={job}
          onClose={() => setShowShareModal(false)}
          onDispatched={refreshData}
        />
      )}

      {showPreviewModal && job && (
        <QuestionPreviewModal job={job} onClose={() => setShowPreviewModal(false)} />
      )}
    </RecruiterShell>
  );
}
