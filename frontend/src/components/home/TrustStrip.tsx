import { useEffect, useRef } from 'react';
import { animate } from 'animejs';
import MagicBento from '@/components/reactbits/MagicBento';

interface MetricItem {
  id: string;
  target: number;
  suffix: string;
  label: string;
  detail: string;
}

const TRUST_METRICS: MetricItem[] = [
  {
    id: 'trial',
    target: 10,
    suffix: '',
    label: 'Free interviews included',
    detail: 'Try everything free with no credit card required',
  },
  {
    id: 'setup',
    target: 2,
    suffix: 'm',
    label: 'Average setup time',
    detail: 'Type a job title or pick a template in seconds',
  },
  {
    id: 'templates',
    target: 120,
    suffix: '+',
    label: 'Ready-made job templates',
    detail: 'Sales, support, operations, finance, and tech roles',
  },
  {
    id: 'hours',
    target: 24,
    suffix: '/7',
    label: 'Candidate availability',
    detail: 'Applicants complete interviews whenever they are free',
  },
];

export function TrustStrip() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const numberRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const animatedRef = useRef(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || animatedRef.current) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      animatedRef.current = true;
      TRUST_METRICS.forEach((metric, index) => {
        const el = numberRefs.current[index];
        if (el) el.textContent = `${metric.target}${metric.suffix}`;
      });
      return;
    }

    const runCountUp = () => {
      if (animatedRef.current) return;
      animatedRef.current = true;

      TRUST_METRICS.forEach((metric, index) => {
        const el = numberRefs.current[index];
        if (!el) return;
        const state = { value: 0 };
        animate(state, {
          value: metric.target,
          round: 1,
          duration: 750,
          delay: index * 70,
          ease: 'outCubic',
          onUpdate: () => {
            if (numberRefs.current[index]) {
              numberRefs.current[index]!.textContent = `${Math.round(state.value)}${metric.suffix}`;
            }
          },
        });
      });
    };

    if (typeof IntersectionObserver === 'undefined') {
      runCountUp();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          runCountUp();
          observer.disconnect();
        }
      },
      { threshold: 0.25 },
    );

    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  return (
    <section className="border-b border-[var(--border)] bg-[var(--surface)] py-10 md:py-12">
      <div className="r1-container" ref={containerRef}>
        <MagicBento
          columns={4}
          minCellWidth={185}
          rowHeight={142}
          autoHeight
          interactive
          enableTilt
          intro={false}
          textAutoHide={false}
          gap={14}
          radius={14}
          items={TRUST_METRICS.map((metric, index) => ({
            id: metric.id,
            title: metric.label,
            content: (
              <div className="flex h-full flex-col justify-between">
                <span
                  ref={(el) => {
                    numberRefs.current[index] = el;
                  }}
                  className="block font-display text-[42px] leading-none text-[var(--text)] tabular-nums"
                >
                  {metric.target}
                  {metric.suffix}
                </span>
                <div className="mt-3">
                  <p className="text-[15px] font-semibold text-[var(--text)]">{metric.label}</p>
                  <p className="mt-1 text-[13px] leading-[1.45] text-[var(--muted)]">
                    {metric.detail}
                  </p>
                </div>
              </div>
            ),
          }))}
        />
      </div>
    </section>
  );
}
