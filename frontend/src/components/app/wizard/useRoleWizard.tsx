import { applyPlan } from './architect';
import { getStoredToken } from '@/lib/api';
import { suggestions } from '@/lib/devices';
import { questionCount } from '@/components/shared/QuestionCount';
import { compilerLanguages } from '@/data/roleCatalog';
import { useEffect, useState, type FormEvent } from 'react';
import { getDefaultsForRole, ROLE_PRESETS, STANDARD_ASSESSMENT_RULES } from '@/data/roleCatalog';
import { apiFetch } from '@/lib/api';
import type {
  JobRecord,
  LeetCodeSummary,
  OrgCustomProblem,
  PlannedQuestionItem,
} from '@/types/app';
import {
  type RoleWizardModalProps,
  type QuestionSource,
  type SelectedQuestionItem,
  type CatalogBankQ,
} from './types';

export function useRoleWizard({
  open,
  editingJob = null,
  initialPreset = null,
  onClose,
  onSaved,
  showCreatedSummary = true,
}: RoleWizardModalProps) {
  const [startPaused, setStartPaused] = useState(false);
  const [step, setStep] = useState(1);

  // Step 1: Purpose & Duration & Timer
  const [purpose, setPurpose] = useState('job');
  const [maxMinutes, setMaxMinutes] = useState(20);
  const [showTimer, setShowTimer] = useState(true);
  const [autoSubmitTimer, setAutoSubmitTimer] = useState(true);

  // Step 2: Qualifications & Experience
  const [qualifications, setQualifications] = useState(
    'B.Tech / B.E (CS / IT), BCA / MCA or equivalent practical experience',
  );
  const [experienceRequired, setExperienceRequired] = useState('1-3 Yrs');

  // Step 3: Category, Role, Skills, JD
  const [category, setCategory] = useState('Software & Tech');
  const fromTemplate = Boolean(initialPreset && !editingJob);
  const [roleDraft, setRoleDraft] = useState<{ title: string; category: string } | null>(null);
  const pickerCategory = roleDraft?.category ?? category;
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
  const [compilerLangs, setCompilerLangs] = useState<string[]>(['javascript', 'python', 'sql']);

  // Step 6: Questions & Coding/DSA (4 collapsible sections)
  const [questionMode, setQuestionMode] = useState<'ai_adaptive' | 'custom_questions'>(
    'ai_adaptive',
  );
  const [openQSection, setOpenQSection] = useState<QuestionSource | null>(null);
  const [selectedQuestions, setSelectedQuestions] = useState<SelectedQuestionItem[]>([]);
  const [newCustomDraft, setNewCustomDraft] = useState('');
  const [customQuestions, setCustomQuestions] = useState('');
  const [qBankCatalog, setQBankCatalog] = useState<CatalogBankQ[]>([]);
  const [orgCustomQs, setOrgCustomQs] = useState<CatalogBankQ[]>([]);
  const [topCompaniesList, setTopCompaniesList] = useState<string[]>([]);
  const [selectedCompanyFilter, setSelectedCompanyFilter] = useState('all');
  const [companySearch, setCompanySearch] = useState('');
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

  // Step 7 & 8: Final Questions & Review/Launch
  const [maxQuestions, setMaxQuestions] = useState(6);
  const [previewQs, setPreviewQs] = useState<PlannedQuestionItem[]>([]);
  const [loadingPreview, setLoadingPreview] = useState(false);

  const [createdJob, setCreatedJob] = useState<JobRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handle = getStoredToken();
  const draftKey =
    handle && suggestions(handle) && !editingJob && !initialPreset ? 'fh.draft.' + handle : null;
  const draft = {
    purpose,
    maxMinutes,
    showTimer,
    autoSubmitTimer,
    qualifications,
    experienceRequired,
    category,
    title,
    skills,
    jdText,
    selectedRuleKeys,
    customRules,
    terminalRequired,
    wordEditorRequired,
    compilerLangs,
    questionMode,
    selectedQuestions,
    customQuestions,
    dsaEnabled,
    selectedProblemIds,
    maxQuestions,
  };
  // Hydrate initial state on open
  useEffect(() => {
    if (!open) return;
    setStep(1);
    setStartPaused(false);
    setRoleDraft(null);
    setError('');
    setPreviewQs([]);

    if (editingJob) {
      setPurpose(editingJob.purpose || 'job');
      setMaxMinutes(editingJob.max_minutes || 15);
      setShowTimer(editingJob.show_timer !== 0);
      setAutoSubmitTimer(editingJob.auto_submit_timer !== 0);
      setQualifications(
        editingJob.qualifications ||
          'Bachelor degree in Engineering / CS or equivalent practical experience',
      );
      setExperienceRequired(editingJob.experience_required || '1-3 Yrs');
      setCategory(editingJob.category || 'Software & Tech');
      setTitle(editingJob.title || '');
      setSkills(editingJob.skills || '');
      setJdText(editingJob.jd_text || '');

      const rulesStr = editingJob.assessment_rules || '';
      const matched = STANDARD_ASSESSMENT_RULES.filter((r) => rulesStr.includes(r.key)).map(
        (r) => r.key,
      );
      setSelectedRuleKeys(matched.length > 0 ? matched : ['Camera', 'Focus', 'Objective', 'DPDP']);
      const extraLines = rulesStr
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l && !STANDARD_ASSESSMENT_RULES.some((r) => l.includes(r.key)));
      setCustomRules(extraLines.join('\n'));

      setTerminalRequired(Boolean(editingJob.terminal_required));
      setWordEditorRequired(Boolean(editingJob.word_editor_required));
      setCompilerLangs(compilerLanguages(editingJob.compiler_languages));

      setQuestionMode(
        editingJob.question_mode === 'custom_questions' ? 'custom_questions' : 'ai_adaptive',
      );
      setCustomQuestions(editingJob.custom_questions || '');
      const ids = (editingJob.leetcode_problem || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      setDsaEnabled(ids.length > 0);
      setSelectedProblemIds(ids);
      const parsedCustom: SelectedQuestionItem[] = (editingJob.custom_questions || '')
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((line, idx) => ({
          uid: `edit_q_${idx}_${line.slice(0, 12)}`,
          source: 'custom_bank' as const,
          sourceLabel: 'Custom Bank',
          text: line,
        }));
      const parsedDsa: SelectedQuestionItem[] = ids.map((pid) => ({
        uid: `lc_${pid}`,
        source: 'leetcode' as const,
        sourceLabel: 'LeetCode DSA',
        text: `Coding Task #${pid}`,
        problemId: pid,
      }));
      setSelectedQuestions([...parsedCustom, ...parsedDsa]);
      setOpenQSection(null);
      setDsaMode(editingJob.dsa_question_mode === 'fix_bug' ? 'fix_bug' : 'solve');
      setDsaTimeLimit(editingJob.dsa_time_limit_ms || 2000);
      setDsaMemLimit(editingJob.dsa_memory_limit_mb || 256);
      setDsaBlindMode(editingJob.dsa_blind_mode !== 0);
      setMaxQuestions(questionCount(editingJob.max_questions));
    } else if (initialPreset) {
      const defaults = getDefaultsForRole(initialPreset.title, initialPreset.category);
      setPurpose('job');
      setCategory(initialPreset.category || 'Software & Tech');
      setTitle(initialPreset.title);
      setSkills(defaults.skills);
      setJdText(defaults.jd);
      setTerminalRequired(Boolean(defaults.tools?.terminal));
      setWordEditorRequired(Boolean(defaults.tools?.word));
      setCompilerLangs(compilerLanguages(defaults.langs));
      setDsaEnabled(Boolean(defaults.dsa));
      setSelectedProblemIds(defaults.dsa ? ['1'] : []);
      setSelectedQuestions(
        defaults.dsa
          ? [
              {
                uid: 'lc_1',
                source: 'leetcode',
                sourceLabel: 'LeetCode DSA',
                text: 'LeetCode #1: Two Sum',
                meta: 'Easy',
                problemId: '1',
              },
            ]
          : [],
      );
      setOpenQSection(null);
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
      setCompilerLangs(['javascript', 'python', 'sql']);
      setQuestionMode('ai_adaptive');
      setCustomQuestions('');
      setSelectedQuestions([]);
      setNewCustomDraft('');
      setOpenQSection(null);
      setDsaEnabled(false);
      setSelectedProblemIds([]);
      setMaxQuestions(6);
    }
    if (draftKey) {
      try {
        const saved = JSON.parse(sessionStorage.getItem(draftKey) || '{}') as Partial<typeof draft>;
        if (saved.purpose !== undefined) setPurpose(saved.purpose);
        if (saved.maxMinutes !== undefined) setMaxMinutes(saved.maxMinutes);
        if (saved.showTimer !== undefined) setShowTimer(saved.showTimer);
        if (saved.autoSubmitTimer !== undefined) setAutoSubmitTimer(saved.autoSubmitTimer);
        if (saved.qualifications !== undefined) setQualifications(saved.qualifications);
        if (saved.experienceRequired !== undefined) setExperienceRequired(saved.experienceRequired);
        if (saved.category !== undefined) setCategory(saved.category);
        if (saved.title !== undefined) setTitle(saved.title);
        if (saved.skills !== undefined) setSkills(saved.skills);
        if (saved.jdText !== undefined) setJdText(saved.jdText);
        if (saved.selectedRuleKeys !== undefined) setSelectedRuleKeys(saved.selectedRuleKeys);
        if (saved.customRules !== undefined) setCustomRules(saved.customRules);
        if (saved.terminalRequired !== undefined) setTerminalRequired(saved.terminalRequired);
        if (saved.wordEditorRequired !== undefined) setWordEditorRequired(saved.wordEditorRequired);
        if (saved.compilerLangs !== undefined) setCompilerLangs(saved.compilerLangs);
        if (saved.questionMode !== undefined) setQuestionMode(saved.questionMode);
        if (saved.selectedQuestions !== undefined) setSelectedQuestions(saved.selectedQuestions);
        if (saved.customQuestions !== undefined) setCustomQuestions(saved.customQuestions);
        if (saved.dsaEnabled !== undefined) setDsaEnabled(saved.dsaEnabled);
        if (saved.selectedProblemIds !== undefined) setSelectedProblemIds(saved.selectedProblemIds);
        if (saved.maxQuestions !== undefined) setMaxQuestions(saved.maxQuestions);
      } catch {
        sessionStorage.removeItem(draftKey);
      }
    }
  }, [open, editingJob, initialPreset, draftKey]);
  useEffect(() => {
    if (!draftKey || !open || createdJob || submitting) return;
    const save = () => {
      try {
        if (title || skills || jdText || selectedQuestions.length)
          sessionStorage.setItem(draftKey, JSON.stringify(draft));
        else sessionStorage.removeItem(draftKey);
      } catch {
        /* Storage unavailable */
      }
    };
    const timer = setTimeout(save, 250);
    window.addEventListener('pagehide', save);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pagehide', save);
    };
  }, [
    open,
    createdJob,
    submitting,
    draftKey,
    purpose,
    maxMinutes,
    showTimer,
    autoSubmitTimer,
    qualifications,
    experienceRequired,
    category,
    title,
    skills,
    jdText,
    selectedRuleKeys,
    customRules,
    terminalRequired,
    wordEditorRequired,
    compilerLangs,
    questionMode,
    selectedQuestions,
    customQuestions,
    dsaEnabled,
    selectedProblemIds,
    maxQuestions,
  ]);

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
    let cancelled = false;
    setOrgCustomQs([]);
    loadCodingCatalog('', '');
    apiFetch<{ problems?: OrgCustomProblem[] }>('/org/problems')
      .then((res) => setOrgProblems(res.problems || []))
      .catch(() => {});
    apiFetch<{ questions?: CatalogBankQ[]; companies?: string[] }>('/question-bank/catalog', {
      skipAuth: true,
    })
      .then((res) => {
        setQBankCatalog(res.questions || []);
        if (Array.isArray(res.companies)) setTopCompaniesList(res.companies);
      })
      .catch(() => {});
    apiFetch<{ questions?: CatalogBankQ[] }>('/question-bank/custom')
      .then((res) => {
        if (!cancelled) setOrgCustomQs(res.questions || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const applyCatalogRole = (roleTitle: string, roleCat: string) => {
    if (fromTemplate) {
      setRoleDraft(null);
      if (roleTitle === title && roleCat === category) return;
    }
    setPreviewQs([]);
    const spec = getDefaultsForRole(roleTitle, roleCat);
    setCategory(roleCat);
    setTitle(roleTitle);
    setSkills(spec.skills);
    setJdText(spec.jd);
    if (spec.tools) {
      setTerminalRequired(Boolean(spec.tools.terminal));
      setWordEditorRequired(Boolean(spec.tools.word));
    }
    setCompilerLangs(compilerLanguages(spec.langs));
    if (fromTemplate || !spec.tools?.terminal) {
      setSelectedQuestions((prev) => prev.filter((q) => q.source !== 'leetcode'));
      setDsaEnabled(Boolean(spec.dsa));
      setSelectedProblemIds(spec.dsa ? ['1'] : []);
    } else if (spec.dsa) {
      setDsaEnabled(true);
      if (selectedProblemIds.length === 0) setSelectedProblemIds(['1']);
    }
  };

  const applyQuickPreset = (presetKey: string) => {
    const p = ROLE_PRESETS[presetKey];
    if (!p) return;
    setPreviewQs([]);
    setCategory(presetKey === 'data_sql' ? 'Data, AI & Analytics' : 'Software & Tech');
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

  const changeCompiler = (enabled: boolean) => {
    setTerminalRequired(enabled);
    if (!enabled) {
      setDsaEnabled(false);
      setSelectedProblemIds([]);
      setSelectedQuestions((prev) => prev.filter((q) => q.source !== 'leetcode'));
      setPreviewQs([]);
    }
  };

  const toggleSelectedQuestion = (item: SelectedQuestionItem) => {
    setSelectedQuestions((prev) => {
      const exists = prev.some(
        (q) =>
          q.uid === item.uid ||
          (q.text.trim().toLowerCase() === item.text.trim().toLowerCase() &&
            q.source === item.source),
      );
      if (exists) {
        if (item.problemId) {
          setSelectedProblemIds((ids) => ids.filter((id) => id !== item.problemId));
        }
        return prev.filter(
          (q) =>
            !(
              q.uid === item.uid ||
              (q.text.trim().toLowerCase() === item.text.trim().toLowerCase() &&
                q.source === item.source)
            ),
        );
      }
      if (item.problemId) {
        setDsaEnabled(true);
        setSelectedProblemIds((ids) =>
          ids.includes(item.problemId!) ? ids : [...ids, item.problemId!],
        );
      }
      return [...prev, item];
    });
  };

  const isQuestionSelected = (uid: string, text?: string, source?: QuestionSource) =>
    selectedQuestions.some(
      (q) =>
        q.uid === uid ||
        (text &&
          source &&
          q.text.trim().toLowerCase() === text.trim().toLowerCase() &&
          q.source === source),
    );

  const removeFinalQuestion = (uid: string) => {
    setSelectedQuestions((prev) => {
      const target = prev.find((q) => q.uid === uid);
      if (target?.problemId) {
        setSelectedProblemIds((ids) => ids.filter((id) => id !== target.problemId));
      }
      return prev.filter((q) => q.uid !== uid);
    });
  };

  const updateFinalQuestionText = (uid: string, nextText: string) => {
    setSelectedQuestions((prev) => prev.map((q) => (q.uid === uid ? { ...q, text: nextText } : q)));
  };

  const addManualCustomQuestion = () => {
    const trimmed = newCustomDraft.trim();
    if (!trimmed) return;
    setSelectedQuestions((prev) => [
      ...prev,
      {
        uid: `manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        source: 'custom_bank',
        sourceLabel: 'Custom Bank',
        text: trimmed,
        meta: 'Manual',
      },
    ]);
    setNewCustomDraft('');
  };

  const handleSyncLeetCode = async () => {
    setSyncingLc(true);
    try {
      await apiFetch('/api/leetcode/sync', {
        method: 'POST',
        body: JSON.stringify({ limit: 4200 }),
      });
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

  const fixedQuestions = selectedQuestions.filter((q) => q.source !== 'leetcode' && q.text.trim());
  const importArchitectPlan = (plan: string[]) => {
    setSelectedQuestions((prev) => applyPlan(prev, plan));
    setCustomQuestions('');
    setQuestionMode('custom_questions');
    setMaxQuestions(6);
    goToStep(7);
  };

  const goToStep = (nextStep: number) => {
    setRoleDraft(null);
    setStep(nextStep);
    if (nextStep === 8 && !fixedQuestions.length && previewQs.length === 0) {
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

      const verbalSelected = fixedQuestions.map((q) => q.text.trim());
      const finalCustomQuestionsText =
        verbalSelected.length > 0 ? verbalSelected.join('\n') : customQuestions.trim();
      const effectiveDsaIds = Array.from(
        new Set([
          ...selectedProblemIds,
          ...selectedQuestions
            .filter((q) => q.source === 'leetcode' && q.problemId)
            .map((q) => q.problemId!),
        ]),
      );
      const effectiveDsaEnabled = dsaEnabled || effectiveDsaIds.length > 0;

      const payload = {
        ...(!editingJob && startPaused ? { hiring_closed: true } : {}),
        title: title.trim(),
        jd_text: jdText.trim(),
        skills: skills.trim() || undefined,
        qualifications: qualifications.trim(),
        purpose,
        experience_required: experienceRequired,
        assessment_rules: ruleLines.join('\n'),
        interview_type:
          terminalRequired || effectiveDsaEnabled
            ? 'coding'
            : wordEditorRequired
              ? 'written'
              : 'technical',
        question_mode: finalCustomQuestionsText ? 'custom_questions' : questionMode,
        custom_questions: finalCustomQuestionsText,
        terminal_required: terminalRequired || effectiveDsaEnabled ? 1 : 0,
        word_editor_required: wordEditorRequired ? 1 : 0,
        resume_required: 1,
        leetcode_problem: effectiveDsaEnabled ? effectiveDsaIds.join(',') : '',
        compiler_languages: compilerLangs.join(',') || 'javascript,python,sql',
        dsa_time_limit_ms: dsaTimeLimit,
        dsa_memory_limit_mb: dsaMemLimit,
        dsa_question_mode: dsaMode,
        dsa_questions_count: Math.max(1, effectiveDsaIds.length),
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

      const savedJob = 'job' in res && res.job ? res.job : (res as JobRecord);
      if (!savedJob?.id)
        throw new Error('The role could not be opened. Check your interviews before trying again.');
      if (draftKey) sessionStorage.removeItem(draftKey);
      if (!editingJob && showCreatedSummary && !startPaused) {
        setCreatedJob(savedJob);
      } else {
        onClose();
        onSaved(savedJob);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save the interview role.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinalSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (step < 8) {
      goToStep(step + 1);
      return;
    }
    await submitWizard();
  };
  return {
    open,
    createdJob,
    setCreatedJob,
    onClose,
    onSaved,
    submitting,
    editingJob,
    step,
    error,
    handleFinalSubmit,
    startPaused,
    setStartPaused,
    goToStep,
    submitWizard,
    purpose,
    maxMinutes,
    setPurpose,
    setMaxMinutes,
    showTimer,
    setShowTimer,
    autoSubmitTimer,
    setAutoSubmitTimer,
    experienceRequired,
    setExperienceRequired,
    qualifications,
    toggleQualTag,
    setQualifications,
    title,
    category,
    fromTemplate,
    roleDraft,
    setRoleDraft,
    pickerCategory,
    applyCatalogRole,
    applyQuickPreset,
    setTitle,
    setPreviewQs,
    setCategory,
    skills,
    setSkills,
    jdText,
    setJdText,
    selectedRuleKeys,
    setSelectedRuleKeys,
    customRules,
    setCustomRules,
    terminalRequired,
    dsaEnabled,
    compilerLangs,
    wordEditorRequired,
    setCompilerLangs,
    setWordEditorRequired,
    changeCompiler,
    selectedQuestions,
    selectedProblemIds,
    questionMode,
    openQSection,
    setOpenQSection,
    previewQs,
    loadingPreview,
    runPreview,
    setQuestionMode,
    importArchitectPlan,
    fixedQuestions,
    isQuestionSelected,
    toggleSelectedQuestion,
    newCustomDraft,
    setNewCustomDraft,
    addManualCustomQuestion,
    qBankFilter,
    setQBankFilter,
    orgCustomQs,
    qBankCatalog,
    topCompaniesList,
    setSelectedCompanyFilter,
    selectedCompanyFilter,
    companySearch,
    setCompanySearch,
    handleSyncLeetCode,
    syncingLc,
    dsaMode,
    setDsaMode,
    dsaTimeLimit,
    setDsaTimeLimit,
    dsaMemLimit,
    setDsaMemLimit,
    dsaBlindMode,
    setDsaBlindMode,
    lcSearch,
    setLcSearch,
    loadCodingCatalog,
    lcDiff,
    setLcDiff,
    orgProblems,
    problems,
    updateFinalQuestionText,
    removeFinalQuestion,
    maxQuestions,
    setMaxQuestions,
  };
}
export type RoleWizardModel = ReturnType<typeof useRoleWizard>;
