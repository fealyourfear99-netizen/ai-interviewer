import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Analytics01Icon,
  BookOpen01Icon,
  Briefcase01Icon,
  CodeIcon,
  CpuIcon,
  Database01Icon,
  Delete02Icon,
  FolderLibraryIcon,
  GraduationCapIcon,
  Invoice01Icon,
  Layers01Icon,
  Megaphone01Icon,
  PaintBoardIcon,
  Rocket01Icon,
  ShieldCheckIcon,
  UserGroupIcon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react';
import { BookmarkPlus, CloudDownload, Code2, Plus, Search, Trash2 } from 'lucide-react';
import { RecruiterShell } from '@/components/layout/RecruiterShell';
import BranchedMenu, { type BranchedMenuGroup } from '@/components/reactbits/BranchedMenu';
import MagicBento, { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import PillNav from '@/components/reactbits/PillNav';
import SwipeRow from '@/components/reactbits/SwipeRow';
import { getDefaultsForRole, ROLE_CATEGORIES } from '@/data/roleCatalog';
import { apiFetch } from '@/lib/api';
import { useDocumentHead } from '@/lib/seo';
import type { LeetCodeSummary, OrgCustomProblem } from '@/types/app';

const CATEGORY_ICON_MAP: Record<string, IconSvgElement> = {
  'Software & Tech': CodeIcon,
  'Data, AI & Analytics': Analytics01Icon,
  'Security & Networking': ShieldCheckIcon,
  'Design & Creative': PaintBoardIcon,
  'Marketing & Content': Megaphone01Icon,
  'Sales & Business': Briefcase01Icon,
  'HR & Management': UserGroupIcon,
  'Finance & Legal': Invoice01Icon,
  'Operations & Core Engineering': CpuIcon,
  'Education, Healthcare & Others': GraduationCapIcon,
  'Non-job Interviews': Rocket01Icon,
};

interface TopicItem {
  name: string;
  count?: number;
}

interface CatalogQuestion {
  id: string;
  domain?: string;
  category?: string;
  skill?: string;
  difficulty?: string;
  question: string;
  expected_answer?: string;
}

export function TemplatesPage() {
  useDocumentHead({
    title: 'Templates & Question Bank — RoundOne AI Workspace',
    description:
      'Browse 100+ industry roles, 120+ domain questions, 4,000+ LeetCode exercises, and organization custom banks.',
  });

  const navigate = useNavigate();
  const [tab, setTab] = useState<'roles' | 'bank' | 'coding' | 'custom' | 'org_coding'>('roles');
  const [catalog, setCatalog] = useState<CatalogQuestion[]>([]);
  const [customQs, setCustomQs] = useState<CatalogQuestion[]>([]);
  const [codingProblems, setCodingProblems] = useState<LeetCodeSummary[]>([]);
  const [orgProblems, setOrgProblems] = useState<OrgCustomProblem[]>([]);
  const [topics, setTopics] = useState<TopicItem[]>([]);
  const [selectedTopic, setSelectedTopic] = useState('');
  const [roleCategoryFilter, setRoleCategoryFilter] = useState('');
  const [search, setSearch] = useState('');
  const [cloningTitle, setCloningTitle] = useState('');
  const [syncingLc, setSyncingLc] = useState(false);
  const [notice, setNotice] = useState('');

  // Custom question form
  const [newQ, setNewQ] = useState('');
  const [newSkill, setNewSkill] = useState('');
  const [newDiff, setNewDiff] = useState('Medium');
  const [newAnswer, setNewAnswer] = useState('');
  const [savingQ, setSavingQ] = useState(false);

  const loadCustom = () => {
    apiFetch<{ questions: CatalogQuestion[] }>('/question-bank/custom')
      .then((res) => setCustomQs(res.questions || []))
      .catch((err) => setNotice(err instanceof Error ? err.message : 'Unable to load data. Please retry.'));
  };

  const loadLeetCode = (q = search, topic = selectedTopic) => {
    const params = new URLSearchParams({ limit: '60' });
    if (q.trim()) params.set('search', q.trim());
    if (topic) params.set('topic', topic);
    apiFetch<{ problems?: LeetCodeSummary[]; items?: LeetCodeSummary[] }>(
      `/api/leetcode/problems?${params.toString()}`,
      { skipAuth: true },
    )
      .then((res) => setCodingProblems(res.problems || res.items || []))
      .catch((err) => setNotice(err instanceof Error ? err.message : 'Unable to load data. Please retry.'));
  };

  useEffect(() => {
    apiFetch<{ questions: CatalogQuestion[] }>('/question-bank/catalog', { skipAuth: true })
      .then((res) => setCatalog(res.questions || []))
      .catch((err) => setNotice(err instanceof Error ? err.message : 'Unable to load data. Please retry.'));
    apiFetch<{ topics?: Array<string | TopicItem> } | Array<string | TopicItem>>(
      '/api/leetcode/topics',
      { skipAuth: true },
    )
      .then((res) => {
        const raw = Array.isArray(res) ? res : res.topics || [];
        setTopics(
          raw
            .map((item) =>
              typeof item === 'string'
                ? { name: item }
                : item && typeof item.name === 'string'
                  ? item
                  : null,
            )
            .filter((item): item is TopicItem => Boolean(item)),
        );
      })
      .catch((err) => setNotice(err instanceof Error ? err.message : 'Unable to load data. Please retry.'));
    apiFetch<{ problems?: OrgCustomProblem[] }>('/org/problems')
      .then((res) => setOrgProblems(res.problems || []))
      .catch((err) => setNotice(err instanceof Error ? err.message : 'Unable to load data. Please retry.'));
    loadLeetCode('', '');
    loadCustom();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cloneRoleTemplate = async (roleTitle: string, category: string) => {
    setCloningTitle(roleTitle);
    try {
      const defaults = getDefaultsForRole(roleTitle, category);
      const created = await apiFetch<{ job?: { id: string }; id?: string }>('/jobs', {
        method: 'POST',
        body: JSON.stringify({
          title: roleTitle,
          category,
          skills: defaults.skills,
          jd_text: defaults.jd,
          terminal_required: defaults.tools?.terminal ?? 0,
          word_editor_required: defaults.tools?.word ?? 0,
          resume_required: defaults.tools?.resume ?? 1,
          compiler_languages: defaults.langs || 'javascript,python,sql',
          leetcode_problem: defaults.dsa ? '1' : '',
          max_minutes: defaults.dsa ? 30 : 20,
          level: 'mid',
        }),
      });
      const id = created.job?.id || created.id;
      if (id) navigate(`/app/interviews/${id}`);
    } finally {
      setCloningTitle('');
    }
  };

  const handleSaveCatalogToCustom = async (q: CatalogQuestion) => {
    await apiFetch('/question-bank/custom', {
      method: 'POST',
      body: JSON.stringify({
        question: q.question,
        skill: q.skill || q.domain || 'Core',
        difficulty: q.difficulty || 'Medium',
        expected_answer: q.expected_answer || '',
      }),
    });
    loadCustom();
    setNotice('Saved question to your Organization Custom Bank.');
    setTimeout(() => setNotice(''), 3000);
  };

  const handleAddCustom = async (e: FormEvent) => {
    e.preventDefault();
    setSavingQ(true);
    try {
      await apiFetch('/question-bank/custom', {
        method: 'POST',
        body: JSON.stringify({
          question: newQ,
          skill: newSkill,
          difficulty: newDiff,
          expected_answer: newAnswer,
        }),
      });
      setNewQ('');
      setNewSkill('');
      setNewAnswer('');
      loadCustom();
    } finally {
      setSavingQ(false);
    }
  };

  const handleDeleteCustom = async (id: string) => {
    await apiFetch(`/question-bank/custom/${encodeURIComponent(id)}`, { method: 'DELETE' });
    setCustomQs((prev) => prev.filter((q) => q.id !== id));
  };

  const handleSyncLeetCode = async () => {
    setSyncingLc(true);
    try {
      const res = await apiFetch<{ total?: number }>('/api/leetcode/sync', {
        method: 'POST',
        body: JSON.stringify({ limit: 4200 }),
      });
      loadLeetCode();
      setNotice(`Synced ${res.total ?? 'full'} coding catalog problems cleanly.`);
      setTimeout(() => setNotice(''), 3500);
    } finally {
      setSyncingLc(false);
    }
  };

  const qLower = search.trim().toLowerCase();

  const totalRoleCount = useMemo(
    () => ROLE_CATEGORIES.reduce((sum, grp) => sum + grp.roles.length, 0),
    [],
  );

  const libraryMenuItems = useMemo<BranchedMenuGroup[]>(
    () => [
      {
        label: 'Role Blueprints',
        badge: totalRoleCount,
        children: [
          {
            value: 'roles::ALL',
            label: 'All 11 Industries',
            icon: Layers01Icon,
            badge: totalRoleCount,
          },
          ...ROLE_CATEGORIES.map((grp) => ({
            value: `roles::${grp.category}`,
            label: grp.category,
            icon: CATEGORY_ICON_MAP[grp.category] || Layers01Icon,
            badge: grp.roles.length,
          })),
        ],
      },
      {
        label: 'Question & Code Banks',
        children: [
          {
            value: 'tab::bank',
            label: 'Domain Catalog',
            icon: BookOpen01Icon,
            badge: catalog.length,
          },
          {
            value: 'tab::coding',
            label: 'LeetCode Exercises',
            icon: CodeIcon,
            badge: codingProblems.length,
          },
          {
            value: 'tab::custom',
            label: 'Org Questions',
            icon: FolderLibraryIcon,
            badge: customQs.length,
          },
          {
            value: 'tab::org_coding',
            label: 'Org Coding / SQL',
            icon: Database01Icon,
            badge: orgProblems.length,
          },
        ],
      },
    ],
    [totalRoleCount, catalog.length, codingProblems.length, customQs.length, orgProblems.length],
  );

  const activeTreeValue =
    tab === 'roles'
      ? roleCategoryFilter
        ? `roles::${roleCategoryFilter}`
        : 'roles::ALL'
      : `tab::${tab}`;

  const handleTreeSelect = (value: string) => {
    if (value === 'roles::ALL') {
      setTab('roles');
      setRoleCategoryFilter('');
      return;
    }
    if (value.startsWith('roles::')) {
      setTab('roles');
      setRoleCategoryFilter(value.slice('roles::'.length));
      return;
    }
    if (value.startsWith('tab::')) {
      setTab(value.slice('tab::'.length) as typeof tab);
    }
  };

  return (
    <RecruiterShell
      title="Templates and questions"
      subtitle="Choose a role template or build your own question bank."
      actions={
        <button
          type="button"
          disabled={syncingLc}
          onClick={handleSyncLeetCode}
          className="r1-btn-secondary h-[38px] px-3 text-[12px]"
        >
          <CloudDownload className="h-3.5 w-3.5 text-[var(--accent)]" />
          {syncingLc ? 'Syncing...' : 'Sync 4,000+ Coding Catalog'}
        </button>
      }
    >
      {notice && (
        <div
          className="mb-4 rounded-[8px] px-4 py-2.5 font-mono text-[12px]"
          style={{ color: 'var(--status-green-text)', backgroundColor: 'var(--status-green-bg)' }}
        >
          {notice}
        </div>
      )}

      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <PillNav
            tabs
            layout="joined"
            size="sm"
            surface="solid"
            itemStyle="text"
            hoverEffect="glide"
            indicator="pill"
            accent
            intro={false}
            collapse="auto"
            ariaLabel="Template library sections"
            activeValue={tab}
            items={[
              { value: 'roles', label: '100+ Roles' },
              { value: 'bank', label: `Catalog (${catalog.length})` },
              { value: 'coding', label: `Coding (${codingProblems.length})` },
              { value: 'custom', label: `Org Questions (${customQs.length})` },
              { value: 'org_coding', label: `Org Coding (${orgProblems.length})` },
            ]}
            onValueChange={(nextTab) => setTab(nextTab as typeof tab)}
          />
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              if (tab === 'coding') loadLeetCode(e.target.value, selectedTopic);
            }}
            placeholder="Filter library..."
            className="h-[38px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--surface)] pr-3 pl-9 text-[13px]"
          />
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-[276px_minmax(0,1fr)]">
        <MagicBentoPanel
          as="aside"
          className="lg:sticky lg:top-[84px] lg:self-start"
          bodyClassName="p-4"
          radius={12}
        >
          <p className="mb-2.5 font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--muted)]">
            Library Explorer
          </p>
          <BranchedMenu
            aria-label="Template library categories"
            items={libraryMenuItems}
            defaultOpen={[0, 1]}
            activeValue={activeTreeValue}
            onSelect={handleTreeSelect}
            color="var(--text)"
            mutedColor="var(--muted)"
            accentColor="var(--accent)"
            activeBg="var(--accent-tint)"
            lineColor="var(--border-strong)"
            width="100%"
            rowHeight={34}
            indent={36}
            trunk={13}
            radius={9}
            lineWidth={1.5}
            fontSize={13}
            drawDuration={400}
            foldDuration={300}
          />
        </MagicBentoPanel>

        <div className="min-w-0">
          {tab === 'roles' && (
            <div className="space-y-4">
              {roleCategoryFilter && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5">
                  <span className="font-mono text-[12px] text-[var(--text)]">
                    Category: <strong className="text-[var(--accent)]">{roleCategoryFilter}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setRoleCategoryFilter('')}
                    className="r1-btn-secondary h-[28px] px-2.5 text-[11px]"
                  >
                    Show all 11 industries
                  </button>
                </div>
              )}

              <MagicBento
                columns={3}
                minCellWidth={240}
                rowHeight={220}
                autoHeight
                interactive
                enableTilt={false}
                intro={false}
                textAutoHide={false}
                gap={14}
                radius={14}
                items={ROLE_CATEGORIES.filter(
                  (grp) => !roleCategoryFilter || grp.category === roleCategoryFilter,
                )
                  .flatMap((grp) => grp.roles.map((role) => ({ role, category: grp.category })))
                  .filter(
                    (item) =>
                      !qLower ||
                      item.role.toLowerCase().includes(qLower) ||
                      item.category.toLowerCase().includes(qLower),
                  )
                  .slice(0, 36)
                  .map((item) => {
                    const defaults = getDefaultsForRole(item.role, item.category);
                    return {
                      id: `${item.category}-${item.role}`,
                      title: item.role,
                      content: (
                        <div className="flex h-full flex-col justify-between">
                          <div>
                            <span className="font-mono text-[10px] uppercase text-[var(--accent)]">
                              {item.category}
                            </span>
                            <h2 className="mt-1 font-sans text-[16px] font-semibold text-[var(--text)]">
                              {item.role}
                            </h2>
                            <p className="mt-2 line-clamp-2 text-[13px] text-[var(--muted)]">
                              {defaults.jd}
                            </p>
                            <p className="mt-2 font-mono text-[11px] text-[var(--text)]">
                              {defaults.skills}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={cloningTitle === item.role}
                            onClick={() => cloneRoleTemplate(item.role, item.category)}
                            className="mt-4 r1-btn-primary h-[36px] w-full text-[12px]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            {cloningTitle === item.role ? 'Launching...' : 'Use Role Blueprint'}
                          </button>
                        </div>
                      ),
                    };
                  })}
              />
        </div>
      )}

      {tab === 'bank' && (
        <MagicBento
          columns={2}
          minCellWidth={260}
          rowHeight={156}
          autoHeight
          interactive
          enableTilt={false}
          intro={false}
          textAutoHide={false}
          gap={14}
          radius={14}
          items={catalog
            .filter(
              (item) =>
                !qLower ||
                item.question.toLowerCase().includes(qLower) ||
                (item.skill || '').toLowerCase().includes(qLower) ||
                (item.domain || '').toLowerCase().includes(qLower),
            )
            .slice(0, 60)
            .map((item) => ({
              id: item.id,
              title: item.question,
              content: (
                <div className="flex h-full flex-col justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase text-[var(--muted)]">
                      <span style={{ color: 'var(--accent)' }}>{item.domain || item.category}</span>
                      {item.skill && <span>· {item.skill}</span>}
                      {item.difficulty && <span>· {item.difficulty}</span>}
                    </div>
                    <p className="mt-2 text-[15px] font-semibold text-[var(--text)]">
                      {item.question}
                    </p>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleSaveCatalogToCustom(item)}
                      className="r1-btn-secondary h-[32px] shrink-0 px-2.5 text-[11px]"
                    >
                      <BookmarkPlus className="h-3.5 w-3.5 text-[var(--accent)]" />
                      Save to Bank
                    </button>
                  </div>
                </div>
              ),
            }))}
        />
      )}

      {tab === 'coding' && (
        <div className="space-y-4">
          {topics.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setSelectedTopic('');
                  loadLeetCode(search, '');
                }}
                className="rounded-full border px-2.5 py-1 font-mono text-[11px]"
                style={{
                  backgroundColor: !selectedTopic ? 'var(--accent)' : 'var(--surface)',
                  borderColor: !selectedTopic ? 'var(--accent)' : 'var(--border)',
                  color: !selectedTopic ? 'var(--accent-ink)' : 'var(--text)',
                }}
              >
                All Topics
              </button>
              {topics.slice(0, 14).map((t) => (
                <button
                  key={t.name}
                  type="button"
                  onClick={() => {
                    const next = selectedTopic === t.name ? '' : t.name;
                    setSelectedTopic(next);
                    loadLeetCode(search, next);
                  }}
                  className="rounded-full border px-2.5 py-1 font-mono text-[11px]"
                  style={{
                    backgroundColor: selectedTopic === t.name ? 'var(--accent)' : 'var(--surface)',
                    borderColor: selectedTopic === t.name ? 'var(--accent)' : 'var(--border)',
                    color: selectedTopic === t.name ? 'var(--accent-ink)' : 'var(--text)',
                  }}
                >
                  {t.name}
                  {typeof t.count === 'number' ? ` (${t.count})` : ''}
                </button>
              ))}
            </div>
          )}

          <MagicBento
            columns={3}
            minCellWidth={230}
            rowHeight={148}
            autoHeight
            interactive
            enableTilt
            intro={false}
            textAutoHide={false}
            gap={14}
            radius={14}
            items={codingProblems.map((p) => ({
              id: p.id,
              title: p.title,
              content: (
                <div className="flex h-full flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between font-mono text-[11px] uppercase text-[var(--muted)]">
                      <span className="inline-flex items-center gap-1 text-[var(--accent)]">
                        <Code2 className="h-3.5 w-3.5" /> #{p.frontend_id || p.id}
                      </span>
                      <span>{p.difficulty}</span>
                    </div>
                    <h3 className="mt-2 text-[16px] font-semibold text-[var(--text)]">{p.title}</h3>
                    {p.description && (
                      <p className="mt-1.5 line-clamp-2 text-[13px] text-[var(--muted)]">
                        {p.description}
                      </p>
                    )}
                  </div>
                </div>
              ),
            }))}
          />
        </div>
      )}

      {tab === 'custom' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <MagicBentoPanel
            as="form"
            onSubmit={handleAddCustom}
            className="lg:col-span-5"
            bodyClassName="space-y-4 p-6"
            radius={12}
          >
            <h2 className="font-sans text-[16px] font-semibold text-[var(--text)]">
              Add Custom Rubric Prompt
            </h2>
            <div>
              <label className="block font-mono text-[11px] uppercase text-[var(--muted)]">
                Question Prompt
              </label>
              <textarea
                rows={3}
                required
                value={newQ}
                onChange={(e) => setNewQ(e.target.value)}
                placeholder="Explain idempotency keys in webhook handlers..."
                className="mt-1 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3 text-[14px]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-mono text-[11px] uppercase text-[var(--muted)]">
                  Skill
                </label>
                <input
                  type="text"
                  value={newSkill}
                  onChange={(e) => setNewSkill(e.target.value)}
                  placeholder="API Design"
                  className="mt-1 h-[38px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[13px]"
                />
              </div>
              <div>
                <label className="block font-mono text-[11px] uppercase text-[var(--muted)]">
                  Difficulty
                </label>
                <select
                  value={newDiff}
                  onChange={(e) => setNewDiff(e.target.value)}
                  className="mt-1 h-[38px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[13px]"
                >
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block font-mono text-[11px] uppercase text-[var(--muted)]">
                Expected Key Signal
              </label>
              <textarea
                rows={2}
                value={newAnswer}
                onChange={(e) => setNewAnswer(e.target.value)}
                placeholder="Unique key header + atomic upsert..."
                className="mt-1 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3 text-[13px]"
              />
            </div>
            <button type="submit" disabled={savingQ} className="r1-btn-primary w-full text-[13px]">
              {savingQ ? 'Saving...' : 'Save to org bank'}
            </button>
          </MagicBentoPanel>

          <MagicBentoPanel
            tone="subtle"
            className="lg:col-span-7"
            bodyClassName="space-y-2 p-3"
            radius={12}
          >
            {customQs.length === 0 ? (
              <div className="p-4 text-[14px] text-[var(--muted)]">
                No custom organization prompts saved yet.
              </div>
            ) : (
              customQs.map((q) => (
                <SwipeRow
                  key={q.id}
                  height="auto"
                  radius={9}
                  rowColor="var(--surface)"
                  drawerColor="var(--surface-subtle)"
                  actionColor="var(--status-red-text)"
                  label={q.question}
                  actions={[
                    {
                      id: 'delete',
                      label: 'Delete',
                      icon: <HugeiconsIcon icon={Delete02Icon} size={18} strokeWidth={2} />,
                    },
                  ]}
                  onCommit={() => handleDeleteCustom(q.id)}
                  className="rounded-[9px] border border-[var(--border)]"
                >
                  <div className="flex w-full min-w-0 items-start justify-between gap-4">
                    <div className="min-w-0">
                      <span className="font-mono text-[11px] uppercase text-[var(--accent)]">
                        {q.skill || 'Custom'} · {q.difficulty}
                      </span>
                      <p className="mt-1 text-[15px] font-semibold text-[var(--text)]">
                        {q.question}
                      </p>
                      {q.expected_answer && (
                        <p className="mt-1 text-[13px] text-[var(--muted)]">
                          Signal: {q.expected_answer}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteCustom(q.id)}
                      aria-label="Delete custom prompt"
                      className="shrink-0 rounded-[6px] p-1.5 text-[var(--muted)] hover:text-[var(--status-red-text)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </SwipeRow>
              ))
            )}
          </MagicBentoPanel>
        </div>
      )}

      {tab === 'org_coding' && (
        <MagicBentoPanel bodyClassName="p-6" radius={12}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
            <div>
              <h2 className="font-sans text-[16px] font-semibold">Organization Custom Coding Problems</h2>
              <p className="text-[13px] text-[var(--muted)]">
                Author or delete private problems under Team, Keys &amp; Settings.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/app/settings')}
              className="r1-btn-primary h-[34px] px-3 text-[12px]"
            >
              Manage in Settings
            </button>
          </div>
          {orgProblems.length === 0 ? (
            <p className="mt-4 text-[14px] text-[var(--muted)]">
              No custom coding problems authored yet.
            </p>
          ) : (
            <MagicBento
              className="mt-4"
              columns={2}
              minCellWidth={250}
              rowHeight={132}
              autoHeight
              interactive
              enableTilt
              intro={false}
              textAutoHide={false}
              gap={14}
              radius={12}
              items={orgProblems.map((p) => ({
                id: p.id,
                title: p.title,
                content: (
                  <div>
                    <div className="flex items-center justify-between font-mono text-[11px] uppercase">
                      <span className="text-[var(--accent)]">{p.id}</span>
                      <span>{p.difficulty}</span>
                    </div>
                    <h3 className="mt-1 text-[16px] font-semibold">{p.title}</h3>
                    <p className="mt-1 line-clamp-2 text-[13px] text-[var(--muted)]">{p.description}</p>
                  </div>
                ),
              }))}
            />
          )}
        </MagicBentoPanel>
      )}
        </div>
      </div>
    </RecruiterShell>
  );
}
