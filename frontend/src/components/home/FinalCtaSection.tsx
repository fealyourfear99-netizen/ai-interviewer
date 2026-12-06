import { ArrowRight } from 'lucide-react';
import { RevealBlock } from '@/components/home/RevealBlock';
import { MagicBentoPanel } from '@/components/reactbits/MagicBento';

interface FinalCtaSectionProps {
  onStartTrial: () => void;
}

export function FinalCtaSection({ onStartTrial }: FinalCtaSectionProps) {
  return (
    <section className="r1-section bg-[var(--bg)]" aria-labelledby="cta-heading">
      <div className="r1-container">
        <RevealBlock>
          <MagicBentoPanel
            tone="dark"
            radius={14}
            bodyClassName="flex flex-col justify-between gap-8 p-8 md:flex-row md:items-center md:p-12"
            style={{
              color: 'var(--code-text)',
            }}
          >
            <div className="max-w-[54ch]">
              <p
                className="font-mono text-[11px] uppercase tracking-[0.08em]"
                style={{ color: 'var(--accent-on-dark)' }}
              >
                Start free today
              </p>
              <h2
                id="cta-heading"
                className="mt-2 font-display text-[36px] leading-[1.06] tracking-[-0.02em] md:text-[46px]"
                style={{ color: 'var(--code-text)' }}
              >
                Ready to stop juggling manual{' '}
                <em className="italic" style={{ color: 'var(--accent-on-dark)' }}>
                  screens?
                </em>
              </h2>
              <p className="mt-3 text-[16px] leading-[1.6]" style={{ color: 'var(--code-muted)' }}>
                Start with 10 free interviews, send your first link in two minutes, and see how
                calm hiring can feel.
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-3">
              <button type="button" onClick={onStartTrial} className="r1-btn-primary">
                Try 10 interviews free
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <a
                href="#sample-scorecard"
                className="inline-flex h-[44px] items-center justify-center rounded-[8px] border border-white/20 px-4.5 text-[15px] font-medium no-underline transition-colors hover:bg-white/10"
                style={{ color: 'var(--code-text)' }}
              >
                See sample scorecard
              </a>
            </div>
          </MagicBentoPanel>
        </RevealBlock>
      </div>
    </section>
  );
}
