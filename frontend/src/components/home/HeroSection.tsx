import { SampleScorecardSection } from './SampleScorecardSection';

export function HeroSection({ onStartTrial }: { onStartTrial: () => void }) {
  return (
    <section id="top" aria-labelledby="hero-heading" className="r1-dusk-hero border-b border-[var(--border)]">
      <div className="r1-container grid items-center gap-8 py-10 md:grid-cols-[minmax(0,4fr)_minmax(0,5fr)] md:gap-12 md:py-20">
        <div className="r1-dusk-intro min-w-0">
          <h1 id="hero-heading" className="max-w-[14ch] text-balance font-display text-[44px] leading-[1.03] lg:text-[60px]">
            First-round interviews your team can review
          </h1>
          <p className="mt-4 max-w-[42ch] text-[18px] leading-relaxed text-[var(--muted)]">
            Choose the skills to assess. Candidates answer by voice or text. Review their answers and scores before deciding who moves forward.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button type="button" onClick={onStartTrial} className="r1-btn-primary">
              Start free trial
            </button>
            <a href="#how-it-works" className="r1-btn-secondary">How it works</a>
          </div>
        </div>
        <SampleScorecardSection />
      </div>
    </section>
  );
}
