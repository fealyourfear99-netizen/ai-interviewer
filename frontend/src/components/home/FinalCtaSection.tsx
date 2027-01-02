import { TermsLink } from '@/components/layout/PrivacyLink';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';

export function FinalCtaSection({ onStartTrial }: { onStartTrial: () => void }) {
  const { isAuthenticated } = useAuth();
  return (
    <section id="get-started" className="fh-finale" aria-labelledby="cta-heading">
      <div className="r1-container">
        <img
          src={new URL('../../assets/interview-at-home.webp', import.meta.url).href}
          loading="lazy"
          alt="Priya answering while the recruiter reviews her scorecard"
          width="1600"
          height="580"
        />
        <h2 id="cta-heading">
          Ready to run your <em>first interview?</em>
        </h2>
        <p>Choose a role, review the questions and test the link before sharing it.</p>
        <div className="flex flex-wrap justify-center items-center gap-4">
          <button type="button" onClick={onStartTrial} className="r1-btn-primary">
            {isAuthenticated ? 'Open workspace' : 'Start for free'}{' '}
            <ArrowRight size={16} aria-hidden="true" />
          </button>
          <TermsLink />
          <Link to="/pricing" className="fh-text-link">
            View pricing
          </Link>
        </div>
      </div>
    </section>
  );
}
