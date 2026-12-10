import { Link } from 'react-router-dom';
import { RevealBlock } from '@/components/home/RevealBlock';

interface PricingTeaserSectionProps {
  onActionPreview: (actionLabel: string) => void;
}

export function PricingTeaserSection({ onActionPreview }: PricingTeaserSectionProps) {
  return (
    <section id="pricing" className="r1-section border-b border-[var(--border)] bg-[var(--surface)]" aria-labelledby="pricing-heading">
      <div className="r1-container">
        <RevealBlock className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-[54ch]">
            <h2 id="pricing-heading" className="font-display text-[38px] leading-[1.06] md:text-[46px]">
              Interview plans and pricing
            </h2>
            <p className="mt-3 text-[16px] leading-[1.6] text-[var(--muted)]">
              One completed interview uses one credit. Choose a bundle by interview length and quantity, or compare subscriptions for ongoing hiring.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="r1-btn-primary" onClick={() => onActionPreview('Start free trial')}>
              Start free trial
            </button>
            <Link to="/pricing" className="r1-btn-secondary">Compare plans and prices</Link>
          </div>
        </RevealBlock>
      </div>
    </section>
  );
}
