import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Clock, Search } from 'lucide-react';
import { PageShell } from '@/components/layout/PageShell';
import MagicBento, { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import PillNav from '@/components/reactbits/PillNav';
import { apiFetch } from '@/lib/api';
import { useDocumentHead } from '@/lib/seo';

function renderInlineMarkdown(text: string): ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
      return (
        <strong key={i} className="font-semibold text-[var(--text)]">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
      return (
        <code
          key={i}
          className="rounded-[5px] border border-[var(--border)] bg-[var(--surface-subtle)] px-1.5 py-0.5 font-mono text-[14px] text-[var(--text)]"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={i}>{tok}</Fragment>;
  });
}

function ArticleMarkdown({ source }: { source: string }) {
  const blocks: ReactNode[] = [];
  const normalized = source.replace(/\r\n/g, '\n');
  const fencedParts = normalized.split(/(```[\s\S]*?```)/g);

  fencedParts.forEach((segment, segIdx) => {
    const trimmed = segment.trim();
    if (!trimmed) return;

    if (trimmed.startsWith('```') && trimmed.endsWith('```')) {
      const inner = trimmed.replace(/^```[^\n]*\n?/, '').replace(/```$/, '').trim();
      blocks.push(
        <pre
          key={`code-${segIdx}`}
          className="overflow-x-auto rounded-[10px] border border-[var(--border-strong)] p-4 font-mono text-[13px] leading-[1.6]"
          style={{ backgroundColor: 'var(--code-surface)', color: 'var(--code-text)' }}
        >
          <code>{inner}</code>
        </pre>,
      );
      return;
    }

    const lines = trimmed.split('\n');
    let listItems: string[] = [];
    let orderedList = false;

    const flushList = (keySuffix: number) => {
      if (listItems.length === 0) return;
      const Tag = orderedList ? 'ol' : 'ul';
      blocks.push(
        <Tag
          key={`list-${segIdx}-${keySuffix}`}
          className={`space-y-2 pl-5 ${orderedList ? 'list-decimal' : 'list-disc'} text-[var(--text)]`}
        >
          {listItems.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item)}</li>
          ))}
        </Tag>,
      );
      listItems = [];
    };

    lines.forEach((rawLine, lineIdx) => {
      const line = rawLine.trim();
      if (!line) {
        flushList(lineIdx);
        return;
      }
      if (line === '---' || line === '***') {
        flushList(lineIdx);
        blocks.push(<hr key={`hr-${segIdx}-${lineIdx}`} className="my-4 border-[var(--border)]" />);
        return;
      }
      if (line.startsWith('### ')) {
        flushList(lineIdx);
        blocks.push(
          <h3
            key={`h3-${segIdx}-${lineIdx}`}
            className="pt-3 font-sans text-[20px] leading-[1.35] font-semibold text-[var(--text)]"
          >
            {renderInlineMarkdown(line.slice(4))}
          </h3>,
        );
        return;
      }
      if (line.startsWith('## ')) {
        flushList(lineIdx);
        blocks.push(
          <h2
            key={`h2-${segIdx}-${lineIdx}`}
            className="pt-4 font-display text-[32px] leading-[1.15] tracking-[-0.015em] text-[var(--text)]"
          >
            {renderInlineMarkdown(line.slice(3))}
          </h2>,
        );
        return;
      }
      if (/^[-*]\s+/.test(line)) {
        if (orderedList && listItems.length > 0) flushList(lineIdx);
        orderedList = false;
        listItems.push(line.replace(/^[-*]\s+/, ''));
        return;
      }
      if (/^\d+\.\s+/.test(line)) {
        if (!orderedList && listItems.length > 0) flushList(lineIdx);
        orderedList = true;
        listItems.push(line.replace(/^\d+\.\s+/, ''));
        return;
      }
      flushList(lineIdx);
      blocks.push(
        <p key={`p-${segIdx}-${lineIdx}`} className="text-[17px] leading-[1.7] text-[var(--text)]">
          {renderInlineMarkdown(line)}
        </p>,
      );
    });
    flushList(9999);
  });

  return <div className="mt-8 space-y-4">{blocks}</div>;
}

