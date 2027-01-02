import { useNavigate } from 'react-router-dom';
import { InterviewOffers } from '@/components/billing/InterviewOffers';
import { useAuth } from '@/contexts/AuthContext';

export function PricingTeaserSection({
  copy,
  standalone = false,
}: {
  copy?: import('@/lib/mainPages').MainCopy;
  standalone?: boolean;
}) {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const Heading = standalone ? 'h1' : 'h2';
  return (
    <section
      id="pricing"
      aria-labelledby="pricing-heading"
      className="fh-prices r1-section border-b border-[var(--border)]"
    >
      <div className="r1-container">
        <Heading id="pricing-heading" className="font-display text-4xl tracking-tight md:text-5xl">
          {copy?.title ??
            (standalone ? (
              'Interview pricing'
            ) : (
              <>
                How many <em>interviews</em> do you need?
              </>
            ))}
        </Heading>
        <p className="mt-3 text-[var(--muted)]">
          {copy?.summary ?? 'Enter a quantity or compare packs. All prices are in USD.'}
        </p>
        {copy?.content && <p className="mt-4 whitespace-pre-line break-words">{copy.content}</p>}
        <InterviewOffers
          onChoose={(offer) => {
            const checkoutPath = '/app/billing?quantity=' + offer.quantity;
            navigate(
              isAuthenticated ? checkoutPath : '/signup?next=' + encodeURIComponent(checkoutPath),
            );
          }}
        />
      </div>
    </section>
  );
}
