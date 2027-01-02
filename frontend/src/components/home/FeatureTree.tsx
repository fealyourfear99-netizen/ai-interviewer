import { useState, useRef, useEffect } from 'react';
import {
  ArrowRight,
  AudioLines,
  Check,
  ChevronRight,
  ClipboardPenLine,
  FileCheck2,
  GitFork,
  X,
} from 'lucide-react';
import { SectionLink } from '../layout/SectionLink';
import { useReducedMotion } from './useReducedMotion';

const branches = [
  {
    name: 'Prepare',
    icon: ClipboardPenLine,
    steps: [
      [
        'Choose a role',
        'Start from the skills your team actually needs.',
        'Explore templates',
        'capabilities',
      ],
      [
        'Edit questions',
        'Try changing the first question for a support hire.',
        'Edit a sample',
        'how-it-works',
      ],
      [
        'Share one link',
        'Preview what candidates see before sending an invitation.',
        'Try the invitation',
        'how-it-works',
      ],
    ],
  },
  {
    name: 'Interview',
    icon: AudioLines,
    steps: [
      [
        'Voice or text',
        'Hear Priya describe a late delivery in her own words.',
        'Listen to Priya',
        'inside-interview',
      ],
      [
        'Read the transcript',
        'See the part of Priya’s answer that supports the score.',
        'Read the answer',
        'sample-answer',
      ],
      [
        'Explore a follow-up',
        'See what to ask next based on the answer she gave.',
        'See the suggestion',
        'sample-scorecard',
      ],
    ],
  },
  {
    name: 'Review',
    icon: FileCheck2,
    steps: [
      [
        'See skill scores',
        'Check the evidence behind each score, one skill at a time.',
        'Open the scorecard',
        'sample-scorecard',
      ],
      [
        'Compare answers',
        'Read how three candidates handled the same problem.',
        'Compare candidates',
        'workspace-tour',
      ],
      [
        'Plan the next call',
        'Use a quote from the interview to prepare a specific follow-up.',
        'Read the recruiter’s note',
        'workspace-tour',
      ],
    ],
  },
] as const;

export function FeatureTree({ onExplore }: { onExplore: (index: number) => void }) {
  const ref = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const [compact, setCompact] = useState(() => window.matchMedia('(max-width:720px)').matches);
  useEffect(() => {
    const query = window.matchMedia('(max-width:720px)');
    const sync = () => setCompact(query.matches);
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);
  const [chosen, setChosen] = useState<number | null>(null);
  const [closed, setClosed] = useState(false);
  const reduced = useReducedMotion();
  const selected = chosen ?? active;
  useEffect(() => {
    if (chosen === null) return;
    const detail = ref.current?.querySelector<HTMLElement>('#feature-detail');
    if (detail && detail.getBoundingClientRect().bottom > innerHeight - 28)
      detail.scrollIntoView({ block: 'nearest', behavior: reduced ? 'instant' : 'smooth' });
  }, [chosen, reduced]);
  const steps = branches.map((b) => b.steps).flat();
  useEffect(() => {
    const tree = ref.current;
    if (!tree || reduced) return;
    const nodes = tree.querySelectorAll<HTMLButtonElement>('.fh-node');

    let frame = 0;
    function draw() {
      frame = 0;
      if (!tree) return;
      const { top, bottom, height } = tree.getBoundingClientRect();
      if (top > innerHeight || bottom < 0) return;
      const progress = Math.max(0, Math.min(1, (innerHeight * 0.72 - top) / height));
      tree.style.setProperty('--flow', String(progress));
      // Mobile follows the actual buttons, including an expanded inline preview.
      const current = compact
        ? Array.from(nodes).filter((node) => node.getBoundingClientRect().top < innerHeight * 0.5)
            .length - 1
        : Math.floor((progress - 0.3) * 17);
      setActive(Math.max(0, Math.min(nodes.length - 1, current)));
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const resize = new ResizeObserver(schedule);
    resize.observe(tree);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    draw();
    return () => {
      resize.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      cancelAnimationFrame(frame);
    };
  }, [reduced, compact]);
  function close() {
    ref.current
      ?.querySelectorAll<HTMLButtonElement>('.fh-node')
      [selected]?.focus({ preventScroll: true });
    setChosen(null);
    setClosed(true);
  }
  function detail(index: number) {
    const [name, benefit, action, section] = steps[index];
    return (
      <div className="fh-node-detail" id="feature-detail" key={index}>
        <div>
          <strong>{name}</strong>
          <p>{benefit}</p>
        </div>
        <SectionLink section={section} onClick={() => onExplore(index)}>
          {action}
          <ArrowRight size={16} />
        </SectionLink>
        <button type="button" aria-label="Close feature" onClick={close}>
          <X size={17} />
        </button>
      </div>
    );
  }
  return (
    <section
      ref={ref}
      id="features"
      className="fh-tree"
      aria-labelledby="features-heading"
      onKeyDown={(e) => {
        if (e.key === 'Escape') close();
      }}
    >
      <div className="r1-container">
        <h2 id="features-heading">
          One interview, <em>from start to finish.</em>
        </h2>
        <p>Choose a step to try it.</p>
        <div className="fh-map" data-interactive={chosen !== null}>
          <div className="fh-root">
            <GitFork size={19} aria-hidden="true" />
            First interview
          </div>
          <svg
            className="fh-branches"
            viewBox="0 0 600 60"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {[
              'M300 0 V8 Q300 26 275 26 H124 Q100 26 100 50 V60',
              'M300 0 V60',
              'M300 0 V8 Q300 26 325 26 H476 Q500 26 500 50 V60',
            ].map((path, i) => (
              <g key={path} data-lit={Math.floor(selected / 3) >= i}>
                <path d={path} />
                <path className="fh-current" pathLength="1" d={path} />
              </g>
            ))}
          </svg>
          <div className="fh-groups">
            {branches.map(({ name, icon: Icon, steps }, group) => (
              <div key={name} className="fh-branch" data-lit={Math.floor(selected / 3) >= group}>
                <h3>
                  <Icon size={21} aria-hidden="true" />
                  {name}
                </h3>
                <ol>
                  {steps.map(([label], row) => {
                    const index = group * 3 + row;
                    const open = selected === index && !closed && (!compact || chosen !== null);
                    return (
                      <li key={label} data-lit={index <= selected}>
                        <button
                          type="button"
                          className="fh-node"
                          aria-current={selected === index ? 'step' : undefined}
                          aria-expanded={open}
                          aria-controls={open ? 'feature-detail' : undefined}
                          onClick={() => {
                            if (open && chosen === index) close();
                            else {
                              setChosen(index);
                              setClosed(false);
                            }
                          }}
                        >
                          <span className="fh-pin" aria-hidden="true">
                            {index < selected ? <Check size={14} /> : index + 1}
                          </span>
                          {label} <ChevronRight size={16} aria-hidden="true" />
                        </button>
                        {open && detail(index)}
                      </li>
                    );
                  })}
                </ol>
              </div>
            ))}
          </div>
          <div className="fh-tree-end">
            {chosen !== null || closed ? (
              <button
                type="button"
                onClick={() => {
                  setChosen(null);
                  setClosed(false);
                }}
              >
                Resume scroll story
              </button>
            ) : (
              <span>You choose who moves forward</span>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
