import { ModalDialog } from '@/components/ModalDialog';
import { useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, Mail, MessageSquare, Plus, Send, Trash2, X } from 'lucide-react';
import PillNav from '@/components/reactbits/PillNav';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import type { JobRecord } from '@/types/app';

interface DispatchCandidateItem {
  id: string;
  name: string;
  email: string;
  phone: string;
}

interface DispatchResultRow {
  candidate_name?: string;
  email?: string;
  phone?: string;
  inviteUrl?: string;
  token?: string;
  whatsappUrl?: string;
  wa_direct_link?: string;
  email_method?: string;
  mailto_url?: string;
}

interface ShareJobModalProps {
  job: JobRecord;
  onClose: () => void;
  onDispatched?: () => void;
}

function buildPortableParam(job: JobRecord, orgId?: string, orgName?: string): string {
  try {
    const compact = {
      title: job.title,
      skills: job.skills,
      category: job.category,
      max_minutes: job.max_minutes,
      max_questions: job.max_questions,
      interview_type: job.interview_type,
      question_mode: job.question_mode,
      custom_questions: job.custom_questions,
      leetcode_problem: job.leetcode_problem,
      org_id: job.org_id || orgId || 'org_default',
      company_name: orgName || job.company_name || 'Technical Hiring Team',
    };
    return '&d=' + btoa(unescape(encodeURIComponent(JSON.stringify(compact))));
  } catch {
    return '';
  }
}

