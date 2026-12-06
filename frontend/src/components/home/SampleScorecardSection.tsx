import { CheckCircle2, Clock, Quote, ShieldCheck } from 'lucide-react';
import { RevealBlock } from '@/components/home/RevealBlock';
import { MagicBentoPanel } from '@/components/reactbits/MagicBento';

const SCORECARD_METRICS = [
  { label: 'Communication & clarity', weight: 'Important', score: 94 },
  { label: 'Hands-on problem solving', weight: 'Important', score: 91 },
  { label: 'Role ownership & follow-through', weight: 'Key fit', score: 95 },
  { label: 'Team collaboration', weight: 'Helpful', score: 88 },
] as const;

const VERIFICATION_CHECKS = [
  { label: 'Microphone & voice clarity', value: 'Clear audio', ok: true },
  { label: 'Questions completed', value: 'All 6 answered', ok: true },
  { label: 'Single active browser tab', value: 'Verified', ok: true },
  { label: 'Ready for manager review', value: 'Yes · Shareable link', ok: true },
] as const;

export function SampleScorecardSection() {
  return (
    <section
      id="sample-scorecard"
      className="r1-section border-b border-[var(--border)] bg-[var(--bg)]"
      aria-labelledby="scorecard-heading"
    >
      <div className="r1-container">
        <RevealBlock className="max-w-[65ch]">
          <p className="font-mono text-[12px] uppercase tracking-[0.08em] text-[var(--accent)]">
            Sample Scorecard
          </p>
          <h2
            id="scorecard-heading"
            className="mt-2.5 font-display text-[38px] leading-[1.06] tracking-[-0.02em] text-[var(--text)] md:text-[46px]"
          >
            Clear scorecards anyone on your team can{' '}
            <em className="italic" style={{ color: 'var(--accent)' }}>
              trust.
            </em>
          </h2>
          <p className="mt-3 text-[17px] leading-[1.6] text-[var(--muted)]">
            No confusing numbers or guesswork. See how a candidate scored, read what they actually
            said, and decide who moves forward in under a minute.
          </p>
        </RevealBlock>

        <RevealBlock className="mt-10" delayIndex={1}>
          <MagicBentoPanel radius={12}>
            {/* Top summary bar */}
            <div
              className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-6 py-2.5 text-[12px]"
              style={{ backgroundColor: 'var(--code-surface)', color: 'var(--code-muted)' }}
            >
              <span className="font-medium text-[var(--code-text)]">Candidate Summary Report</span>
              <span className="inline-flex items-center gap-2 whitespace-nowrap">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                18 mins completed
              </span>
            </div>

            {/* Candidate Header */}
            <div className="flex flex-col justify-between gap-4 border-b border-[var(--border)] bg-[var(--surface-subtle)] px-6 py-5 md:flex-row md:items-center">
              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <h3 className="font-display text-[30px] leading-none font-normal text-[var(--text)]">
                    Elena Vance
                  </h3>
                  <span className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-0.5 text-[12px] font-medium text-[var(--muted)]">
                    Customer Operations Lead
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div className="text-left md:text-right">
                  <span className="block text-[12px] text-[var(--muted)]">Overall fit</span>
                  <span className="font-display text-[36px] leading-none text-[var(--text)] tabular-nums">
                    92
                    <span className="font-mono text-[14px] text-[var(--muted)]"> / 100</span>
                  </span>
                </div>
                <span
                  className="inline-flex items-center rounded-full px-3.5 py-1.5 text-[12px] font-semibold"
                  style={{
                    color: 'var(--status-green-text)',
                    backgroundColor: 'var(--status-green-bg)',
                  }}
                >
                  Recommended
                </span>
              </div>
            </div>

            {/* Dossier Content */}
            <div className="grid grid-cols-1 lg:grid-cols-12">
              <div className="border-b border-[var(--border)] p-6 lg:col-span-6 lg:border-r lg:border-b-0">
                <h4 className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--muted)]">
                  Skills breakdown
                </h4>

                <div className="mt-5 space-y-4">
                  {SCORECARD_METRICS.map((item) => (
                    <div key={item.label}>
                      <div className="mb-1.5 flex items-center justify-between text-[14px]">
                        <span className="text-[var(--text)]">
                          {item.label}{' '}
                          <span className="text-[12px] text-[var(--muted)]">({item.weight})</span>
                        </span>
                        <span className="font-mono font-semibold text-[var(--text)] tabular-nums">
                          {item.score}%
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${item.score}%`, backgroundColor: 'var(--accent)' }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-6 rounded-[10px] border-l-2 border-[var(--accent)] bg-[var(--bg)] p-4">
                  <p className="text-[12px] font-semibold text-[var(--muted)]">
                    Quick takeaway for your hiring manager
                  </p>
                  <p className="mt-1.5 text-[14px] leading-[1.6] text-[var(--text)]">
                    Gave clear, step-by-step examples of calming upset customers, organizing team
                    handoffs, and hitting weekly targets without micromanagement.
                  </p>
                </div>
              </div>

              <div className="flex flex-col justify-between p-6 lg:col-span-6">
                <div>
                  <h4 className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--muted)]">
                    What the candidate said
                  </h4>

                  <blockquote className="mt-4 rounded-[10px] border border-[var(--border)] bg-[var(--bg)] p-4">
                    <div className="mb-2 flex items-center justify-between text-[12px]">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text)]">
                        <Quote className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                        Highlight answer
                      </span>
                      <span className="text-[var(--muted)]">07:42</span>
                    </div>
                    <p className="text-[14px] leading-[1.6] text-[var(--text)]">
                      &ldquo;Instead of guessing who owned the issue, I{' '}
                      <span
                        className="rounded-[3px] px-1"
                        style={{ backgroundColor: 'var(--highlight-bg)' }}
                      >
                        called a 10-minute alignment check and shared one clear update
                      </span>{' '}
                      so both support and operations stayed on the exact same page.&rdquo;
                    </p>
                  </blockquote>

                  <h4 className="mt-6 font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--muted)]">
                    Session check
                  </h4>

                  <div className="mt-3 divide-y divide-[var(--border)] rounded-[10px] border border-[var(--border)] bg-[var(--bg)]">
                    {VERIFICATION_CHECKS.map((check) => (
                      <div
                        key={check.label}
                        className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px]"
                      >
                        <span className="text-[var(--muted)]">{check.label}</span>
                        <span
                          className="inline-flex items-center gap-1.5 font-medium"
                          style={{ color: 'var(--status-green-text)' }}
                        >
                          {check.ok ? (
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {check.value}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </MagicBentoPanel>
        </RevealBlock>
      </div>
    </section>
  );
}