interface ArticleSummary {
  id: string;
  slug: string;
  title: string;
  summary: string;
  category: string;
  author_name?: string;
  author_role?: string;
  read_time?: string;
  tags?: string;
  views_count?: number;
  created_at?: string;
}

interface ArticleFull extends ArticleSummary {
  content?: string;
}

export function BlogPage() {
  const { slug: paramSlug } = useParams<{ slug?: string }>();
  const [searchParams] = useSearchParams();
  const activeSlug = paramSlug || searchParams.get('slug') || '';

  const [articles, setArticles] = useState<ArticleSummary[]>([]);
  const [categories, setCategories] = useState<Array<{ category: string; count: number }>>([]);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [query, setQuery] = useState('');

  const [articleDetail, setArticleDetail] = useState<ArticleFull | null>(null);
  const [related, setRelated] = useState<ArticleSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useDocumentHead({
    title: articleDetail
      ? `${articleDetail.title} — RoundOne AI`
      : 'Engineering Hiring Playbooks & Guides — RoundOne AI',
    description:
      articleDetail?.summary ||
      'Practical engineering hiring rubrics, structured technical screen playbooks, and anti-hallucination scoring research.',
  });

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setNotFound(false);

    if (activeSlug) {
      apiFetch<{ article: ArticleFull; related: ArticleSummary[] }>(
        `/api/resources/${encodeURIComponent(activeSlug)}`,
        { skipAuth: true },
      )
        .then((res) => {
          if (!mounted) return;
          setArticleDetail(res.article);
          setRelated(res.related || []);
        })
        .catch(() => {
          if (mounted) setNotFound(true);
        })
        .finally(() => {
          if (mounted) setLoading(false);
        });
      return () => {
        mounted = false;
      };
    }

    setArticleDetail(null);
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (selectedCategory !== 'All') params.set('category', selectedCategory);

    apiFetch<{ articles: ArticleSummary[]; categories: Array<{ category: string; count: number }> }>(
      `/api/resources${params.toString() ? `?${params.toString()}` : ''}`,
      { skipAuth: true },
    )
      .then((res) => {
        if (!mounted) return;
        setArticles(res.articles || []);
        if (res.categories) setCategories(res.categories);
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [activeSlug, query, selectedCategory]);

  if (activeSlug) {
    return (
      <PageShell>
        <section className="py-12 md:py-20">
          <div className="r1-container max-w-[820px]">
            <Link
              to="/blog"
              className="inline-flex items-center gap-2 font-mono text-[12px] uppercase text-[var(--muted)] no-underline hover:text-[var(--text)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              All playbooks
            </Link>

            {loading ? (
              <p className="mt-8 font-mono text-[14px] text-[var(--muted)]">Loading article...</p>
            ) : notFound || !articleDetail ? (
              <MagicBentoPanel className="mt-8" bodyClassName="p-8" radius={12}>
                <h1 className="font-display text-[36px] text-[var(--text)]">Article not found</h1>
                <p className="mt-2 text-[var(--muted)]">
                  The requested guide could not be found or has not been published yet.
                </p>
              </MagicBentoPanel>
            ) : (
              <article className="mt-6">
                <div className="flex flex-wrap items-center gap-3 font-mono text-[12px] uppercase text-[var(--accent)]">
                  <span>{articleDetail.category}</span>
                  {articleDetail.read_time && (
                    <span className="inline-flex items-center gap-1 text-[var(--muted)]">
                      <Clock className="h-3.5 w-3.5" />
                      {articleDetail.read_time}
                    </span>
                  )}
                </div>

                <h1 className="mt-3 font-display text-[42px] leading-[1.06] tracking-[-0.02em] text-[var(--text)] md:text-[54px]">
                  {articleDetail.title}
                </h1>

                {articleDetail.author_name && (
                  <p className="mt-4 border-b border-[var(--border)] pb-6 font-mono text-[13px] text-[var(--muted)]">
                    By {articleDetail.author_name}
                    {articleDetail.author_role ? ` · ${articleDetail.author_role}` : ''}
                  </p>
                )}

                <ArticleMarkdown
                  source={String(articleDetail.content || articleDetail.summary || '')}
                />

                {related.length > 0 && (
                  <div className="mt-14 border-t border-[var(--border)] pt-10">
                    <h2 className="font-display text-[28px] text-[var(--text)]">
                      More hiring playbooks
                    </h2>
                    <MagicBento
                      className="mt-5"
                      columns={2}
                      minCellWidth={220}
                      rowHeight={128}
                      autoHeight
                      interactive
                      enableTilt
                      intro={false}
                      textAutoHide={false}
                      gap={14}
                      radius={12}
                      items={related.map((item) => ({
                        id: item.id,
                        title: item.title,
                        href: `/blog/${encodeURIComponent(item.slug)}`,
                        content: (
                          <div>
                            <span className="font-mono text-[11px] uppercase text-[var(--accent)]">
                              {item.category}
                            </span>
                            <h3 className="mt-2 text-[17px] font-semibold text-[var(--text)]">
                              {item.title}
                            </h3>
                          </div>
                        ),
                      }))}
                    />
                  </div>
                )}
              </article>
            )}
          </div>
        </section>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <section className="r1-section">
        <div className="r1-container">
          <p className="font-mono text-[12px] uppercase tracking-[0.08em] text-[var(--accent)]">
            Engineering Playbooks
          </p>
          <h1 className="mt-2.5 max-w-[18ch] font-display text-[44px] leading-[1.03] tracking-[-0.02em] text-[var(--text)] md:text-[60px]">
            Research &amp; calibration{' '}
            <em className="italic" style={{ color: 'var(--accent)' }}>
              notes.
            </em>
          </h1>

          {/* Filters */}
          <div className="mt-8 flex flex-col justify-between gap-4 border-y border-[var(--border)] py-4 md:flex-row md:items-center">
            <div className="min-w-0 flex-1">
              <PillNav
                ariaLabel="Filter playbooks by category"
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
                activeValue={selectedCategory}
                items={['All', ...categories.map((c) => c.category)].map((cat) => ({
                  value: cat,
                  label: cat,
                }))}
                onValueChange={(cat) => setSelectedCategory(cat)}
              />
            </div>

            <div className="relative w-full md:w-72">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--muted)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search playbooks..."
                className="h-[40px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--surface)] pr-3 pl-9 text-[14px] text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
          </div>

          {loading ? (
            <p className="mt-10 font-mono text-[14px] text-[var(--muted)]">Loading articles...</p>
          ) : articles.length === 0 ? (
            <p className="mt-10 text-[16px] text-[var(--muted)]">
              No articles match your current filter.
            </p>
          ) : (
            <MagicBento
              className="mt-10"
              columns={3}
              minCellWidth={260}
              rowHeight={230}
              autoHeight
              interactive
              enableTilt
              intro={false}
              textAutoHide={false}
              gap={18}
              radius={14}
              items={articles.map((item) => ({
                id: item.id,
                title: item.title,
                href: `/blog/${encodeURIComponent(item.slug)}`,
                content: (
                  <div className="flex h-full flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between font-mono text-[11px] uppercase text-[var(--muted)]">
                        <span style={{ color: 'var(--accent)' }}>{item.category}</span>
                        <span>{item.read_time || '5 min read'}</span>
                      </div>
                      <h2 className="mt-3 font-sans text-[19px] leading-[1.35] font-semibold text-[var(--text)]">
                        {item.title}
                      </h2>
                      <p className="mt-2.5 text-[15px] leading-[1.6] text-[var(--muted)]">
                        {item.summary}
                      </p>
                    </div>

                    <span className="mt-5 inline-flex items-center gap-1.5 font-mono text-[12px] font-semibold text-[var(--text)]">
                      Read article <ArrowRight className="h-3.5 w-3.5 text-[var(--accent)]" />
                    </span>
                  </div>
                ),
              }))}
            />
          )}
        </div>
      </section>
    </PageShell>
  );
}
