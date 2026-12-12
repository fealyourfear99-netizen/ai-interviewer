import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Eye, Lock } from 'lucide-react';
import { PageShell } from '@/components/layout/PageShell';
import { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import {
  CandidateDossierView,
  type DossierInterview,
  type DossierReportData,
  type DossierTurn,
} from '@/components/app/CandidateDossierView';
import { apiFetch } from '@/lib/api';
import { useDocumentHead } from '@/lib/seo';

interface ShareResponse {
  success: boolean;
  hidePii: boolean;
  expiresAt: string;
  viewCount: number;
  interview: DossierInterview;
  report: DossierReportData | null;
  turns: DossierTurn[];
}

export function ShareScorecardPage() {
  const { token: paramToken } = useParams<{ token?: string }>();
  const [searchParams] = useSearchParams();
  const shareToken = paramToken || searchParams.get('token') || '';

  const [data, setData] = useState<ShareResponse | null>(null);
  const [loading, setLoading] = useState(Boolean(shareToken));
  const [error, setError] = useState('');

  useDocumentHead({
    title: data?.interview?.candidate_name
      ? `${data.interview.candidate_name} Shared scorecard — FlexHire`
      : 'Shared Evaluation Dossier — FlexHire',
    description: 'Read the shared interview scorecard and the evidence behind each score.',
  });

  useEffect(() => {
    if (!shareToken) {
      setLoading(false);
      setError('No share token was included in this URL.');
      return;
    }
    setLoading(true);
    apiFetch<ShareResponse>(`/public/share/${encodeURIComponent(shareToken)}`, {
      skipAuth: true,
    })
      .then((res) => setData(res))
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Share link is invalid or has expired.');
      })
      .finally(() => setLoading(false));
  }, [shareToken]);

  return (
    <PageShell>
      <section className="py-12 md:py-16">
        <div className="r1-container">
          {loading ? (
            <p className="font-mono text-[14px] text-[var(--muted)]">
              Opening the shared scorecard…
            </p>
          ) : error || !data ? (
            <MagicBentoPanel className="mx-auto max-w-[520px]" bodyClassName="p-8 text-center" radius={12}>
              <Lock className="mx-auto h-7 w-7 text-[var(--accent)]" />
              <h1 className="mt-4 font-display text-[34px] text-[var(--text)]">
                This scorecard is unavailable
              </h1>
              <p className="mt-2 text-[15px] text-[var(--muted)]">{error}</p>
              <Link to="/" className="mt-6 inline-flex r1-btn-secondary no-underline">
                Return home
              </Link>
            </MagicBentoPanel>
          ) : (
            <div className="space-y-6">
              <h1 className="font-display text-[40px] leading-tight">Candidate scorecard</h1>
              <MagicBentoPanel
                radius={10}
                bodyClassName="flex flex-wrap items-center justify-between gap-3 px-4 py-3 font-mono text-[12px] text-[var(--muted)]"
              >
                <span>Read-only scorecard. Expires {new Date(data.expiresAt).toLocaleString()}</span>
                <span className="inline-flex items-center gap-1.5 text-[var(--text)]">
                  <Eye className="h-3.5 w-3.5 text-[var(--accent)]" />
                  {data.viewCount} views
                </span>
              </MagicBentoPanel>

              <CandidateDossierView
                interview={data.interview}
                report={data.report}
                turns={data.turns || []}
                hidePii={data.hidePii}
              />
            </div>
          )}
        </div>
      </section>
    </PageShell>
  );
}
