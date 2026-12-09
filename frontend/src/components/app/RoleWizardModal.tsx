import { ModalDialog } from '@/components/ModalDialog';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { CloudDownload, Code2, Eye, Plus, Search, Sparkles, X } from 'lucide-react';
import Stepper, { Step } from '@/components/reactbits/Stepper';
import {
  COMPILER_LANGUAGE_OPTIONS,
  EXPERIENCE_OPTIONS,
  getDefaultsForRole,
  PURPOSE_OPTIONS,
  QUALIFICATION_TAGS,
  ROLE_CATEGORIES,
  ROLE_PRESETS,
  STANDARD_ASSESSMENT_RULES,
} from '@/data/roleCatalog';
import { apiFetch } from '@/lib/api';
import type {
  JobRecord,
  LeetCodeSummary,
  OrgCustomProblem,
  PlannedQuestionItem,
} from '@/types/app';

interface RoleWizardModalProps {
  open: boolean;
  editingJob?: JobRecord | null;
  initialPreset?: { title: string; category: string } | null;
  onClose: () => void;
  onSaved: (job: JobRecord) => void;
}

const STEP_LABELS = [
  '1. Purpose',
  '2. Qualifications',
  '3. Role & Skills',
  '4. Rules',
  '5. Tools & Compiler',
  '6. Questions & DSA',
  '7. Launch',
] as const;

const DURATION_PRESETS = [5, 10, 15, 20, 30, 45, 60];

interface CatalogBankQ {
  id: string;
  domain?: string;
  category?: string;
  skill?: string;
  question: string;
}

