import { useNavigate } from 'react-router-dom';
import { InterviewOffers } from '@/components/InterviewOffers';
import { useAuth } from '@/contexts/AuthContext';

export function PricingTeaserSection({ standalone = false }: { standalone?: boolean }) {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const Heading = standalone ? 'h1' : 'h2';
  return (
    <section id="pricing" aria-labelledby="pricing-heading" className="r1-section border-b border-[var(--border)]">
      <div className="r1-container">
        <Heading id="pricing-heading" className="font-display text-4xl tracking-tight md:text-5xl">Interview pricing</Heading>
        <p className="mt-3 text-[var(--muted)]">Buy a single interview or a prepaid pack. Hiring teams can also choose Plus or Pro in workspace billing.</p>
        <InterviewOffers onChoose={offer => {
          const checkoutPath = '/app/billing?quantity=' + offer.quantity;
          navigate(isAuthenticated ? checkoutPath : '/signup?next=' + encodeURIComponent(checkoutPath));
        }} />
      </div>
    </section>
  );
}
