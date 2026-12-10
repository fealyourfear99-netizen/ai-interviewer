import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useDocumentHead } from '@/lib/seo';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { HeroSection } from '@/components/home/HeroSection';
import { HowItWorksSection } from '@/components/home/HowItWorksSection';
import { InterviewDemoSection } from '@/components/home/InterviewDemoSection';
import { CapabilitiesSection } from '@/components/home/CapabilitiesSection';
import { PricingTeaserSection } from '@/components/home/PricingTeaserSection';
import { FaqSection } from '@/components/home/FaqSection';
import { FinalCtaSection } from '@/components/home/FinalCtaSection';

export function HomePage() {
  useDocumentHead({
    title: 'RoundOne AI — First-round interviews and candidate scorecards',
    description:
      'Set up a role, invite candidates to interview by voice or text, and review their answers alongside skill scores.',
  });

  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();

  const handleAction = (actionLabel: string) => {
    if (actionLabel === 'Sign in') {
      navigate(isAuthenticated ? '/app' : '/signin');
      return;
    }
    if (actionLabel === 'Contact sales') {
      navigate('/pricing');
      return;
    }
    navigate(isAuthenticated ? '/app' : '/signup');
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SiteHeader onActionPreview={handleAction} />

      <main>
        <HeroSection onStartTrial={() => handleAction('Start free trial')} />
        <HowItWorksSection />
        <InterviewDemoSection />
        <CapabilitiesSection />
        <PricingTeaserSection onActionPreview={handleAction} />
        <FaqSection />
        <FinalCtaSection onStartTrial={() => handleAction('Start free trial')} />
      </main>

      <SiteFooter />
    </div>
  );
}