export function RoleWizardModal({
  open,
  editingJob = null,
  initialPreset = null,
  onClose,
  onSaved,
}: RoleWizardModalProps) {
  const [step, setStep] = useState(1);

  // Step 1: Purpose & Duration & Timer
  const [purpose, setPurpose] = useState('job');
  const [maxMinutes, setMaxMinutes] = useState(15);
  const [showTimer, setShowTimer] = useState(true);
  const [autoSubmitTimer, setAutoSubmitTimer] = useState(true);

  // Step 2: Qualifications & Experience
  const [qualifications, setQualifications] = useState(
    'B.Tech / B.E (CS / IT), BCA / MCA or equivalent practical experience',
  );
  const [experienceRequired, setExperienceRequired] = useState('1-3 Yrs');

  // Step 3: Category, Role, Skills, JD
  const [category, setCategory] = useState('Software & Tech');
  const [roleSearch, setRoleSearch] = useState('');
  const [title, setTitle] = useState('');
  const [skills, setSkills] = useState('');
  const [jdText, setJdText] = useState('');

  // Step 4: Assessment Rules
  const [selectedRuleKeys, setSelectedRuleKeys] = useState<string[]>([
    'Camera',
    'Focus',
    'Objective',
    'DPDP',
    'Code',
  ]);
  const [customRules, setCustomRules] = useState('');

  // Step 5: Tools & Compiler
  const [terminalRequired, setTerminalRequired] = useState(true);
  const [wordEditorRequired, setWordEditorRequired] = useState(false);
  const [resumeRequired, setResumeRequired] = useState(true);
  const [compilerLangs, setCompilerLangs] = useState<string[]>(['javascript', 'python', 'sql']);

  // Step 6: Questions & Coding/DSA
  const [questionMode, setQuestionMode] = useState<'ai_adaptive' | 'custom_questions'>('ai_adaptive');
  const [customQuestions, setCustomQuestions] = useState('');
  const [qBankCatalog, setQBankCatalog] = useState<CatalogBankQ[]>([]);
  const [orgCustomQs, setOrgCustomQs] = useState<CatalogBankQ[]>([]);
  const [qBankFilter, setQBankFilter] = useState('');

  const [dsaEnabled, setDsaEnabled] = useState(false);
  const [dsaMode, setDsaMode] = useState<'solve' | 'fix_bug'>('solve');
  const [dsaTimeLimit, setDsaTimeLimit] = useState(2000);
  const [dsaMemLimit, setDsaMemLimit] = useState(256);
  const [dsaBlindMode, setDsaBlindMode] = useState(true);
  const [selectedProblemIds, setSelectedProblemIds] = useState<string[]>([]);
  const [problems, setProblems] = useState<LeetCodeSummary[]>([]);
  const [orgProblems, setOrgProblems] = useState<OrgCustomProblem[]>([]);
  const [lcSearch, setLcSearch] = useState('');
  const [lcDiff, setLcDiff] = useState('');
  const [syncingLc, setSyncingLc] = useState(false);

  // Step 7: Review & Launch
  const [maxQuestions, setMaxQuestions] = useState(6);
  const [previewQs, setPreviewQs] = useState<PlannedQuestionItem[]>([]);
  const [loadingPreview, setLoadingPreview] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Hydrate initial state on open
  useEffect(() => {
    if (!open) return;
    setStep(1);
    setError('');
    setPreviewQs([]);

    if (editingJob) {
      setPurpose(editingJob.purpose || 'job');
      setMaxMinutes(editingJob.max_minutes || 15);
      setShowTimer(editingJob.show_timer !== 0);
      setAutoSubmitTimer(editingJob.auto_submit_timer !== 0);
      setQualifications(
        editingJob.qualifications || 'Bachelor degree in Engineering / CS or equivalent practical experience',
      );
      setExperienceRequired(editingJob.experience_required || '1-3 Yrs');
      setCategory(editingJob.category || 'Software & Tech');
      setTitle(editingJob.title || '');
      setSkills(editingJob.skills || '');
      setJdText(editingJob.jd_text || '');

      const rulesStr = editingJob.assessment_rules || '';
      const matched = STANDARD_ASSESSMENT_RULES.filter((r) => rulesStr.includes(r.key)).map((r) => r.key);
      setSelectedRuleKeys(matched.length > 0 ? matched : ['Camera', 'Focus', 'Objective', 'DPDP']);
      const extraLines = rulesStr
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l && !STANDARD_ASSESSMENT_RULES.some((r) => l.includes(r.key)));
      setCustomRules(extraLines.join('\n'));

      setTerminalRequired(Boolean(editingJob.terminal_required));
      setWordEditorRequired(Boolean(editingJob.word_editor_required));
      setResumeRequired(editingJob.resume_required !== 0);
      setCompilerLangs(
        (editingJob.compiler_languages || 'javascript,python,sql')
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean),
      );

      setQuestionMode(editingJob.question_mode === 'custom_questions' ? 'custom_questions' : 'ai_adaptive');
      setCustomQuestions(editingJob.custom_questions || '');
      const ids = (editingJob.leetcode_problem || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      setDsaEnabled(ids.length > 0);
      setSelectedProblemIds(ids);
      setDsaMode(editingJob.dsa_question_mode === 'fix_bug' ? 'fix_bug' : 'solve');
      setDsaTimeLimit(editingJob.dsa_time_limit_ms || 2000);
      setDsaMemLimit(editingJob.dsa_memory_limit_mb || 256);
      setDsaBlindMode(editingJob.dsa_blind_mode !== 0);
      setMaxQuestions(editingJob.max_questions || 6);
    } else if (initialPreset) {
      const defaults = getDefaultsForRole(initialPreset.title, initialPreset.category);
      setPurpose('job');
      setCategory(initialPreset.category || 'Software & Tech');
      setTitle(initialPreset.title);
      setSkills(defaults.skills);
      setJdText(defaults.jd);
      setTerminalRequired(Boolean(defaults.tools?.terminal));
      setWordEditorRequired(Boolean(defaults.tools?.word));
      setResumeRequired(defaults.tools?.resume !== 0);
      if (defaults.langs) {
        setCompilerLangs(defaults.langs.split(',').filter(Boolean));
      }
      setDsaEnabled(Boolean(defaults.dsa));
      setSelectedProblemIds(defaults.dsa ? ['1'] : []);
      setMaxMinutes(defaults.dsa ? 30 : 20);
      setMaxQuestions(6);
    } else {
      setPurpose('job');
      setMaxMinutes(20);
      setShowTimer(true);
      setAutoSubmitTimer(true);
      setQualifications('B.Tech / B.E (CS / IT), BCA / MCA or equivalent');
      setExperienceRequired('1-3 Yrs');
      setCategory('Software & Tech');
      setTitle('');
      setSkills('');
      setJdText('');
      setSelectedRuleKeys(['Camera', 'Focus', 'Objective', 'DPDP', 'Code']);
      setCustomRules('');
      setTerminalRequired(true);
      setWordEditorRequired(false);
      setResumeRequired(true);
      setCompilerLangs(['javascript', 'python', 'sql']);
      setQuestionMode('ai_adaptive');
      setCustomQuestions('');
      setDsaEnabled(false);
      setSelectedProblemIds([]);
      setMaxQuestions(6);
    }
  }, [open, editingJob, initialPreset]);

  // Fetch LeetCode catalog, org custom problems, and QBank catalogs when open
  const loadCodingCatalog = (q = lcSearch, diff = lcDiff) => {
    const params = new URLSearchParams({ limit: '50' });
    if (q.trim()) params.set('search', q.trim());
    if (diff) params.set('difficulty', diff);
    apiFetch<{ problems?: LeetCodeSummary[]; items?: LeetCodeSummary[] }>(
      `/api/leetcode/problems?${params.toString()}`,
      { skipAuth: true },
    )
      .then((res) => setProblems(res.problems || res.items || []))
      .catch(() => {});
  };

  useEffect(() => {
    if (!open) return;
    loadCodingCatalog('', '');
    apiFetch<{ problems?: OrgCustomProblem[] }>('/org/problems')
      .then((res) => setOrgProblems(res.problems || []))
      .catch(() => {});
    apiFetch<{ questions?: CatalogBankQ[] }>('/question-bank/catalog', { skipAuth: true })
      .then((res) => setQBankCatalog(res.questions || []))
      .catch(() => {});
    apiFetch<{ questions?: CatalogBankQ[] }>('/question-bank/custom')
      .then((res) => setOrgCustomQs(res.questions || []))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const roleCatalogMatches = useMemo(() => {
    const q = roleSearch.trim().toLowerCase();
    const out: Array<{ role: string; category: string }> = [];
    for (const grp of ROLE_CATEGORIES) {
      if (category && grp.category !== category && !q) continue;
      for (const role of grp.roles) {
        if (!q || role.toLowerCase().includes(q) || grp.category.toLowerCase().includes(q)) {
          out.push({ role, category: grp.category });
        }
      }
    }
    return out;
  }, [category, roleSearch]);

  if (!open) return null;

  const applyCatalogRole = (roleTitle: string, roleCat: string) => {
    const spec = getDefaultsForRole(roleTitle, roleCat);
    setCategory(roleCat);
    setTitle(roleTitle);
    setSkills(spec.skills);
    setJdText(spec.jd);
    if (spec.tools) {
      setTerminalRequired(Boolean(spec.tools.terminal));
      setWordEditorRequired(Boolean(spec.tools.word));
      setResumeRequired(Boolean(spec.tools.resume));
    }
    if (spec.langs) {
      setCompilerLangs(spec.langs.split(',').filter(Boolean));
    }
    if (spec.dsa) {
      setDsaEnabled(true);
      if (selectedProblemIds.length === 0) setSelectedProblemIds(['1']);
    }
  };

  const applyQuickPreset = (presetKey: string) => {
    const p = ROLE_PRESETS[presetKey];
    if (!p) return;
    setTitle(p.title);
    setSkills(p.skills);
    setJdText(p.jd);
  };

  const toggleQualTag = (tag: string) => {
    const parts = qualifications
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const exists = parts.some((p) => p.toLowerCase() === tag.toLowerCase());
    const next = exists
      ? parts.filter((p) => p.toLowerCase() !== tag.toLowerCase())
      : [...parts, tag];
    setQualifications(next.join(', '));
  };

  const appendPromptToCustom = (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed) return;
    setCustomQuestions((prev) => (prev.trim() ? `${prev.trim()}\n${trimmed}` : trimmed));
  };

  const handleSyncLeetCode = async () => {
    setSyncingLc(true);
    try {
      await apiFetch('/api/leetcode/sync', { method: 'POST', body: JSON.stringify({ limit: 4200 }) });
      loadCodingCatalog();
    } finally {
      setSyncingLc(false);
    }
  };

  const runPreview = async () => {
    setLoadingPreview(true);
    try {
      const res = await apiFetch<{ questions?: PlannedQuestionItem[] }>('/api/questions/preview', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({
          role: title || 'Technical Role',
          category,
          skills,
          leetcode: dsaEnabled ? selectedProblemIds.join(',') : '',
          max_questions: maxQuestions,
          custom_questions: customQuestions,
        }),
      });
      setPreviewQs(res.questions || []);
    } catch {
      setPreviewQs([]);
    } finally {
      setLoadingPreview(false);
    }
  };

  const goToStep = (nextStep: number) => {
    setStep(nextStep);
    if (nextStep === 7 && previewQs.length === 0) {
      runPreview();
    }
  };

  const submitWizard = async () => {
    if (!title.trim() || !jdText.trim()) {
      setError('Role Title and Job Description are required (Step 3).');
      setStep(3);
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const ruleLines: string[] = STANDARD_ASSESSMENT_RULES.filter((r) =>
        selectedRuleKeys.includes(r.key),
      ).map((r) => r.text);
      if (customRules.trim()) ruleLines.push(customRules.trim());

      const finalLevel =
        experienceRequired === '5+ Yrs'
          ? 'senior'
          : experienceRequired === '3-5 Yrs'
            ? 'mid'
            : 'junior';

      const payload = {
        title: title.trim(),
        jd_text: jdText.trim(),
        skills: skills.trim() || undefined,
        qualifications: qualifications.trim(),
        purpose,
        experience_required: experienceRequired,
        assessment_rules: ruleLines.join('\n'),
        interview_type: terminalRequired ? 'coding' : wordEditorRequired ? 'written' : 'technical',
        question_mode:
          questionMode === 'custom_questions' && customQuestions.trim()
            ? 'custom_questions'
            : 'ai_adaptive',
        custom_questions: customQuestions.trim(),
        terminal_required: terminalRequired || dsaEnabled ? 1 : 0,
        word_editor_required: wordEditorRequired ? 1 : 0,
        resume_required: resumeRequired ? 1 : 0,
        leetcode_problem: dsaEnabled ? selectedProblemIds.join(',') : '',
        compiler_languages: compilerLangs.join(',') || 'javascript,python,sql',
        dsa_time_limit_ms: dsaTimeLimit,
        dsa_memory_limit_mb: dsaMemLimit,
        dsa_question_mode: dsaMode,
        dsa_questions_count: Math.max(1, selectedProblemIds.length),
        dsa_blind_mode: dsaBlindMode ? 1 : 0,
        level: finalLevel,
        max_minutes: maxMinutes,
        max_questions: maxQuestions,
        category,
        show_timer: showTimer ? 1 : 0,
        auto_submit_timer: autoSubmitTimer ? 1 : 0,
      };

      const res = editingJob
        ? await apiFetch<JobRecord>(`/jobs/${encodeURIComponent(editingJob.id)}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          })
        : await apiFetch<{ job?: JobRecord }>('/jobs', {
            method: 'POST',
            body: JSON.stringify(payload),
          });

      const savedJob =
        'job' in res && res.job ? res.job : (res as JobRecord);
      if (!savedJob?.id) throw new Error('The role could not be opened. Check your interviews before trying again.');
      onClose();
      onSaved(savedJob);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save role screen.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinalSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (step < 7) {
      goToStep(step + 1);
      return;
    }
    await submitWizard();
  };

  return (
    <ModalDialog
      onCloseRequest={onClose}
      aria-label="Interview setup"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4"
    >
      <div className="flex max-h-[92vh] w-full max-w-[960px] flex-col overflow-hidden rounded-[16px] border border-[var(--border-strong)] bg-[var(--surface)]">
        {/* Top Modal Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] bg-[var(--bg)] px-5 py-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--accent)]">
              {editingJob ? `Editing Role · ${editingJob.title}` : '7-Step Screening Setup Wizard'}
            </p>
            <h2 className="mt-1 font-display text-[26px] leading-none text-[var(--text)]">
              {STEP_LABELS[step - 1]}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close role wizard"
            className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div
            className="mx-5 mt-3 rounded-[8px] px-3.5 py-2.5 text-[13px]"
            style={{ color: 'var(--status-red-text)', backgroundColor: 'var(--status-red-bg)' }}
          >
            {error}
          </div>
        )}

        {/* Body with ReactBits Stepper */}
        <form
          onSubmit={handleFinalSubmit}
          className="flex min-h-0 flex-1 flex-col p-4 sm:p-5"
        >
          <Stepper
            step={step}
            onStepChange={goToStep}
            onFinalStepCompleted={submitWizard}
            orientation="vertical"
            scrollable
            frame={false}
            width="100%"
            radius={14}
            backButtonText="Back"
            nextButtonText="Next step"
            completeButtonText={
              submitting
                ? 'Saving...'
                : editingJob
                  ? 'Save Changes & Update'
                  : 'Launch Interview Role'
            }
            nextButtonProps={{ disabled: submitting }}
          >
            {/* STEP 1: PURPOSE & DURATION */}
            <Step title="Purpose" description={`${purpose} · ${maxMinutes}m`}>
              <div className="space-y-6">
                <div>
                  <p className="font-mono text-[11px] uppercase text-[var(--muted)]">
                    Hiring / Assessment Purpose
                  </p>
                  <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {PURPOSE_OPTIONS.map((opt) => {
                      const selected = purpose === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setPurpose(opt.key)}
                          className="rounded-[10px] border p-3.5 text-left transition-colors"
                          style={{
                            backgroundColor: selected ? 'var(--accent-tint)' : 'var(--bg)',
                            borderColor: selected ? 'var(--accent)' : 'var(--border)',
                          }}
                        >
                          <strong className="block text-[14px] text-[var(--text)]">{opt.label}</strong>
                          <span className="mt-1 block text-[12px] text-[var(--muted)]">{opt.desc}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="font-mono text-[11px] uppercase text-[var(--muted)]">
                    Target Screening Duration ({maxMinutes} min)
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {DURATION_PRESETS.map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => setMaxMinutes(mins)}
                        className="rounded-[8px] border px-3 py-1.5 font-mono text-[12px]"
                        style={{
                          backgroundColor: maxMinutes === mins ? 'var(--accent)' : 'var(--bg)',
                          borderColor: maxMinutes === mins ? 'var(--accent)' : 'var(--border)',
                          color: maxMinutes === mins ? '#ffffff' : 'var(--text)',
                        }}
                      >
                        {mins} min
                      </button>
                    ))}
                    <input
                      type="number"
                      min={3}
                      max={120}
                      value={maxMinutes}
                      onChange={(e) => setMaxMinutes(Number(e.target.value) || 15)}
                      aria-label="Custom minutes"
                      className="h-[34px] w-20 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-2 font-mono text-[12px]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 rounded-[10px] border border-[var(--border)] bg-[var(--bg)] p-4 sm:grid-cols-2">
                  <label className="flex items-center gap-2.5 text-[13px]">
                    <input
                      type="checkbox"
                      checked={showTimer}
                      onChange={(e) => setShowTimer(e.target.checked)}
                    />
                    Show live countdown timer to candidate
                  </label>
                  <label className="flex items-center gap-2.5 text-[13px]">
                    <input
                      type="checkbox"
                      checked={autoSubmitTimer}
                      onChange={(e) => setAutoSubmitTimer(e.target.checked)}
                    />
                    Auto-submit &amp; evaluate when timer expires
                  </label>
                </div>
              </div>
            </Step>

            {/* STEP 2: QUALIFICATIONS & EXPERIENCE */}
            <Step title="Qualifications" description={experienceRequired}>
              <div className="space-y-6">
                <div>
                  <p className="font-mono text-[11px] uppercase text-[var(--muted)]">
                    Experience Tier
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {EXPERIENCE_OPTIONS.map((exp) => (
                      <button
                        key={exp}
                        type="button"
                        onClick={() => setExperienceRequired(exp)}
                        className="rounded-[10px] border px-3 py-3 font-mono text-[13px] font-semibold"
                        style={{
                          backgroundColor:
                            experienceRequired === exp ? 'var(--accent-tint)' : 'var(--bg)',
                          borderColor:
                            experienceRequired === exp ? 'var(--accent)' : 'var(--border)',
                        }}
                      >
                        {exp}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="font-mono text-[11px] uppercase text-[var(--muted)]">
                    Preferred Qualifications (Click to toggle)
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {QUALIFICATION_TAGS.map((tag) => {
                      const active = qualifications.toLowerCase().includes(tag.toLowerCase());
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleQualTag(tag)}
                          className="rounded-full border px-3 py-1 font-mono text-[12px]"
                          style={{
                            backgroundColor: active ? 'var(--accent-tint)' : 'var(--bg)',
                            borderColor: active ? 'var(--accent)' : 'var(--border)',
                          }}
                        >
                          {tag}
                        </button>
                      );
                    })}
                  </div>
                  <textarea
                    rows={2}
                    value={qualifications}
                    onChange={(e) => setQualifications(e.target.value)}
                    className="mt-3 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3 text-[13px]"
                  />
                </div>
              </div>
            </Step>

            {/* STEP 3: CATEGORY, ROLE LIBRARY, SKILLS & JD */}
            <Step title="Role & Skills" description={title.trim() ? title.trim() : category}>
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[11px] uppercase text-[var(--muted)]">Presets:</span>
                  {Object.entries(ROLE_PRESETS).map(([key, preset]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => applyQuickPreset(key)}
                      className="rounded-[6px] border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 font-mono text-[11px] hover:border-[var(--accent)]"
                    >
                      <Sparkles className="mr-1 inline h-3 w-3 text-[var(--accent)]" />
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block font-mono text-[11px] uppercase text-[var(--muted)]">
                      Industry Category (11 Categories)
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="mt-1 h-[40px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[13px]"
                    >
                      {ROLE_CATEGORIES.map((grp) => (
                        <option key={grp.category} value={grp.category}>
                          {grp.category} ({grp.roles.length})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-mono text-[11px] uppercase text-[var(--muted)]">
                      Search 100+ Role Library
                    </label>
                    <div className="relative mt-1">
                      <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]" />
                      <input
                        type="search"
                        value={roleSearch}
                        onChange={(e) => setRoleSearch(e.target.value)}
                        placeholder="Filter role (Python, Nurse, CA, Sales...)"
                        className="h-[40px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] pr-3 pl-8 text-[13px]"
                      />
                    </div>
                  </div>
                </div>

                <div className="max-h-[120px] overflow-y-auto rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-2.5">
                  <div className="flex flex-wrap gap-1.5">
                    {roleCatalogMatches.slice(0, 36).map((item) => (
                      <button
                        key={`${item.category}-${item.role}`}
                        type="button"
                        onClick={() => applyCatalogRole(item.role, item.category)}
                        className="rounded-full border px-2.5 py-1 font-mono text-[11px]"
                        style={{
                          backgroundColor:
                            title === item.role ? 'var(--accent)' : 'var(--surface)',
                          borderColor: title === item.role ? 'var(--accent)' : 'var(--border)',
                          color: title === item.role ? '#ffffff' : 'var(--text)',
                        }}
                      >
                        {item.role}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block font-mono text-[11px] uppercase text-[var(--muted)]">
                    Role Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Senior Backend Engineer"
                    className="mt-1 h-[40px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[14px]"
                  />
                </div>

                <div>
                  <label className="block font-mono text-[11px] uppercase text-[var(--muted)]">
                    Evaluated Skills (comma separated)
                  </label>
                  <input
                    type="text"
                    value={skills}
                    onChange={(e) => setSkills(e.target.value)}
                    placeholder="Node.js, PostgreSQL, Redis, System Design"
                    className="mt-1 h-[40px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[14px]"
                  />
                </div>

                <div>
                  <label className="block font-mono text-[11px] uppercase text-[var(--muted)]">
                    Job Description / Rubric Focus *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={jdText}
                    onChange={(e) => setJdText(e.target.value)}
                    placeholder="Describe technical responsibilities and depth expected..."
                    className="mt-1 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3 text-[14px]"
                  />
                </div>
              </div>
            </Step>

            {/* STEP 4: ASSESSMENT & PROCTORING RULES */}
            <Step title="Rules" description={`${selectedRuleKeys.length} active rules`}>
              <div className="space-y-4">
                <p className="text-[14px] text-[var(--muted)]">
                  Select integrity and evaluation rules displayed to candidates before joining.
                </p>
                <div className="space-y-2.5">
                  {STANDARD_ASSESSMENT_RULES.map((rule) => {
                    const checked = selectedRuleKeys.includes(rule.key);
                    return (
                      <label
                        key={rule.key}
                        className="flex items-center gap-3 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-[14px]"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedRuleKeys((prev) =>
                              checked ? prev.filter((k) => k !== rule.key) : [...prev, rule.key],
                            )
                          }
                        />
                        <span>{rule.text}</span>
                      </label>
                    );
                  })}
                </div>
                <div>
                  <label className="block font-mono text-[11px] uppercase text-[var(--muted)]">
                    Additional Custom Instructions / Rules
                  </label>
                  <textarea
                    rows={3}
                    value={customRules}
                    onChange={(e) => setCustomRules(e.target.value)}
                    placeholder="e.g. No external monitors or dual laptops permitted."
                    className="mt-1 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3 text-[13px]"
                  />
                </div>
              </div>
            </Step>

            {/* STEP 5: TOOLS & COMPILER */}
            <Step
              title="Tools & Compiler"
              description={terminalRequired || dsaEnabled ? `${compilerLangs.length} langs enabled` : 'Voice only'}
            >
              <div className="space-y-5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <label className="flex items-start gap-2.5 rounded-[10px] border border-[var(--border)] bg-[var(--bg)] p-4 text-[13px]">
                    <input
                      type="checkbox"
                      checked={terminalRequired}
                      onChange={(e) => setTerminalRequired(e.target.checked)}
                      className="mt-1"
                    />
                    <span>
                      <strong className="block text-[var(--text)]">Live Code Sandbox</strong>
                      <span className="text-[12px] text-[var(--muted)]">
                        Enable server-judged coding &amp; SQL compiler.
                      </span>
                    </span>
                  </label>
                  <label className="flex items-start gap-2.5 rounded-[10px] border border-[var(--border)] bg-[var(--bg)] p-4 text-[13px]">
                    <input
                      type="checkbox"
                      checked={wordEditorRequired}
                      onChange={(e) => setWordEditorRequired(e.target.checked)}
                      className="mt-1"
                    />
                    <span>
                      <strong className="block text-[var(--text)]">Written Scratchpad</strong>
                      <span className="text-[12px] text-[var(--muted)]">
                        Long-form architecture or essay workspace.
                      </span>
                    </span>
                  </label>
                  <label className="flex items-start gap-2.5 rounded-[10px] border border-[var(--border)] bg-[var(--bg)] p-4 text-[13px]">
                    <input
                      type="checkbox"
                      checked={resumeRequired}
                      onChange={(e) => setResumeRequired(e.target.checked)}
                      className="mt-1"
                    />
                    <span>
                      <strong className="block text-[var(--text)]">Resume Verification</strong>
                      <span className="text-[12px] text-[var(--muted)]">
                        Cross-examine resume claims live.
                      </span>
                    </span>
                  </label>
                </div>

                {(terminalRequired || dsaEnabled) && (
                  <div className="rounded-[10px] border border-[var(--border)] bg-[var(--bg)] p-4">
                    <p className="font-mono text-[11px] uppercase text-[var(--muted)]">
                      Allowed Compiler Languages
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-3">
                      {COMPILER_LANGUAGE_OPTIONS.map((lang) => {
                        const active = compilerLangs.includes(lang.id);
                        return (
                          <label key={lang.id} className="inline-flex items-center gap-1.5 text-[13px]">
                            <input
                              type="checkbox"
                              checked={active}
                              onChange={() =>
                                setCompilerLangs((prev) =>
                                  active ? prev.filter((l) => l !== lang.id) : [...prev, lang.id],
                                )
                              }
                            />
                            {lang.label}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </Step>

            {/* STEP 6: QUESTIONS & CODING / DSA */}
            <Step
              title="Questions & DSA"
              description={
                dsaEnabled
                  ? `${selectedProblemIds.length} DSA task(s)`
                  : questionMode === 'custom_questions'
                    ? 'Custom script'
                    : 'AI adaptive'
              }
            >
              <div className="space-y-5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setQuestionMode('ai_adaptive')}
                    className="rounded-[10px] border p-3.5 text-left"
                    style={{
                      backgroundColor:
                        questionMode === 'ai_adaptive' ? 'var(--accent-tint)' : 'var(--bg)',
                      borderColor:
                        questionMode === 'ai_adaptive' ? 'var(--accent)' : 'var(--border)',
                    }}
                  >
                    <strong className="block text-[14px]">AI Adaptive Screening</strong>
                    <span className="text-[12px] text-[var(--muted)]">
                      Dynamically generates follow-ups based on JD, resume &amp; responses.
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuestionMode('custom_questions')}
                    className="rounded-[10px] border p-3.5 text-left"
                    style={{
                      backgroundColor:
                        questionMode === 'custom_questions' ? 'var(--accent-tint)' : 'var(--bg)',
                      borderColor:
                        questionMode === 'custom_questions' ? 'var(--accent)' : 'var(--border)',
                    }}
                  >
                    <strong className="block text-[14px]">Custom Question Script</strong>
                    <span className="text-[12px] text-[var(--muted)]">
                      Ask your curated prompts from org bank or line-by-line script.
                    </span>
                  </button>
                </div>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="font-mono text-[11px] uppercase text-[var(--muted)]">
                      Required / Curated Interview Prompts (one per line)
                    </label>
                    <input
                      type="search"
                      value={qBankFilter}
                      onChange={(e) => setQBankFilter(e.target.value)}
                      placeholder="Filter catalog prompts to add..."
                      className="h-[30px] w-56 rounded-[6px] border border-[var(--border)] bg-[var(--bg)] px-2.5 text-[12px]"
                    />
                  </div>
                  <textarea
                    rows={3}
                    value={customQuestions}
                    onChange={(e) => setCustomQuestions(e.target.value)}
                    placeholder="1. Explain how idempotency works in payment webhooks..."
                    className="mt-1.5 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-[12px]"
                  />
                  <div className="mt-2 max-h-[120px] space-y-1.5 overflow-y-auto rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-2.5">
                    {[...orgCustomQs, ...qBankCatalog]
                      .filter(
                        (q) =>
                          !qBankFilter.trim() ||
                          q.question.toLowerCase().includes(qBankFilter.toLowerCase()) ||
                          (q.skill || '').toLowerCase().includes(qBankFilter.toLowerCase()),
                      )
                      .slice(0, 12)
                      .map((q) => (
                        <div
                          key={q.id}
                          className="flex items-center justify-between gap-2 rounded bg-[var(--surface)] px-2.5 py-1.5 text-[12px]"
                        >
                          <span className="truncate">
                            <strong className="font-mono text-[10px] text-[var(--accent)]">
                              {q.skill || q.domain || 'Bank'}
                            </strong>{' '}
                            {q.question}
                          </span>
                          <button
                            type="button"
                            onClick={() => appendPromptToCustom(q.question)}
                            className="shrink-0 rounded border border-[var(--border)] px-2 py-0.5 font-mono text-[10px]"
                          >
                            <Plus className="inline h-3 w-3" /> Add
                          </button>
                        </div>
                      ))}
                  </div>
                </div>

                {/* DSA / Coding Exercise Picker */}
                <div className="rounded-[10px] border border-[var(--border)] bg-[var(--bg)] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 text-[14px] font-semibold">
                      <input
                        type="checkbox"
                        checked={dsaEnabled}
                        onChange={(e) => setDsaEnabled(e.target.checked)}
                      />
                      <Code2 className="h-4 w-4 text-[var(--accent)]" />
                      Attach Live Server-Judged Coding Tasks
                    </label>
                    {dsaEnabled && (
                      <button
                        type="button"
                        onClick={handleSyncLeetCode}
                        disabled={syncingLc}
                        className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 font-mono text-[11px]"
                      >
                        <CloudDownload className="h-3.5 w-3.5" />
                        {syncingLc ? 'Syncing...' : 'Sync 4,000+ Problems'}
                      </button>
                    )}
                  </div>

                  {dsaEnabled && (
                    <div className="mt-4 space-y-3">
                      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                        <div>
                          <label className="block font-mono text-[10px] uppercase text-[var(--muted)]">
                            Task Mode
                          </label>
                          <select
                            value={dsaMode}
                            onChange={(e) => setDsaMode(e.target.value as 'solve' | 'fix_bug')}
                            className="mt-1 h-[34px] w-full rounded border border-[var(--border)] bg-[var(--surface)] px-2 text-[12px]"
                          >
                            <option value="solve">Solve from Scratch</option>
                            <option value="fix_bug">Debug / Fix Bug</option>
                          </select>
                        </div>
                        <div>
                          <label className="block font-mono text-[10px] uppercase text-[var(--muted)]">
                            Time Limit (ms)
                          </label>
                          <input
                            type="number"
                            min={200}
                            max={15000}
                            step={100}
                            value={dsaTimeLimit}
                            onChange={(e) => setDsaTimeLimit(Number(e.target.value))}
                            className="mt-1 h-[34px] w-full rounded border border-[var(--border)] bg-[var(--surface)] px-2 font-mono text-[12px]"
                          />
                        </div>
                        <div>
                          <label className="block font-mono text-[10px] uppercase text-[var(--muted)]">
                            Memory (MB)
                          </label>
                          <input
                            type="number"
                            min={16}
                            max={1024}
                            step={16}
                            value={dsaMemLimit}
                            onChange={(e) => setDsaMemLimit(Number(e.target.value))}
                            className="mt-1 h-[34px] w-full rounded border border-[var(--border)] bg-[var(--surface)] px-2 font-mono text-[12px]"
                          />
                        </div>
                        <label className="flex items-end gap-2 pb-1.5 text-[12px]">
                          <input
                            type="checkbox"
                            checked={dsaBlindMode}
                            onChange={(e) => setDsaBlindMode(e.target.checked)}
                          />
                          Blind hidden judge
                        </label>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <input
                          type="search"
                          value={lcSearch}
                          onChange={(e) => {
                            setLcSearch(e.target.value);
                            loadCodingCatalog(e.target.value, lcDiff);
                          }}
                          placeholder="Search problems (#146, Two Sum, DP)..."
                          className="h-[34px] flex-1 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-3 text-[12px]"
                        />
                        <select
                          value={lcDiff}
                          onChange={(e) => {
                            setLcDiff(e.target.value);
                            loadCodingCatalog(lcSearch, e.target.value);
                          }}
                          className="h-[34px] rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[12px]"
                        >
                          <option value="">All Difficulty</option>
                          <option value="Easy">Easy</option>
                          <option value="Medium">Medium</option>
                          <option value="Hard">Hard</option>
                        </select>
                      </div>

                      <div className="max-h-[150px] space-y-1 overflow-y-auto rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-2">
                        {orgProblems.map((cp) => {
                          const checked = selectedProblemIds.includes(cp.id);
                          return (
                            <label
                              key={cp.id}
                              className="flex items-center justify-between gap-2 rounded px-2 py-1 text-[12px] hover:bg-[var(--bg)]"
                            >
                              <span className="inline-flex items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setSelectedProblemIds((prev) =>
                                      checked ? prev.filter((x) => x !== cp.id) : [...prev, cp.id],
                                    )
                                  }
                                />
                                <strong>{cp.title}</strong>
                                <span className="font-mono text-[10px] text-[var(--accent)]">
                                  Org Custom
                                </span>
                              </span>
                              <span className="font-mono text-[11px] text-[var(--muted)]">
                                {cp.difficulty}
                              </span>
                            </label>
                          );
                        })}
                        {problems.map((p) => {
                          const sid = String(p.id);
                          const checked = selectedProblemIds.includes(sid);
                          return (
                            <label
                              key={sid}
                              className="flex items-center justify-between gap-2 rounded px-2 py-1 text-[12px] hover:bg-[var(--bg)]"
                            >
                              <span className="inline-flex items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setSelectedProblemIds((prev) =>
                                      checked ? prev.filter((x) => x !== sid) : [...prev, sid],
                                    )
                                  }
                                />
                                <span>
                                  #{p.frontend_id || sid} · {p.title}
                                </span>
                              </span>
                              <span className="font-mono text-[11px] text-[var(--muted)]">
                                {p.difficulty}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </Step>

            {/* STEP 7: REVIEW & LAUNCH */}
            <Step title="Launch" description={`${maxQuestions} Q · ${maxMinutes}m`}>
              <div className="space-y-5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block font-mono text-[11px] uppercase text-[var(--muted)]">
                      Total Interview Questions
                    </label>
                    <input
                      type="number"
                      min={2}
                      max={25}
                      value={maxQuestions}
                      onChange={(e) => setMaxQuestions(Number(e.target.value) || 6)}
                      className="mt-1 h-[40px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 font-mono text-[14px]"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[11px] uppercase text-[var(--muted)]">
                      Duration
                    </label>
                    <div className="mt-1 flex h-[40px] items-center rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 font-mono text-[13px]">
                      {maxMinutes} mins · {showTimer ? 'Timed' : 'Untimed'}
                    </div>
                  </div>
                </div>

                <div className="rounded-[10px] border border-[var(--border)] bg-[var(--bg)] p-4 text-[13px]">
                  <p className="font-mono text-[11px] uppercase text-[var(--accent)]">Summary</p>
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <span className="text-[var(--muted)]">Role:</span> <strong>{title || '—'}</strong>
                    </div>
                    <div>
                      <span className="text-[var(--muted)]">Category:</span> <strong>{category}</strong>
                    </div>
                    <div>
                      <span className="text-[var(--muted)]">Purpose:</span> <strong>{purpose}</strong>
                    </div>
                    <div>
                      <span className="text-[var(--muted)]">Experience:</span>{' '}
                      <strong>{experienceRequired}</strong>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-[var(--muted)]">Skills:</span> {skills || 'Auto-detected from JD'}
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-[var(--muted)]">Coding tasks:</span>{' '}
                      {dsaEnabled && selectedProblemIds.length > 0
                        ? `${selectedProblemIds.join(', ')} (${dsaMode}, ${dsaTimeLimit}ms)`
                        : 'Voice-only screening'}
                    </div>
                  </div>
                </div>

                <div className="rounded-[10px] border border-[var(--border)] bg-[var(--bg)] p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] uppercase text-[var(--muted)]">
                      AI Planned Questions Preview
                    </span>
                    <button
                      type="button"
                      onClick={runPreview}
                      disabled={loadingPreview}
                      className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 font-mono text-[11px]"
                    >
                      <Eye className="h-3 w-3" />
                      {loadingPreview ? 'Generating...' : 'Refresh Preview'}
                    </button>
                  </div>
                  <div className="mt-2.5 space-y-2 text-[13px]">
                    {previewQs.slice(0, 4).map((q, i) => (
                      <div key={i} className="rounded border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
                        <span className="font-mono text-[10px] text-[var(--accent)]">
                          Q{i + 1} · {q.skill || q.type || 'Core'}:
                        </span>{' '}
                        {q.question || q.text}
                      </div>
                    ))}
                    {previewQs.length === 0 && !loadingPreview && (
                      <p className="text-[12px] text-[var(--muted)]">
                        Click Refresh Preview to inspect planned questions for this role.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </Step>
          </Stepper>
        </form>
      </div>
    </ModalDialog>
  );
}