export function ShareJobModal({ job, onClose, onDispatched }: ShareJobModalProps) {
  const { org } = useAuth();
  const [tab, setTab] = useState<'direct' | 'dispatch'>('direct');
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  // Dispatch queue state
  const [nameInput, setNameInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [queue, setQueue] = useState<DispatchCandidateItem[]>([]);
  const [sendEmail, setSendEmail] = useState(true);
  const [sendWhatsapp, setSendWhatsapp] = useState(true);
  const [expiryMinutes, setExpiryMinutes] = useState(1440);
  const [dispatching, setDispatching] = useState(false);
  const [results, setResults] = useState<DispatchResultRow[]>([]);

  const portable = useMemo(
    () => buildPortableParam(job, org?.id, org?.name),
    [job, org?.id, org?.name],
  );
  const baseDirectUrl = `${window.location.origin}/interview?job=${encodeURIComponent(job.id)}${portable}`;

  const copyUrl = async (url: string, label: string) => {
    await navigator.clipboard?.writeText(url);
    setToast(`${label} copied to clipboard.`);
    setTimeout(() => setToast(''), 3500);
  };

  const addToQueue = () => {
    const name = nameInput.trim();
    const email = emailInput.trim();
    const phone = phoneInput.trim();
    if (!email && !phone) {
      setError('Enter at least an email or WhatsApp phone number.');
      return;
    }
    setError('');
    setQueue((prev) => [
      ...prev,
      {
        id: `q_${Date.now()}_${prev.length}`,
        name: name || (email ? email.split('@')[0] : 'Candidate'),
        email,
        phone,
      },
    ]);
    setNameInput('');
    setEmailInput('');
    setPhoneInput('');
  };

  const submitBatch = async () => {
    if (queue.length === 0) return;
    const channel =
      sendEmail && sendWhatsapp ? 'both' : sendEmail ? 'email' : sendWhatsapp ? 'whatsapp' : '';
    if (!channel) {
      setError('Select Email or WhatsApp.');
      return;
    }
    setDispatching(true);
    setError('');
    try {
      const res = await apiFetch<{ results?: DispatchResultRow[]; candidates?: DispatchResultRow[] }>(
        `/jobs/${encodeURIComponent(job.id)}/dispatch-batch`,
        {
          method: 'POST',
          body: JSON.stringify({
            candidates: queue,
            channel,
            link_timer_minutes: expiryMinutes,
            expiresInMinutes: expiryMinutes,
          }),
        },
      );
      setResults(res.results || res.candidates || []);
      setQueue([]);
      setToast('Batch invitations dispatched cleanly.');
      onDispatched?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Batch dispatch failed');
    } finally {
      setDispatching(false);
    }
  };

  return (
    <ModalDialog
      onCloseRequest={onClose}
      aria-label="Share interview"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="max-h-[90vh] w-full max-w-[740px] overflow-y-auto rounded-[14px] border border-[var(--border-strong)] bg-[var(--surface)] p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] uppercase text-[var(--accent)]">
              Candidate Link &amp; Multi-Channel Dispatch
            </p>
            <h2 className="mt-1 font-display text-[28px] leading-tight text-[var(--text)]">
              {job.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share modal"
            className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--bg)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 border-b border-[var(--border)] pb-3">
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
            ariaLabel="Share and dispatch mode"
            activeValue={tab}
            items={[
              { value: 'direct', label: 'Public Apply & Tracking Links' },
              {
                value: 'dispatch',
                label: `Email & WhatsApp Dispatch Queue (${queue.length})`,
              },
            ]}
            onValueChange={(nextTab) => setTab(nextTab as typeof tab)}
          />
        </div>

        {toast && (
          <div
            className="mt-3 flex items-center gap-1.5 rounded-[8px] px-3 py-2 font-mono text-[12px]"
            style={{ color: 'var(--status-green-text)', backgroundColor: 'var(--status-green-bg)' }}
          >
            <Check className="h-3.5 w-3.5" /> {toast}
          </div>
        )}
        {error && (
          <div
            className="mt-3 rounded-[8px] px-3 py-2 font-mono text-[12px]"
            style={{ color: 'var(--status-red-text)', backgroundColor: 'var(--status-red-bg)' }}
          >
            {error}
          </div>
        )}

        {tab === 'direct' ? (
          <div className="mt-5 space-y-5">
            <div>
              <label className="block font-mono text-[11px] uppercase text-[var(--muted)]">
                Direct Candidate Self-Registration URL
              </label>
              <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  readOnly
                  value={baseDirectUrl}
                  className="h-[40px] flex-1 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 font-mono text-[12px]"
                />
                <button
                  type="button"
                  onClick={() => copyUrl(baseDirectUrl, 'Direct candidate URL')}
                  className="r1-btn-primary h-[40px] px-4 text-[13px]"
                >
                  <Copy className="h-3.5 w-3.5" /> Copy
                </button>
                <a
                  href={baseDirectUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="r1-btn-secondary h-[40px] px-3 text-[13px] no-underline"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Open
                </a>
              </div>
            </div>

            <div>
              <p className="font-mono text-[11px] uppercase text-[var(--muted)]">
                Source Tracking Links (Attribution automatically saved to Roster)
              </p>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {[
                  { source: 'linkedin', label: 'LinkedIn Post Link' },
                  { source: 'job_board', label: 'Job Board Link' },
                  { source: 'campus', label: 'Campus Drive Link' },
                ].map((ch) => (
                  <button
                    key={ch.source}
                    type="button"
                    onClick={() =>
                      copyUrl(
                        `${window.location.origin}/interview?job=${encodeURIComponent(job.id)}&source=${ch.source}${portable}`,
                        ch.label,
                      )
                    }
                    className="flex items-center justify-between rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-[13px] hover:border-[var(--border-strong)]"
                  >
                    <span>{ch.label}</span>
                    <Copy className="h-3.5 w-3.5 text-[var(--accent)]" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="Full Name"
                className="h-[38px] rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[13px] sm:col-span-3"
              />
              <input
                type="email"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="candidate@email.com"
                className="h-[38px] rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[13px] sm:col-span-4"
              />
              <input
                type="tel"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="+919876543210"
                className="h-[38px] rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[13px] sm:col-span-3"
              />
              <button
                type="button"
                onClick={addToQueue}
                className="r1-btn-secondary h-[38px] px-3 text-[12px] sm:col-span-2"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </div>

            {queue.length > 0 && (
              <div className="divide-y divide-[var(--border)] rounded-[8px] border border-[var(--border)] bg-[var(--bg)] text-[13px]">
                {queue.map((c) => (
                  <div key={c.id} className="flex items-center justify-between gap-2 px-3 py-2">
                    <div className="min-w-0">
                      <strong>{c.name}</strong>{' '}
                      <span className="font-mono text-[11px] text-[var(--muted)]">
                        {[c.email, c.phone].filter(Boolean).join(' · ')}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setQueue((prev) => prev.filter((x) => x.id !== c.id))}
                      aria-label={`Remove ${c.name}`}
                      className="text-[var(--muted)] hover:text-[var(--status-red-text)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3 text-[13px]">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={sendEmail}
                    onChange={(e) => setSendEmail(e.target.checked)}
                  />
                  <Mail className="h-3.5 w-3.5 text-[var(--accent)]" /> Email
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={sendWhatsapp}
                    onChange={(e) => setSendWhatsapp(e.target.checked)}
                  />
                  <MessageSquare className="h-3.5 w-3.5 text-[var(--status-green-text)]" /> WhatsApp
                </label>
                <select
                  value={expiryMinutes}
                  onChange={(e) => setExpiryMinutes(Number(e.target.value))}
                  aria-label="Invite expiry window"
                  className="h-[32px] rounded border border-[var(--border)] bg-[var(--surface)] px-2 font-mono text-[11px]"
                >
                  <option value={60}>Expires in 60 min</option>
                  <option value={1440}>Expires in 24 hrs</option>
                  <option value={4320}>Expires in 3 days</option>
                  <option value={10080}>Expires in 7 days</option>
                </select>
              </div>
              <button
                type="button"
                disabled={queue.length === 0 || dispatching}
                onClick={submitBatch}
                className="r1-btn-primary h-[36px] px-4 text-[13px] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {dispatching ? 'Dispatching...' : `Dispatch (${queue.length})`}
              </button>
            </div>

            {results.length > 0 && (
              <div className="space-y-2 border-t border-[var(--border)] pt-3">
                <p className="font-mono text-[11px] uppercase text-[var(--muted)]">
                  Dispatched Links &amp; Channels
                </p>
                {results.map((r, i) => (
                  <div
                    key={i}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3 text-[12px]"
                  >
                    <div>
                      <strong>{r.candidate_name || 'Candidate'}</strong>
                      <p className="font-mono text-[11px] text-[var(--muted)]">
                        {[r.email, r.phone].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {(r.whatsappUrl || r.wa_direct_link) && (
                        <a
                          href={r.whatsappUrl || r.wa_direct_link}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded border px-2.5 py-1 font-mono text-[11px] no-underline"
                          style={{
                            color: 'var(--status-green-text)',
                            borderColor: 'var(--status-green-text)',
                          }}
                        >
                          WhatsApp Web
                        </a>
                      )}
                      {r.mailto_url && (
                        <a
                          href={r.mailto_url}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded border border-[var(--border)] px-2.5 py-1 font-mono text-[11px] no-underline"
                        >
                          Open Mail
                        </a>
                      )}
                      {r.token && (
                        <button
                          type="button"
                          onClick={() =>
                            copyUrl(
                              `${window.location.origin}/interview/${encodeURIComponent(r.token || '')}`,
                              'Invite URL',
                            )
                          }
                          className="rounded border border-[var(--border)] px-2.5 py-1 font-mono text-[11px]"
                        >
                          Copy URL
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </ModalDialog>
  );
}
