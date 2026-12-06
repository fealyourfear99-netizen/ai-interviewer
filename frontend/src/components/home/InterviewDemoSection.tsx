import { useEffect, useRef, useState } from 'react';
import { createTimeline } from 'animejs';
import { Check, RotateCcw } from 'lucide-react';
import { RevealBlock } from '@/components/home/RevealBlock';
import { MagicBentoPanel } from '@/components/reactbits/MagicBento';

const INTERVIEW_DEMO_COPY = {
  eyebrow: 'Inside an interview',
  headingPrefix: 'This is how a friendly AI',
  headingAccent: 'conversation',
  headingSuffix: 'feels.',
  lead: 'The AI speaks clearly, listens patiently, asks helpful follow-ups, and gives your team a fair summary with real quotes.',
  steps: [
    { number: '1', label: 'Asks clearly' },
    { number: '2', label: 'Listens closely' },
    { number: '3', label: 'Follows up naturally' },
    { number: '4', label: 'Summarizes with quotes' },
  ],
  timerStartSeconds: 248, // 04:08
  timerEndSeconds: 252, // 04:12
  questionCounter: 'Question 3 of 6',
  question: 'Tell me about a time a project fell behind schedule — how did you handle it?',
  followUpLabel: 'Follow-up:',
  followUpText: '“And what changed so that delay didn’t happen again?”',
  evidenceLabel: 'Clear hiring summary',
  transcriptChunks: [
    { id: 'c1', text: 'Honestly, I called a quick sync to ', highlightId: null },
    { id: 'c2', text: 'align on the top priority', highlightId: 'h1' as const },
    { id: 'c3', text: ' with everyone involved, and then ', highlightId: null },
    { id: 'c4', text: 'sent a simple daily checklist', highlightId: 'h2' as const },
    { id: 'c5', text: ' so nothing slipped through.', highlightId: null },
  ],
  scores: [
    {
      id: 'communication',
      label: 'Communication',
      value: 4,
      percent: 80,
      quote: '“align on the top priority”',
      triggerMs: 4600,
    },
    {
      id: 'ownership',
      label: 'Problem solving',
      value: 5,
      percent: 100,
      quote: '“sent a simple daily checklist”',
      triggerMs: 5000,
    },
  ],
  recommendationLabel: 'Recommended',
  replayLabel: 'Replay example',
} as const;

const WAVEFORM_BAR_COUNT = 40;

const WAVEFORM_PEAKS = Array.from({ length: WAVEFORM_BAR_COUNT }, (_, i) => {
  const envelope = Math.sin((i / (WAVEFORM_BAR_COUNT - 1)) * Math.PI);
  const modA = 0.45 + 0.55 * Math.abs(Math.sin(i * 0.72));
  const modB = 0.4 + 0.6 * Math.abs(Math.cos(i * 0.47));
  const rest = 0.14 + 0.08 * Math.abs(Math.sin(i * 0.9));
  return {
    peakA: Number((0.28 + envelope * modA * 0.7).toFixed(3)),
    peakB: Number((0.25 + envelope * modB * 0.68).toFixed(3)),
    rest: Number(rest.toFixed(3)),
  };
});

