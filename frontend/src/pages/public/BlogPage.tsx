import { useMainPage, pageMeta } from '@/lib/mainPages';
import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Clock, Search } from 'lucide-react';
import { RichContent } from '@/components/shared/RichContent';
import { PageShell } from '@/components/layout/PageShell';
import MagicBento, { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import { apiFetch } from '@/lib/api';
import { isSafeUrl } from '@/lib/sanitizeHtml';
import { useDocumentHead } from '@/lib/seo';

interface ArticleSummary {
  id: string;
  slug: string;
  title: string;
  summary: string;
  category: string;
  author_name?: string;
  author_role?: string;
  read_time?: string;
  cover_image?: string;
  tags?: string;
  views_count?: number;
  created_at?: string;
}

interface ArticleFull extends ArticleSummary {
  content?: string;
  seo_title?: string;
  seo_description?: string;
  noindex?: number;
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
  const [listError, setListError] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);

  const copy = useMainPage('/blog');
  useDocumentHead({
    title: articleDetail
      ? `${articleDetail.title} | FlexHire`
      : 'Engineering Hiring Playbooks & Guides | FlexHire',
    description:
      articleDetail?.summary ||
      'Practical engineering hiring rubrics, structured technical screen playbooks, and anti-hallucination scoring research.',
    ...pageMeta(activeSlug ? undefined : copy),
    ...(activeSlug && articleDetail?.slug === activeSlug
      ? {
          title: articleDetail.seo_title || articleDetail.title + ' | FlexHire',
          description:
            articleDetail.seo_description || articleDetail.summary || articleDetail.title,
          noIndex: !!articleDetail.noindex,
        }
      : {}),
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
    setListError('');
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (selectedCategory !== 'All') params.set('category', selectedCategory);

    apiFetch<{
      articles: ArticleSummary[];
      categories: Array<{ category: string; count: number }>;
    }>(`/api/resources${params.toString() ? `?${params.toString()}` : ''}`, { skipAuth: true })
      .then((res) => {
        if (!mounted) return;
        setArticles(res.articles || []);
        if (res.categories) setCategories(res.categories);
      })
      .catch((err) => {
        if (mounted) setListError(err instanceof Error ? err.message : 'Unable to load articles.');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [activeSlug, query, selectedCategory, reloadNonce]);

  if (activeSlug) {
    return (
      <PageShell>
        <section className="py-12 md:py-20">
          <div className="r1-container max-w-[820px]">
            <Link
              to="/blog"
              className="inline-flex items-center gap-2 font-mono text-[12px] text-[var(--muted)] no-underline hover:text-[var(--text)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              All hiring guides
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
              <article className="r1-reading-column mt-6">
                <div className="flex flex-wrap items-center gap-3 font-mono text-[12px] text-[var(--accent)]">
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

                {articleDetail.cover_image &&
                  isSafeUrl(articleDetail.cover_image, false, false) && (
                    <img
                      src={articleDetail.cover_image}
                      loading="lazy"
                      decoding="async"
                      alt={articleDetail.title}
                      className="mt-5 max-h-[380px] w-full rounded-[14px] border border-[var(--border)] object-cover"
                    />
                  )}

                {articleDetail.author_name && (
                  <p className="mt-4 border-b border-[var(--border)] pb-6 font-mono text-[13px] text-[var(--muted)]">
                    By {articleDetail.author_name}
                    {articleDetail.author_role ? ` · ${articleDetail.author_role}` : ''}
                  </p>
                )}

                <RichContent
                  source={String(articleDetail.content || articleDetail.summary || '')}
                />

                {articleDetail.tags && (
                  <div className="mt-8 flex flex-wrap gap-2 border-t border-[var(--border)] pt-5">
                    {articleDetail.tags
                      .split(',')
                      .map((t) => t.trim())
                      .filter(Boolean)
                      .map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 font-mono text-xs text-[var(--muted)]"
                        >
                          {tag}
                        </span>
                      ))}
                  </div>
                )}

                {related.length > 0 && (
                  <div className="mt-14 border-t border-[var(--border)] pt-10">
                    <h2 className="font-display text-[28px] text-[var(--text)]">
                      More hiring guides
                    </h2>
                    <MagicBento
                      className="mt-5"
                      columns={2}
                      minCellWidth={220}
                      rowHeight={128}
                      autoHeight
                      interactive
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
                            <span className="font-mono text-xs text-[var(--accent)]">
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
      <section className="r1-section fh-guides">
        <div className="r1-container">
          <h1 className="mt-2.5 max-w-[18ch] font-display text-[44px] leading-[1.03] tracking-[-0.02em] text-[var(--text)] md:text-[60px]">
            {copy.title}
          </h1>
          <p className="mt-3 text-[var(--muted)]">{copy.summary}</p>

          {copy.content && <p className="mt-4 whitespace-pre-line break-words">{copy.content}</p>}
          {/* Filters */}
          <div className="mt-8 flex flex-col justify-between gap-4 border-y border-[var(--border)] py-4 md:flex-row md:items-center">
            <div
              role="tablist"
              aria-label="Filter guides by category"
              className="flex min-w-0 flex-1 flex-wrap gap-1.5"
            >
              {['All', ...categories.map((c) => c.category)].map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedCategory(cat)}
                    className={`min-h-[36px] cursor-pointer rounded-[8px] border px-3.5 text-sm font-medium transition-colors duration-150 ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--button-ink)]'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:border-[var(--border-strong)] hover:text-[var(--text)]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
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
                placeholder="Search hiring guides"
                aria-label="Search hiring guides"
                className="h-[40px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--surface)] pr-3 pl-9 text-[14px] text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
          </div>

          {loading ? (
            <p className="mt-10 font-mono text-[14px] text-[var(--muted)]">Loading articles…</p>
          ) : listError ? (
            <div
              role="alert"
              className="mt-8 flex flex-wrap items-center gap-3 rounded-[10px] border border-[var(--status-red-text)] bg-[var(--status-red-bg)] p-4 text-[14px]"
              style={{ color: 'var(--status-red-text)' }}
            >
              <span>{listError}</span>
              <button
                type="button"
                className="r1-btn-secondary h-8 px-3 text-[12px]"
                onClick={() => setReloadNonce((n) => n + 1)}
              >
                Retry
              </button>
            </div>
          ) : articles.length === 0 ? (
            <p className="mt-10 text-[16px] text-[var(--muted)]">
              {query || selectedCategory !== 'All' ? (
                <>
                  No guides match your search.{' '}
                  <button
                    className="r1-btn-secondary"
                    onClick={() => {
                      setQuery('');
                      setSelectedCategory('All');
                    }}
                  >
                    Clear filters
                  </button>
                </>
              ) : (
                'No hiring guides have been published yet.'
              )}
            </p>
          ) : (
            <MagicBento
              className="mt-10"
              columns={3}
              minCellWidth={260}
              rowHeight={230}
              autoHeight
              interactive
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
                      <div className="flex items-center justify-between font-mono text-xs text-[var(--muted)]">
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
