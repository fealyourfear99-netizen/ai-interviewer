import { ArchitectPanel } from './ArchitectPanel';
import {
  ArrowLeft,
  BookOpen,
  Building2,
  ChevronRight,
  CloudDownload,
  Code2,
  Plus,
  Wand2,
} from 'lucide-react';
import type { RoleWizardModel } from './useRoleWizard';
export function Questions({ model }: { model: RoleWizardModel }) {
  const {
    openQSection,
    setOpenQSection,
    selectedQuestions,
    selectedProblemIds,
    previewQs,
    loadingPreview,
    runPreview,
    questionMode,
    setQuestionMode,
    title,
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
    terminalRequired,
    dsaEnabled,
    changeCompiler,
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
  } = model;
  return (
    <>
      <div className="space-y-4">
        {/* Top Live Selected Questions Counter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--bg)] px-4 py-3">
          <div className="flex items-center gap-2.5">
            {openQSection !== null && (
              <button
                type="button"
                onClick={() => setOpenQSection(null)}
                className="inline-flex items-center gap-1.5 rounded-[7px] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 font-mono text-xs font-semibold text-[var(--text)] transition hover:border-[var(--accent)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> All 4 Categories
              </button>
            )}
            <span className="font-mono text-[12px] font-semibold text-[var(--text)]">
              Selected Questions:{' '}
              <span className="text-[var(--accent)]">{selectedQuestions.length}</span>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
            <span className="rounded bg-[var(--accent-tint)] px-2 py-0.5 text-[var(--accent)]">
              AI: {selectedQuestions.filter((q) => q.source === 'ai_dynamic').length}
            </span>
            <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-emerald-500">
              Manual/Bank: {selectedQuestions.filter((q) => q.source === 'custom_bank').length}
            </span>
            <span className="rounded bg-amber-500/15 px-2 py-0.5 text-amber-500">
              Top Co.: {selectedQuestions.filter((q) => q.source === 'top_companies').length}
            </span>
            <span className="rounded bg-[var(--accent-tint)] px-2 py-0.5 text-[var(--accent)]">
              LeetCode: {selectedProblemIds.length}
            </span>
          </div>
        </div>

        {openQSection === null && <ArchitectPanel model={model} />}
        {/* 4 BIG CATEGORY BOXES (Visible when openQSection === null) */}
        {openQSection === null && (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {/* BOX 1: AI DYNAMIC */}
            <button
              type="button"
              onClick={() => {
                setOpenQSection('ai_dynamic');
                if (previewQs.length === 0 && !loadingPreview) void runPreview();
              }}
              className="group flex flex-col justify-between rounded-[12px] border border-[var(--border)] bg-[var(--bg)] p-5 text-left transition hover:border-[var(--accent)] hover:bg-[var(--surface)]"
            >
              <div className="flex w-full items-start justify-between gap-2">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-[var(--accent-tint)] text-[var(--accent)]">
                  <Wand2 className="h-5 w-5" />
                </div>
                <span className="rounded-full bg-[var(--surface)] px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--muted)]">
                  {selectedQuestions.filter((q) => q.source === 'ai_dynamic').length} selected
                </span>
              </div>
              <div className="mt-4">
                <strong className="block text-[15px] text-[var(--text)]">
                  AI Dynamic Questions
                </strong>
                <p className="mt-1 text-[12px] leading-relaxed text-[var(--muted)]">
                  Auto-generated role &amp; skill questions by AI. Click to open &amp; tick
                  questions.
                </p>
              </div>
              <div className="mt-4 inline-flex items-center gap-1 font-mono text-xs font-semibold text-[var(--accent)]">
                Open AI Questions{' '}
                <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
            </button>

            {/* BOX 2: MANUAL & CUSTOM BANK */}
            <button
              type="button"
              onClick={() => setOpenQSection('custom_bank')}
              className="group flex flex-col justify-between rounded-[12px] border border-[var(--border)] bg-[var(--bg)] p-5 text-left transition hover:border-emerald-500/60 hover:bg-[var(--surface)]"
            >
              <div className="flex w-full items-start justify-between gap-2">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-emerald-500/15 text-emerald-500">
                  <BookOpen className="h-5 w-5" />
                </div>
                <span className="rounded-full bg-[var(--surface)] px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--muted)]">
                  {selectedQuestions.filter((q) => q.source === 'custom_bank').length} selected
                </span>
              </div>
              <div className="mt-4">
                <strong className="block text-[15px] text-[var(--text)]">
                  Manual &amp; Custom Bank
                </strong>
                <p className="mt-1 text-[12px] leading-relaxed text-[var(--muted)]">
                  Write your own questions or tick from your saved organization question bank.
                </p>
              </div>
              <div className="mt-4 inline-flex items-center gap-1 font-mono text-xs font-semibold text-emerald-500">
                Open Custom Bank{' '}
                <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
            </button>

            {/* BOX 3: TOP COMPANIES QUESTIONS */}
            <button
              type="button"
              onClick={() => setOpenQSection('top_companies')}
              className="group flex flex-col justify-between rounded-[12px] border border-[var(--border)] bg-[var(--bg)] p-5 text-left transition hover:border-amber-500/60 hover:bg-[var(--surface)]"
            >
              <div className="flex w-full items-start justify-between gap-2">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-amber-500/15 text-amber-500">
                  <Building2 className="h-5 w-5" />
                </div>
                <span className="rounded-full bg-[var(--surface)] px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--muted)]">
                  {selectedQuestions.filter((q) => q.source === 'top_companies').length} selected
                </span>
              </div>
              <div className="mt-4">
                <strong className="block text-[15px] text-[var(--text)]">
                  Top Companies Questions
                </strong>
                <p className="mt-1 text-[12px] leading-relaxed text-[var(--muted)]">
                  Curated real prompts from Google, Amazon, Microsoft, Meta, Netflix &amp; more.
                </p>
              </div>
              <div className="mt-4 inline-flex items-center gap-1 font-mono text-xs font-semibold text-amber-500">
                Open Top Companies{' '}
                <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
            </button>

            {/* BOX 4: LEETCODE QUESTIONS */}
            <button
              type="button"
              onClick={() => setOpenQSection('leetcode')}
              className="group flex flex-col justify-between rounded-[12px] border border-[var(--border)] bg-[var(--bg)] p-5 text-left transition hover:border-[var(--accent)] hover:bg-[var(--surface)]"
            >
              <div className="flex w-full items-start justify-between gap-2">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-[var(--accent-tint)] text-[var(--accent)]">
                  <Code2 className="h-5 w-5" />
                </div>
                <span className="rounded-full bg-[var(--surface)] px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--muted)]">
                  {selectedProblemIds.length} selected
                </span>
              </div>
              <div className="mt-4">
                <strong className="block text-[15px] text-[var(--text)]">
                  LeetCode DSA Coding
                </strong>
                <p className="mt-1 text-[12px] leading-relaxed text-[var(--muted)]">
                  Pick live coding challenges &amp; bug-fix tasks with hidden test cases.
                </p>
              </div>
              <div className="mt-4 inline-flex items-center gap-1 font-mono text-xs font-semibold text-[var(--accent)]">
                Open LeetCode DSA{' '}
                <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
            </button>
          </div>
        )}

        {/* DRILL-DOWN 1: AI DYNAMIC QUESTIONS */}
        {openQSection === 'ai_dynamic' && (
          <div className="space-y-3 rounded-[12px] border border-[var(--border)] bg-[var(--bg)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
              <div className="flex items-center gap-2">
                <Wand2 className="h-4 w-4 text-[var(--accent)]" />
                <strong className="text-[14px]">AI Dynamic Questions</strong>
              </div>
              <button
                type="button"
                onClick={runPreview}
                disabled={loadingPreview}
                className="inline-flex items-center gap-1.5 rounded-[7px] border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 font-mono text-xs font-medium"
              >
                {loadingPreview ? 'Generating AI Questions...' : 'Regenerate AI Questions'}
              </button>
            </div>
            <label className="inline-flex items-center gap-2 text-[12px]">
              <input
                type="checkbox"
                checked={questionMode === 'ai_adaptive'}
                onChange={(e) =>
                  setQuestionMode(e.target.checked ? 'ai_adaptive' : 'custom_questions')
                }
              />
              Enable AI adaptive follow-ups if no fixed questions are selected
            </label>
            <div className="max-h-[240px] space-y-1.5 overflow-y-auto rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-2.5">
              {previewQs.length === 0 && !loadingPreview && (
                <p className="py-3 text-center text-[12px] text-[var(--muted)]">
                  Click <strong>Regenerate AI Questions</strong> to load AI-generated questions for{' '}
                  {title || 'this role'}.
                </p>
              )}
              {previewQs.map((q, idx) => {
                const qText = (q.question || q.text || '').trim();
                if (!qText) return null;
                const uid = `ai_${idx}_${qText.slice(0, 16)}`;
                const checked = isQuestionSelected(uid, qText, 'ai_dynamic');
                return (
                  <label
                    key={uid}
                    className="flex cursor-pointer items-start gap-2.5 rounded-[6px] px-2.5 py-2 text-[12px] hover:bg-[var(--bg)]"
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={checked}
                      onChange={() =>
                        toggleSelectedQuestion({
                          uid,
                          source: 'ai_dynamic',
                          sourceLabel: 'AI Dynamic',
                          text: qText,
                          meta: q.skill || q.type || 'AI',
                        })
                      }
                    />
                    <div className="min-w-0 flex-1">
                      <span className="mr-1.5 rounded bg-[var(--accent-tint)] px-1.5 py-0.5 font-mono text-xs text-[var(--accent)]">
                        {q.skill || q.type || 'AI Dynamic'}
                      </span>
                      <span>{qText}</span>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        {/* DRILL-DOWN 2: MANUAL & CUSTOM QUESTION BANK */}
        {openQSection === 'custom_bank' && (
          <div className="space-y-3 rounded-[12px] border border-[var(--border)] bg-[var(--bg)] p-4">
            <div className="flex items-center gap-2 border-b border-[var(--border)] pb-3">
              <BookOpen className="h-4 w-4 text-emerald-500" />
              <strong className="text-[14px]">Manual &amp; Custom Question Bank</strong>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={newCustomDraft}
                onChange={(e) => setNewCustomDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addManualCustomQuestion();
                  }
                }}
                placeholder="Write your own custom question and click Add..."
                className="h-[34px] flex-1 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-3 text-[12px]"
              />
              <button
                type="button"
                onClick={addManualCustomQuestion}
                className="inline-flex h-[34px] items-center gap-1 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-3 font-mono text-xs font-semibold"
              >
                <Plus className="h-3.5 w-3.5" /> Add Question
              </button>
            </div>
            <input
              type="search"
              value={qBankFilter}
              onChange={(e) => setQBankFilter(e.target.value)}
              placeholder="Filter custom bank questions..."
              className="h-[32px] w-full rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-3 text-[12px]"
            />
            <div className="max-h-[210px] space-y-1.5 overflow-y-auto rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-2.5">
              {[...orgCustomQs, ...qBankCatalog]
                .filter(
                  (q) =>
                    !qBankFilter.trim() ||
                    q.question.toLowerCase().includes(qBankFilter.toLowerCase()) ||
                    (q.skill || '').toLowerCase().includes(qBankFilter.toLowerCase()),
                )
                .slice(0, 25)
                .map((q) => {
                  const uid = `cb_${q.id}`;
                  const checked = isQuestionSelected(uid, q.question, 'custom_bank');
                  return (
                    <label
                      key={uid}
                      className="flex cursor-pointer items-start gap-2.5 rounded-[6px] px-2.5 py-1.5 text-[12px] hover:bg-[var(--bg)]"
                    >
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        checked={checked}
                        onChange={() => {
                          setQuestionMode('custom_questions');
                          toggleSelectedQuestion({
                            uid,
                            source: 'custom_bank',
                            sourceLabel: 'Custom Bank',
                            text: q.question,
                            meta: q.skill || q.domain || 'Custom Bank',
                          });
                        }}
                      />
                      <div className="min-w-0 flex-1">
                        <strong className="mr-1.5 font-mono text-xs text-emerald-500">
                          {q.skill || q.domain || 'Bank'}
                        </strong>
                        <span>{q.question}</span>
                      </div>
                    </label>
                  );
                })}
            </div>
          </div>
        )}

        {/* DRILL-DOWN 3: TOP COMPANIES QUESTIONS */}
        {openQSection === 'top_companies' && (
          <div className="space-y-3 rounded-[12px] border border-[var(--border)] bg-[var(--bg)] p-4">
            <div className="flex items-center gap-2 border-b border-[var(--border)] pb-3">
              <Building2 className="h-4 w-4 text-amber-500" />
              <strong className="text-[14px]">Top Companies Questions</strong>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['all', ...topCompaniesList].map((comp) => (
                <button
                  key={comp}
                  type="button"
                  onClick={() => setSelectedCompanyFilter(comp)}
                  className="min-h-8 rounded-lg border px-2.5 py-0.5 font-mono text-xs"
                  style={{
                    backgroundColor:
                      selectedCompanyFilter === comp ? 'var(--accent)' : 'var(--surface)',
                    borderColor: selectedCompanyFilter === comp ? 'var(--accent)' : 'var(--border)',
                    color: selectedCompanyFilter === comp ? '#ffffff' : 'var(--text)',
                  }}
                >
                  {comp === 'all' ? 'All Companies' : comp}
                </button>
              ))}
            </div>
            <input
              type="search"
              value={companySearch}
              onChange={(e) => setCompanySearch(e.target.value)}
              placeholder="Search Top Companies questions by keyword or skill..."
              className="h-[32px] w-full rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-3 text-[12px]"
            />
            <div className="max-h-[210px] space-y-1.5 overflow-y-auto rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-2.5">
              {qBankCatalog
                .filter((q) => {
                  const matchesComp =
                    selectedCompanyFilter === 'all' ||
                    (q.company || '').toLowerCase() === selectedCompanyFilter.toLowerCase();
                  const matchesSearch =
                    !companySearch.trim() ||
                    q.question.toLowerCase().includes(companySearch.toLowerCase()) ||
                    (q.company || '').toLowerCase().includes(companySearch.toLowerCase()) ||
                    (q.skill || '').toLowerCase().includes(companySearch.toLowerCase());
                  return matchesComp && matchesSearch;
                })
                .slice(0, 30)
                .map((q) => {
                  const uid = `tc_${q.id}`;
                  const checked = isQuestionSelected(uid, q.question, 'top_companies');
                  const compLabel = q.company ? `Top Companies · ${q.company}` : 'Top Companies';
                  return (
                    <label
                      key={uid}
                      className="flex cursor-pointer items-start gap-2.5 rounded-[6px] px-2.5 py-1.5 text-[12px] hover:bg-[var(--bg)]"
                    >
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        checked={checked}
                        onChange={() => {
                          setQuestionMode('custom_questions');
                          toggleSelectedQuestion({
                            uid,
                            source: 'top_companies',
                            sourceLabel: compLabel,
                            text: q.question,
                            meta: q.skill || q.domain || 'Company Bank',
                          });
                        }}
                      />
                      <div className="min-w-0 flex-1">
                        <strong className="mr-1.5 font-mono text-xs text-amber-500">
                          {q.company || q.domain || 'Top Co.'}
                        </strong>
                        <span>{q.question}</span>
                      </div>
                    </label>
                  );
                })}
            </div>
          </div>
        )}

        {/* DRILL-DOWN 4: LEETCODE DSA QUESTIONS */}
        {openQSection === 'leetcode' && (
          <div className="space-y-3 rounded-[12px] border border-[var(--border)] bg-[var(--bg)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
              <div className="flex items-center gap-2">
                <Code2 className="h-4 w-4 text-[var(--accent)]" />
                <strong className="text-[14px]">LeetCode DSA Coding</strong>
              </div>
              <button
                type="button"
                onClick={handleSyncLeetCode}
                disabled={syncingLc}
                className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 font-mono text-xs"
              >
                <CloudDownload className="h-3.5 w-3.5" />
                {syncingLc ? 'Syncing...' : 'Sync 4,000+ Problems'}
              </button>
            </div>
            <label className="inline-flex items-center gap-2 text-[13px] font-medium">
              <input
                type="checkbox"
                checked={terminalRequired || dsaEnabled}
                onChange={(e) => changeCompiler(e.target.checked)}
              />
              Compiler (selecting a coding task enables it)
            </label>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div>
                <label className="block font-mono text-xs text-[var(--muted)]">Task Mode</label>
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
                <label className="block font-mono text-xs text-[var(--muted)]">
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
                <label className="block font-mono text-xs text-[var(--muted)]">Memory (MB)</label>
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

            <div className="max-h-[180px] space-y-1 overflow-y-auto rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-2">
              {orgProblems.map((cp) => {
                const checked = selectedProblemIds.includes(cp.id);
                return (
                  <label
                    key={cp.id}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded px-2 py-1 text-[12px] hover:bg-[var(--bg)]"
                  >
                    <span className="inline-flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          toggleSelectedQuestion({
                            uid: `lc_${cp.id}`,
                            source: 'leetcode',
                            sourceLabel: 'LeetCode DSA',
                            text: `${cp.title} (Org Custom)`,
                            meta: cp.difficulty,
                            problemId: cp.id,
                          })
                        }
                      />
                      <strong>{cp.title}</strong>
                      <span className="font-mono text-xs text-[var(--accent)]">Org Custom</span>
                    </span>
                    <span className="font-mono text-xs text-[var(--muted)]">{cp.difficulty}</span>
                  </label>
                );
              })}
              {problems.map((p) => {
                const sid = String(p.id);
                const checked = selectedProblemIds.includes(sid);
                const labelText = `#${p.frontend_id || sid} · ${p.title}`;
                return (
                  <label
                    key={sid}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded px-2 py-1 text-[12px] hover:bg-[var(--bg)]"
                  >
                    <span className="inline-flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          toggleSelectedQuestion({
                            uid: `lc_${sid}`,
                            source: 'leetcode',
                            sourceLabel: 'LeetCode DSA',
                            text: labelText,
                            meta: p.difficulty,
                            problemId: sid,
                          })
                        }
                      />
                      <span>{labelText}</span>
                    </span>
                    <span className="font-mono text-xs text-[var(--muted)]">{p.difficulty}</span>
                  </label>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
