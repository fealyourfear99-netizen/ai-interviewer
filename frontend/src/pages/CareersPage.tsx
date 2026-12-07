import { ModalDialog } from '@/components/ModalDialog';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowRight, Briefcase, Clock, Globe, X } from 'lucide-react';
import { PageShell } from '@/components/layout/PageShell';
import MagicBento from '@/components/reactbits/MagicBento';
import { apiFetch } from '@/lib/api';
import { useDocumentHead } from '@/lib/seo';

interface CareerJob {
  id: string;
  title: string;
  category?: string;
  experience_required?: string;
  skills?: string;
  level?: string;
  max_minutes?: number;
  max_questions?: number;
  jd_text?: string;
}

interface CareerOrg {
  id: string;
  name: string;
  website?: string;
  industry?: string;
  company_size?: string;
  country?: string;
}

export function CareersPage() {
  const { orgId: paramOrgId } = useParams<{ orgId?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const resolvedOrgId = paramOrgId || searchParams.get('org') || '';
  const [orgInput, setOrgInput] = useState(resolvedOrgId);

  const [org, setOrg] = useState<CareerOrg | null>(null);
  const [jobs, setJobs] = useState<CareerJob[]>([]);
  const [loading, setLoading] = useState(Boolean(resolvedOrgId));
  const [error, setError] = useState('');

  const [selectedJob, setSelectedJob] = useState<CareerJob | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [resumeText, setResumeText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useDocumentHead({
    title: org ? `${org.name} Open Roles — RoundOne AI` : 'Company Careers Portal — RoundOne AI',
    description: org
      ? `Apply directly for engineering and technical positions at ${org.name}. Complete your first-round voice screen anytime.`
      : 'Open an organization careers portal to inspect open technical roles and start a screen.',
  });

  useEffect(() => {
    if (!resolvedOrgId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    apiFetch<{ organization: CareerOrg; jobs: CareerJob[] }>(
      `/public/careers/${encodeURIComponent(resolvedOrgId)}`,
      { skipAuth: true },
    )
      .then((res) => {
        setOrg(res.organization);
        setJobs(res.jobs || []);
      })
      .catch((err) => {
        setOrg(null);
        setJobs([]);
        setError(err instanceof Error ? err.message : 'Organization portal not found.');
      })
      .finally(() => setLoading(false));
  }, [resolvedOrgId]);

  const handleApplySubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedJob) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await apiFetch<{ token: string }>(
        `/public/jobs/${encodeURIComponent(selectedJob.id)}/start`,
        {
          method: 'POST',
          skipAuth: true,
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim(),
            phone: phone.trim(),
            resume_text: resumeText.trim(),
            source: 'careers_portal',
          }),
        },
      );
      if (res.token) {
        navigate(`/interview/${encodeURIComponent(res.token)}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start screening session.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageShell>
      <section className="r1-section">
        <div className="r1-container">
          {!resolvedOrgId ? (
            <div className="mx-auto max-w-[820px]">
              <div className="mx-auto max-w-[540px] rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-8">
                <p className="font-mono text-[12px] uppercase tracking-[0.08em] text-[var(--accent)]">
                  Company careers
                </p>
                <h1 className="mt-2 font-display text-[38px] leading-tight text-[var(--text)]">
                  Find open roles
                </h1>
                <p className="mt-2.5 text-[15px] text-[var(--muted)]">
                  Enter an organization ID shared by a hiring team (or sign in to copy your own
                  company careers URL).
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (orgInput.trim()) navigate(`/careers/${encodeURIComponent(orgInput.trim())}`);
                  }}
                  className="mt-5 flex flex-col gap-3 sm:flex-row"
                >
                  <input
                    type="text"
                    value={orgInput}
                    onChange={(e) => setOrgInput(e.target.value)}
                    placeholder="org_..."
                    required
                    className="h-[44px] flex-1 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 font-mono text-[14px] text-[var(--text)]"
                  />
                  <button type="submit" className="r1-btn-primary">
                    Open portal
                  </button>
                </form>
              </div>

              <MagicBento
                className="mt-8"
                columns={3}
                minCellWidth={210}
                rowHeight={138}
                autoHeight
                interactive
                enableTilt
                textAutoHide={false}
                gap={14}
                radius={14}
                items={[
                  {
                    id: 'careers-browser',
                    label: 'Candidate Room',
                    title: 'Runs in Any Browser',
                    description: 'Zero downloads or plugins needed — join voice & code screens with a single link.',
                  },
                  {
                    id: 'careers-fair',
                    label: 'Structured Rubric',
                    title: 'Consistent Evaluation',
                    description: 'Every applicant answers role-aligned questions scored with direct quotes.',
                  },
                  {
                    id: 'careers-flex',
                    label: 'On Your Schedule',
                    title: 'Async & Flexible',
                    description: 'Start when ready with a quiet room, clear audio check, and instant submission.',
                  },
                ]}
              />
            </div>
          ) : loading ? (
            <p className="font-mono text-[14px] text-[var(--muted)]">Loading open positions...</p>
          ) : error && !org ? (
            <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-8">
              <h1 className="font-display text-[36px] text-[var(--text)]">Portal unavailable</h1>
              <p className="mt-2 text-[var(--muted)]">{error}</p>
              <Link to="/" className="mt-5 inline-flex r1-btn-secondary no-underline">
                Back to RoundOne AI
              </Link>
            </div>
          ) : (
            <div>
              <div className="border-b border-[var(--border)] pb-8">
                <p className="font-mono text-[12px] uppercase tracking-[0.08em] text-[var(--accent)]">
                  Careers Portal
                </p>
                <h1 className="mt-2 font-display text-[44px] leading-tight text-[var(--text)] md:text-[56px]">
                  {org?.name}
                </h1>
                <div className="mt-3 flex flex-wrap items-center gap-4 font-mono text-[13px] text-[var(--muted)]">
                  {org?.industry && <span>{org.industry}</span>}
                  {org?.country && <span>· {org.country}</span>}
                  {org?.website && (
                    <a
                      href={org.website}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[var(--text)] underline"
                    >
                      <Globe className="h-3.5 w-3.5" /> Website
                    </a>
                  )}
                </div>
              </div>

              {jobs.length === 0 ? (
                <p className="mt-8 text-[16px] text-[var(--muted)]">
                  No open screening roles posted at this time.
                </p>
              ) : (
                <MagicBento
                  className="mt-8"
                  columns={2}
                  minCellWidth={280}
                  rowHeight={240}
                  autoHeight
                  interactive
                  enableTilt={false}
                  intro={false}
                  textAutoHide={false}
                  gap={18}
                  radius={14}
                  items={jobs.map((job) => ({
                    id: job.id,
                    title: job.title,
                    content: (
                      <div className="flex h-full flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between font-mono text-[11px] uppercase text-[var(--muted)]">
                            <span>{job.category || 'Engineering'}</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5" />
                              {job.max_minutes || 20} mins
                            </span>
                          </div>
                          <h2 className="mt-3 font-sans text-[20px] font-semibold text-[var(--text)]">
                            {job.title}
                          </h2>
                          <p className="mt-2 line-clamp-3 text-[14px] leading-[1.6] text-[var(--muted)]">
                            {job.jd_text}
                          </p>
                          {job.skills && (
                            <div className="mt-4 flex flex-wrap gap-1.5">
                              {job.skills
                                .split(',')
                                .slice(0, 5)
                                .map((s) => (
                                  <span
                                    key={s.trim()}
                                    className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--muted)]"
                                  >
                                    {s.trim()}
                                  </span>
                                ))}
                            </div>
                          )}
                        </div>

                        <div className="mt-6">
                          <button
                            type="button"
                            onClick={() => setSelectedJob(job)}
                            className="r1-btn-primary w-full"
                          >
                            <Briefcase className="h-4 w-4" />
                            Apply &amp; start AI screen
                            <ArrowRight className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ),
                  }))}
                />
              )}

              {/* Candidate Quick Apply Modal */}
              {selectedJob && (
                <ModalDialog
                  onCloseRequest={() => setSelectedJob(null)}
                  aria-label="Apply for a role"
                  className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
                >
                  <div className="w-full max-w-[520px] rounded-[14px] border border-[var(--border-strong)] bg-[var(--surface)] p-6">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="font-mono text-[11px] uppercase text-[var(--accent)]">
                          Start First-Round Screen
                        </p>
                        <h3 className="mt-1 text-[20px] font-semibold text-[var(--text)]">
                          {selectedJob.title}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedJob(null)}
                        className="rounded-[6px] p-1 text-[var(--muted)] hover:text-[var(--text)]"
                        aria-label="Close application modal"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </div>

                    {error && (
                      <p className="mt-3 text-[13px]" style={{ color: 'var(--status-red-text)' }}>
                        {error}
                      </p>
                    )}

                    <form onSubmit={handleApplySubmit} className="mt-5 space-y-4">
                      <div>
                        <label className="block font-mono text-[12px] uppercase text-[var(--muted)]">
                          Full Name
                        </label>
                        <input
                          type="text"
                          required
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          className="mt-1 h-[42px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[14px]"
                        />
                      </div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="block font-mono text-[12px] uppercase text-[var(--muted)]">
                            Email
                          </label>
                          <input
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="mt-1 h-[42px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[14px]"
                          />
                        </div>
                        <div>
                          <label className="block font-mono text-[12px] uppercase text-[var(--muted)]">
                            Phone (optional)
                          </label>
                          <input
                            type="tel"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            className="mt-1 h-[42px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[14px]"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block font-mono text-[12px] uppercase text-[var(--muted)]">
                          Brief Resume / Experience Summary
                        </label>
                        <textarea
                          rows={3}
                          value={resumeText}
                          onChange={(e) => setResumeText(e.target.value)}
                          placeholder="Key stacks, recent systems built..."
                          className="mt-1 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3 text-[14px]"
                        />
                      </div>
                      <div className="flex justify-end gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => setSelectedJob(null)}
                          className="r1-btn-secondary"
                        >
                          Cancel
                        </button>
                        <button type="submit" disabled={submitting} className="r1-btn-primary">
                          {submitting ? 'Creating session...' : 'Launch screen'}
                        </button>
                      </div>
                    </form>
                  </div>
                </ModalDialog>
              )}
            </div>
          )}
        </div>
      </section>
    </PageShell>
  );
}
