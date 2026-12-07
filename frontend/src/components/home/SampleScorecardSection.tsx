import { MagicBentoPanel } from '@/components/reactbits/MagicBento';

const SCORECARD_METRICS = [
  { label: 'Communication & clarity', weight: 'Important', score: 94 },
  { label: 'Hands-on problem solving', weight: 'Important', score: 91 },
  { label: 'Role ownership & follow-through', weight: 'Key fit', score: 95 },
  { label: 'Team collaboration', weight: 'Helpful', score: 88 },
] as const;

export function SampleScorecardSection() {
  return (
    <article id="sample-scorecard" aria-labelledby="scorecard-heading" className="min-w-0">
      <MagicBentoPanel className="r1-dusk-scorecard" tone="dark" radius={18} enableSpotlight={false} enableBorderGlow={false}>
        <h2 id="scorecard-heading" className="border-b border-[var(--border)] px-5 py-3 text-sm font-semibold text-[var(--code-text)]">
          Sample interview scorecard
        </h2>
        <div className="p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border)] pb-5">
            <div>
              <h3 className="font-display text-[32px] leading-tight">Elena Vance</h3>
              <p className="text-sm text-[var(--muted)]">Customer Operations Lead</p>
            </div>
            <div>
              <p className="text-sm text-[var(--muted)]">Overall fit</p>
              <p className="font-display text-[36px] leading-none">92 <span className="font-sans text-sm">/ 100</span></p>
            </div>
          </div>
          <figure className="my-5">
            <figcaption className="mb-2 flex flex-wrap justify-between gap-2 text-sm text-[var(--muted)]">
              <span>From the interview</span><span className="font-mono">07:42</span>
            </figcaption>
            <blockquote className="border-l-2 border-[var(--accent)] pl-4 text-[17px] leading-relaxed">
              “Instead of guessing who owned the issue, I called a 10-minute alignment check and shared one clear update so both support and operations stayed on the exact same page.”
            </blockquote>
          </figure>
          <details className="border-t border-[var(--border)] pt-2">
            <summary className="cursor-pointer py-3 text-sm font-semibold">Skills breakdown</summary>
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
          </details>
        </div>
      </MagicBentoPanel>
    </article>
  );
}
