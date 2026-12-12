import { InterviewWorkflow } from '@/components/InterviewWorkflow';
import { RevealBlock } from './RevealBlock';

export function HowItWorksSection() {
  return (
    <section id="how-it-works" className="r1-section border-b border-[var(--border)]" aria-labelledby="how-heading">
      <div className="r1-container">
        <RevealBlock className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-12">
          <h2 id="how-heading" className="font-display text-[38px] leading-tight md:text-[46px]">
            From interview invitation to hiring decision
          </h2>
          <InterviewWorkflow />
        </RevealBlock>
      </div>
    </section>
  );
}
