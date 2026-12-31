import { useMainPage, pageMeta } from '@/lib/mainPages';
import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useDocumentHead } from '@/lib/seo';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { HeroSection } from '@/components/home/HeroSection';
import { revealOnPage } from '@/components/home/pageTurn';
import { InterviewStory } from '@/components/home/InterviewStory';
import { PricingTeaserSection } from '@/components/home/PricingTeaserSection';
import { FaqSection } from '@/components/home/FaqSection';

export function HomePage() {
  const copy = useMainPage('/');
  useDocumentHead({
    title: 'AI interviews and candidate scorecards | FlexHire',
    description:
      'Invite candidates to a first interview by voice or text. Read their answers and decide who you’d like to meet.',
    ...pageMeta(copy),
  });

  const navigate = useNavigate();
  const { hash, key, state, search } = useLocation();
  useEffect(() => {
    const section = hash ? hash.slice(1) : state?.homeSection;
    if (typeof section !== 'string' || !section) return;
    const target = document.getElementById(section);
    if (!target) return;
    if (hash) {
      // Convert old bookmarks without dropping attribution or invitation parameters.
      navigate(
        { pathname: '/', search },
        { replace: true, state: { ...state, homeSection: section } },
      );
      return;
    }
    const frame = requestAnimationFrame(() => {
      const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth';
      const page = target.closest<HTMLElement>('.fh-book[data-bound] .fh-page');
      if (page && page !== target) revealOnPage(target, page, behavior);
      else target.scrollIntoView({ block: 'start', behavior });
    });
    return () => cancelAnimationFrame(frame);
  }, [hash, key, navigate, state, search]);
  const { isAuthenticated } = useAuth();

  const startTrial = () => navigate(isAuthenticated ? '/app' : '/signup');

  return (
    <div className="fh-home min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SiteHeader />

      <main>
        <HeroSection copy={copy} onStartTrial={startTrial} />
        {copy.content && (
          <div className="r1-container whitespace-pre-line break-words py-8">{copy.content}</div>
        )}
        <InterviewStory onStartTrial={startTrial} />
        <PricingTeaserSection />
        <FaqSection />
      </main>

      <SiteFooter />
    </div>
  );
}
