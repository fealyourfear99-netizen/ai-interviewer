import { SectionLink } from '../layout/SectionLink';
import { useEffect, useRef, useState } from 'react';

import { ArrowRight, ChevronRight, ClipboardList, FileCheck2, AudioLines } from 'lucide-react';

const steps = [
  {
    title: 'Choose a role',
    hint: 'Edit the questions in a template.',
    preview: 'Customer support',
    icon: ClipboardList,
    action: 'Browse templates',
    section: 'capabilities',
  },
  {
    title: 'Invite a candidate',
    hint: 'Send a link by email or WhatsApp.',
    preview: 'Priya can speak or type',
    icon: AudioLines,
    action: 'Hear the interview',
    section: 'sample-answer',
  },
  {
    title: 'Review the answers',
    hint: 'Check the AI scores against the transcript.',
    preview: 'Priya scored 86/100',
    icon: FileCheck2,
    action: 'See the scorecard',
    section: 'sample-scorecard',
  },
];

export function HowItWorksSection() {
  const figure = useRef<HTMLElement>(null);
  const [nearby, setNearby] = useState(false);
  useEffect(() => {
    if (!figure.current || !('IntersectionObserver' in window)) {
      setNearby(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setNearby(true);
          observer.disconnect();
        }
      },
      { rootMargin: '160px 0px' },
    );
    observer.observe(figure.current);
    return () => observer.disconnect();
  }, []);
  const [selected, setSelected] = useState(0);
  const { preview, icon: Icon, action, section } = steps[selected];
  return (
    <section className="fh-process" aria-labelledby="how-it-works-heading">
      <div>
        <h2 id="how-it-works-heading">
          Your first AI interview <em>in three steps.</em>
        </h2>
        <ol>
          {steps.map(({ title, hint }, index) => (
            <li key={title}>
              <button
                type="button"
                aria-pressed={selected === index}
                aria-controls="interview-step-preview"
                onClick={() => setSelected(index)}
              >
                <span aria-hidden="true">{index + 1}</span>
                <span>
                  <strong>{title}</strong>
                  <small>{hint}</small>
                </span>
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ol>
      </div>
      <figure ref={figure} className="fh-invite">
        <img
          width="1402"
          height="1122"
          alt="Priya answering the first interview question at home"
          style={{ visibility: nearby ? 'visible' : 'hidden' }}
          decoding="async"
          loading="lazy"
          src={
            nearby ? new URL('../../assets/priya-interview.webp', import.meta.url).href : undefined
          }
        />
        <figcaption id="interview-step-preview" aria-live="polite" aria-atomic="true">
          <SectionLink section={section}>
            <Icon size={26} aria-hidden="true" />
            <span key={preview}>
              <small>{preview}</small>
              {action} <ArrowRight size={16} aria-hidden="true" />
            </span>
          </SectionLink>
        </figcaption>
      </figure>
    </section>
  );
}
