import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, KeyRound, Lock, MicOff } from 'lucide-react';
import { PageShell } from '@/components/layout/PageShell';
import MagicBento, { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import { apiFetch } from '@/lib/api';
import { useDocumentHead } from '@/lib/seo';

interface HealthStatus {
  status: string;
  checks?: {
    sqlite?: { connected: boolean };
    postgres?: { connected: boolean; configured: boolean };
    email?: { configured: boolean; provider?: string };
  };
}

export function AboutPage() {
  useDocumentHead({
    title: 'How interview scoring works — RoundOne AI',
    description:
      'Learn how RoundOne AI enforces quote-verified AI scoring, zero audio storage privacy, AES-256-GCM BYOK encryption, and human-in-the-loop accountability.',
  });

  const [health, setHealth] = useState<HealthStatus | null>(null);

  useEffect(() => {
    apiFetch<HealthStatus>('/health', { skipAuth: true })
      .then((res) => setHealth(res))
      .catch(() => {});
  }, []);

  return (
    <PageShell>
      <section className="r1-section border-b border-[var(--border)]">
        <div className="r1-container">
          <h1 className="mt-2.5 max-w-[18ch] font-display text-[44px] leading-[1.03] tracking-[-0.02em] text-[var(--text)] md:text-[60px]">
            How RoundOne scores interviews
          </h1>
          <p className="mt-4 max-w-[60ch] text-[17px] leading-[1.6] text-[var(--muted)]">
            RoundOne organizes interview answers by skill and suggests scores. Recruiters review the transcript and any completed exercises before deciding who moves forward.
          </p>

          <MagicBento
            className="mt-12"
            columns={3}
            minCellWidth={230}
            rowHeight={200}
            autoHeight
            interactive
            enableTilt
            enableMagnetism
            textAutoHide={false}
            gap={14}
            radius={14}
            items={[
              {
                id: 'zero-audio',
                label: 'Privacy-First Media',
                icon: <MicOff className="h-4 w-4 text-[var(--accent)]" />,
                title: 'How voice answers are stored',
                description:
                  'RoundOne keeps the interview transcript so the hiring team can review spoken answers.',
              },
              {
                id: 'byok-vault',
                label: 'Enterprise Security',
                icon: <KeyRound className="h-4 w-4 text-[var(--accent)]" />,
                title: 'Your organization’s AI key',
                description:
                  'Workspace owners can add or remove an encrypted Gemini API key in Settings.',
              },
              {
                id: 'quote-verified',
                label: 'Audit Trail',
                icon: <Lock className="h-4 w-4 text-[var(--accent)]" />,
                title: 'Quote-verified scoring',
                description:
                  'RoundOne checks quoted passages against the transcript so reviewers can find the answers behind a score.',
              },
            ]}
          />

          {/* Live Runtime Status */}
          <MagicBentoPanel className="mt-12" bodyClassName="p-6" radius={12}>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-sans text-[18px] font-semibold text-[var(--text)]">
                  Service status
                </h2>
                <p className="mt-1 text-[14px] text-[var(--muted)]">
                  Connection status when you opened this page.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 font-mono text-[12px]">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-semibold"
                  style={{
                    color: 'var(--status-green-text)',
                    backgroundColor: 'var(--status-green-bg)',
                  }}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  API {health?.status === 'ok' ? 'OK' : 'CHECKING'}
                </span>
                {health?.checks?.postgres?.connected && (
                  <span className="rounded-full border border-[var(--border)] px-3 py-1 text-[var(--text)]">
                    Supabase Postgres Connected
                  </span>
                )}
              </div>
            </div>

            <div className="mt-6 flex flex-wrap gap-3 border-t border-[var(--border)] pt-5">
              <Link to="/signup" className="r1-btn-primary no-underline">
                Start free trial <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/privacy" className="r1-btn-secondary no-underline">
                Read the privacy notice
              </Link>
            </div>
          </MagicBentoPanel>
        </div>
      </section>
    </PageShell>
  );
}