function formatClock(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function InterviewDemoSection() {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<HTMLSpanElement | null>(null);
  const recordingDotRef = useRef<HTMLSpanElement | null>(null);
  const followUpRef = useRef<HTMLDivElement | null>(null);
  const recommendedRef = useRef<HTMLSpanElement | null>(null);
  const barRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const chunkRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const highlightRefs = useRef<Record<'h1' | 'h2', HTMLSpanElement | null>>({
    h1: null,
    h2: null,
  });
  const scoreValueRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const scoreBarRefs = useRef<Array<HTMLDivElement | null>>([]);
  const scoreQuoteRefs = useRef<Array<HTMLParagraphElement | null>>([]);

  const hasTriggeredViewRef = useRef(false);
  const [runTrigger, setRunTrigger] = useState(0);

  useEffect(() => {
    const card = cardRef.current;
    if (!card) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const applyFinalState = () => {
      if (timerRef.current) {
        timerRef.current.textContent = formatClock(INTERVIEW_DEMO_COPY.timerEndSeconds);
      }
      if (recordingDotRef.current) {
        recordingDotRef.current.style.opacity = '1';
      }
      barRefs.current.forEach((bar, i) => {
        if (bar) bar.style.transform = `scaleY(${WAVEFORM_PEAKS[i].rest})`;
      });
      chunkRefs.current.forEach((chunk) => {
        if (chunk) chunk.style.opacity = '1';
      });
      (['h1', 'h2'] as const).forEach((key) => {
        const el = highlightRefs.current[key];
        if (el) el.style.backgroundSize = '100% 100%';
      });
      INTERVIEW_DEMO_COPY.scores.forEach((item, index) => {
        const valEl = scoreValueRefs.current[index];
        const barEl = scoreBarRefs.current[index];
        const quoteEl = scoreQuoteRefs.current[index];
        if (valEl) valEl.textContent = String(item.value);
        if (barEl) barEl.style.transform = `scaleX(${(item.percent / 100).toFixed(2)})`;
        if (quoteEl) quoteEl.style.opacity = '1';
      });
      if (followUpRef.current) {
        followUpRef.current.style.opacity = '1';
        followUpRef.current.style.transform = 'none';
      }
      if (recommendedRef.current) {
        recommendedRef.current.style.opacity = '1';
        recommendedRef.current.style.transform = 'none';
      }
    };

    if (prefersReducedMotion) {
      applyFinalState();
      return;
    }

    if (runTrigger === 0) {
      if (timerRef.current) {
        timerRef.current.textContent = formatClock(INTERVIEW_DEMO_COPY.timerStartSeconds);
      }
      barRefs.current.forEach((bar, i) => {
        if (bar) bar.style.transform = `scaleY(${WAVEFORM_PEAKS[i].rest})`;
      });
      chunkRefs.current.forEach((chunk) => {
        if (chunk) chunk.style.opacity = '0';
      });
      (['h1', 'h2'] as const).forEach((key) => {
        const el = highlightRefs.current[key];
        if (el) el.style.backgroundSize = '0% 100%';
      });
      INTERVIEW_DEMO_COPY.scores.forEach((_, index) => {
        const valEl = scoreValueRefs.current[index];
        const barEl = scoreBarRefs.current[index];
        const quoteEl = scoreQuoteRefs.current[index];
        if (valEl) valEl.textContent = '0';
        if (barEl) barEl.style.transform = 'scaleX(0)';
        if (quoteEl) quoteEl.style.opacity = '0';
      });
      if (followUpRef.current) {
        followUpRef.current.style.opacity = '0';
        followUpRef.current.style.transform = 'translateY(6px)';
      }
      if (recommendedRef.current) {
        recommendedRef.current.style.opacity = '0';
        recommendedRef.current.style.transform = 'translateY(4px)';
      }

      if (typeof IntersectionObserver === 'undefined') {
        hasTriggeredViewRef.current = true;
        setRunTrigger(1);
        return;
      }

      const observer = new IntersectionObserver(
        (entries) => {
          if (!hasTriggeredViewRef.current && entries.some((entry) => entry.isIntersecting)) {
            hasTriggeredViewRef.current = true;
            setRunTrigger(1);
            observer.disconnect();
          }
        },
        { threshold: 0.3 },
      );

      observer.observe(card);
      return () => observer.disconnect();
    }

    if (timerRef.current) {
      timerRef.current.textContent = formatClock(INTERVIEW_DEMO_COPY.timerStartSeconds);
    }
    chunkRefs.current.forEach((chunk) => {
      if (chunk) chunk.style.opacity = '0';
    });
    (['h1', 'h2'] as const).forEach((key) => {
      const el = highlightRefs.current[key];
      if (el) el.style.backgroundSize = '0% 100%';
    });
    INTERVIEW_DEMO_COPY.scores.forEach((_, index) => {
      const valEl = scoreValueRefs.current[index];
      const barEl = scoreBarRefs.current[index];
      const quoteEl = scoreQuoteRefs.current[index];
      if (valEl) valEl.textContent = '0';
      if (barEl) barEl.style.transform = 'scaleX(0)';
      if (quoteEl) quoteEl.style.opacity = '0';
    });
    if (followUpRef.current) {
      followUpRef.current.style.opacity = '0';
      followUpRef.current.style.transform = 'translateY(6px)';
    }
    if (recommendedRef.current) {
      recommendedRef.current.style.opacity = '0';
      recommendedRef.current.style.transform = 'translateY(4px)';
    }

    const timeline = createTimeline({
      defaults: { ease: 'outCubic' },
    });

    const timerState = { sec: INTERVIEW_DEMO_COPY.timerStartSeconds };
    timeline.add(
      timerState,
      {
        sec: INTERVIEW_DEMO_COPY.timerEndSeconds,
        duration: 4000,
        ease: 'linear',
        onUpdate: () => {
          if (timerRef.current) {
            const clamped = Math.min(
              INTERVIEW_DEMO_COPY.timerEndSeconds,
              Math.floor(timerState.sec),
            );
            timerRef.current.textContent = formatClock(clamped);
          }
        },
      },
      0,
    );

    if (recordingDotRef.current) {
      timeline.add(
        recordingDotRef.current,
        {
          opacity: [
            { to: 0.35, duration: 500, ease: 'inOutSine' },
            { to: 1, duration: 500, ease: 'inOutSine' },
            { to: 0.35, duration: 500, ease: 'inOutSine' },
            { to: 1, duration: 500, ease: 'inOutSine' },
            { to: 0.35, duration: 500, ease: 'inOutSine' },
            { to: 1, duration: 500, ease: 'inOutSine' },
            { to: 0.35, duration: 500, ease: 'inOutSine' },
            { to: 1, duration: 500, ease: 'inOutSine' },
          ],
        },
        0,
      );
    }

    barRefs.current.forEach((bar, i) => {
      if (!bar) return;
      const shape = WAVEFORM_PEAKS[i];
      const staggerStart = Math.round((i % 8) * 35);
      timeline.add(
        bar,
        {
          scaleY: [
            { to: shape.peakA, duration: 420, ease: 'inOutSine' },
            { to: shape.rest * 1.4, duration: 360, ease: 'inOutSine' },
            { to: shape.peakB, duration: 460, ease: 'inOutSine' },
            { to: shape.rest * 1.2, duration: 380, ease: 'inOutSine' },
            { to: shape.peakA * 0.9, duration: 440, ease: 'inOutSine' },
            { to: shape.rest * 1.5, duration: 360, ease: 'inOutSine' },
            { to: shape.peakB * 0.85, duration: 420, ease: 'inOutSine' },
            { to: shape.rest, duration: 520, ease: 'outCubic' },
          ],
        },
        staggerStart,
      );
    });

    const chunkOffsets = [800, 1280, 1860, 2420, 2980];
    chunkRefs.current.forEach((chunk, index) => {
      if (!chunk) return;
      timeline.add(
        chunk,
        {
          opacity: [0, 1],
          duration: 360,
        },
        chunkOffsets[index] ?? 800 + index * 500,
      );
    });

    const addHighlightSweep = (key: 'h1' | 'h2', startMs: number) => {
      const el = highlightRefs.current[key];
      if (!el) return;
      const sweep = { pct: 0 };
      timeline.add(
        sweep,
        {
          pct: 100,
          duration: 420,
          ease: 'outCubic',
          onUpdate: () => {
            el.style.backgroundSize = `${sweep.pct.toFixed(1)}% 100%`;
          },
        },
        startMs,
      );
    };

    addHighlightSweep('h1', 3600);
    addHighlightSweep('h2', 4200);

    INTERVIEW_DEMO_COPY.scores.forEach((item, index) => {
      const barEl = scoreBarRefs.current[index];
      const valEl = scoreValueRefs.current[index];
      const quoteEl = scoreQuoteRefs.current[index];

      if (barEl) {
        timeline.add(
          barEl,
          {
            scaleX: [0, item.percent / 100],
            duration: 440,
          },
          item.triggerMs,
        );
      }

      if (valEl) {
        const counter = { val: 0 };
        timeline.add(
          counter,
          {
            val: item.value,
            duration: 420,
            onUpdate: () => {
              valEl.textContent = String(Math.round(counter.val));
            },
          },
          item.triggerMs,
        );
      }

      if (quoteEl) {
        timeline.add(
          quoteEl,
          {
            opacity: [0, 1],
            duration: 320,
          },
          item.triggerMs + 120,
        );
      }
    });

    if (followUpRef.current) {
      timeline.add(
        followUpRef.current,
        {
          opacity: [0, 1],
          translateY: [6, 0],
          duration: 380,
        },
        5400,
      );
    }

    if (recommendedRef.current) {
      timeline.add(
        recommendedRef.current,
        {
          opacity: [0, 1],
          translateY: [4, 0],
          duration: 360,
        },
        5800,
      );
    }

    return () => {
      timeline.pause();
    };
  }, [runTrigger]);

  const handleReplay = () => {
    hasTriggeredViewRef.current = true;
    setRunTrigger((n) => (n === 0 ? 1 : n + 1));
  };

  return (
    <section
      id="inside-interview"
      className="r1-section border-b border-[var(--border)] bg-[var(--bg)]"
      aria-labelledby="interview-demo-heading"
    >
      <div className="r1-container">
        <RevealBlock className="max-w-[65ch]">
          <p className="font-mono text-[12px] uppercase tracking-[0.08em] text-[var(--accent)]">
            {INTERVIEW_DEMO_COPY.eyebrow}
          </p>
          <h2
            id="interview-demo-heading"
            className="mt-2.5 font-display text-[38px] leading-[1.06] tracking-[-0.02em] text-[var(--text)] md:text-[46px]"
          >
            {INTERVIEW_DEMO_COPY.headingPrefix}{' '}
            <em className="italic" style={{ color: 'var(--accent)' }}>
              {INTERVIEW_DEMO_COPY.headingAccent}
            </em>{' '}
            {INTERVIEW_DEMO_COPY.headingSuffix}
          </h2>
          <p className="mt-3 text-[17px] leading-[1.6] text-[var(--muted)]">
            {INTERVIEW_DEMO_COPY.lead}
          </p>
        </RevealBlock>

        {/* Step pipeline chips */}
        <RevealBlock className="mt-7" delayIndex={1}>
          <div className="flex flex-wrap items-center gap-2.5">
            {INTERVIEW_DEMO_COPY.steps.map((step) => (
              <span
                key={step.number}
                className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-[13px] text-[var(--text)]"
              >
                <span className="font-mono text-[12px] font-semibold text-[var(--accent)]">
                  {step.number}
                </span>
                <span>{step.label}</span>
              </span>
            ))}
          </div>
        </RevealBlock>

        {/* Two-panel flat dossier card with hard offset accent shadow */}
        <div ref={cardRef} className="mt-8 pr-1 pb-1 md:pr-2 md:pb-2">
          <MagicBentoPanel
            radius={16}
            className="shadow-[4px_4px_0_0_var(--accent)] md:shadow-[8px_8px_0_0_var(--accent)]"
            bodyClassName="grid grid-cols-1 md:grid-cols-2"
          >
            {/* Left panel: question audio + waveform + adaptive follow-up */}
            <div className="flex flex-col justify-between border-b border-[var(--border)] p-6 sm:p-7 md:border-r md:border-b-0">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-2">
                    <span
                      ref={recordingDotRef}
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: 'var(--status-red-text)' }}
                      aria-hidden="true"
                    />
                    <span
                      ref={timerRef}
                      className="font-mono text-[13px] font-semibold text-[var(--text)] tabular-nums"
                    >
                      {formatClock(INTERVIEW_DEMO_COPY.timerEndSeconds)}
                    </span>
                  </div>

                  <span className="font-mono text-[12px] text-[var(--muted)]">
                    {INTERVIEW_DEMO_COPY.questionCounter}
                  </span>
                </div>

                {/* 40-bar speaking waveform */}
                <div
                  aria-hidden="true"
                  className="mt-6 flex h-14 items-center justify-between rounded-[10px] border border-[var(--border)] bg-[var(--bg)] px-3.5"
                >
                  {WAVEFORM_PEAKS.map((shape, index) => (
                    <span
                      key={index}
                      ref={(node) => {
                        barRefs.current[index] = node;
                      }}
                      className="block h-10 w-[2px] shrink-0 origin-center rounded-full bg-[var(--accent)] sm:w-[3px]"
                      style={{ transform: `scaleY(${shape.rest})` }}
                    />
                  ))}
                </div>

                <h3 className="mt-6 text-[20px] leading-[1.35] font-semibold tracking-[-0.015em] text-[var(--text)] sm:text-[22px]">
                  {INTERVIEW_DEMO_COPY.question}
                </h3>
              </div>

              <div
                ref={followUpRef}
                className="mt-7 border-l-2 border-[var(--accent)] pl-3.5 text-[15px] leading-[1.55] text-[var(--muted)]"
              >
                <span className="font-semibold text-[var(--text)]">
                  {INTERVIEW_DEMO_COPY.followUpLabel}{' '}
                </span>
                <span>{INTERVIEW_DEMO_COPY.followUpText}</span>
              </div>
            </div>

            {/* Right panel: cited transcript + weighted dimension bars + final pill */}
            <div className="flex flex-col justify-between p-6 sm:p-7">
              <div>
                <div className="flex justify-end">
                  <span className="font-mono text-[12px] tracking-wide text-[var(--muted)] uppercase">
                    {INTERVIEW_DEMO_COPY.evidenceLabel}
                  </span>
                </div>

                <p className="mt-5 text-[17px] leading-[1.6] text-[var(--text)]">
                  {INTERVIEW_DEMO_COPY.transcriptChunks.map((chunk, index) => {
                    const isHighlight = chunk.highlightId !== null;
                    return (
                      <span
                        key={chunk.id}
                        ref={(node) => {
                          chunkRefs.current[index] = node;
                          if (chunk.highlightId) {
                            highlightRefs.current[chunk.highlightId] = node;
                          }
                        }}
                        className={isHighlight ? 'rounded-[4px] px-0.5 py-0.5' : undefined}
                        style={
                          isHighlight
                            ? {
                                backgroundImage:
                                  'linear-gradient(90deg, var(--highlight-bg), var(--highlight-bg))',
                                backgroundRepeat: 'no-repeat',
                                backgroundPosition: 'left center',
                                backgroundSize: '100% 100%',
                                WebkitBoxDecorationBreak: 'clone',
                                boxDecorationBreak: 'clone',
                              }
                            : undefined
                        }
                      >
                        {chunk.text}
                      </span>
                    );
                  })}
                </p>

                <ul className="mt-7 list-none space-y-5 p-0">
                  {INTERVIEW_DEMO_COPY.scores.map((item, index) => (
                    <li key={item.id}>
                      <div className="flex items-center justify-between gap-2 text-[14px]">
                        <span className="font-semibold text-[var(--text)]">{item.label}</span>
                        <span
                          ref={(node) => {
                            scoreValueRefs.current[index] = node;
                          }}
                          className="font-mono text-[15px] font-semibold text-[var(--text)] tabular-nums"
                        >
                          {item.value}
                        </span>
                      </div>

                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                        <div
                          ref={(node) => {
                            scoreBarRefs.current[index] = node;
                          }}
                          className="h-full w-full origin-left rounded-full bg-[var(--accent)]"
                          style={{ transform: `scaleX(${(item.percent / 100).toFixed(2)})` }}
                        />
                      </div>

                      <p
                        ref={(node) => {
                          scoreQuoteRefs.current[index] = node;
                        }}
                        className="mt-1.5 font-mono text-[12px] leading-[1.5] text-[var(--muted)]"
                      >
                        {item.quote}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-7 flex justify-start">
                <span
                  ref={recommendedRef}
                  className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-semibold"
                  style={{
                    backgroundColor: 'var(--code-surface)',
                    color: 'var(--code-text)',
                    border: '1px solid var(--border-strong)',
                  }}
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  {INTERVIEW_DEMO_COPY.recommendationLabel}
                </span>
              </div>
            </div>
          </MagicBentoPanel>
        </div>

        {/* Replay button below the card */}
        <div className="mt-4">
          <button
            type="button"
            onClick={handleReplay}
            className="inline-flex items-center gap-2 rounded-[8px] px-2.5 py-1.5 text-[14px] font-semibold text-[var(--muted)] transition-colors hover:text-[var(--text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            {INTERVIEW_DEMO_COPY.replayLabel}
          </button>
        </div>
      </div>
    </section>
  );
}
