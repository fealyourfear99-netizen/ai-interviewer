import { useRef, type ReactNode } from 'react';
import { useInView } from 'motion/react';
import { useReducedMotion } from '../home/useReducedMotion';
import { InterviewNote } from './InterviewNote';

const moments = {
  signin: {
    title: 'Your interviews',
    emphasis: 'in one place',
    detail: 'Join an interview, check your feedback or manage hiring for your team.',
  },
  signup: {
    title: 'Your first round',
    emphasis: 'starts here',
    detail: 'Choose a role, check the questions and share one interview link.',
  },
  join: {
    title: 'Answer in',
    emphasis: 'your own words',
    detail: 'Check your device, then follow the instructions for each question.',
  },
  reports: {
    title: 'Look back at',
    emphasis: 'your answers',
    detail: 'See what you covered and what to practise next',
  },
};

// The short, silent opening runs once when visible. The form never waits on it.
function RecruiterScene() {
  const frame = useRef<HTMLDivElement>(null);
  const visible = useInView(frame, { once: true, amount: 0.35 });
  const reduced = useReducedMotion();
  const poster = new URL('../../assets/interview-at-home.webp', import.meta.url).href;
  return (
    <div className="fh-opening-film" ref={frame} aria-hidden="true">
      {visible && !reduced ? (
        <video
          autoPlay
          muted
          playsInline
          width="800"
          height="290"
          poster={poster}
          src={new URL('../../assets/interview-intro.mp4', import.meta.url).href}
        />
      ) : (
        <img alt="" width="1600" height="580" src={poster} />
      )}
    </div>
  );
}

export function InterviewSpread({
  page,
  children,
}: {
  page: keyof typeof moments;
  children: ReactNode;
}) {
  const { title, emphasis, detail } = moments[page];
  return (
    <div className="fh-spread" data-page={page}>
      <aside className="fh-opening" key={page}>
        <h2>
          {title} <em>{emphasis}</em>
        </h2>
        <p>{detail}</p>
        {page === 'reports' ? (
          <InterviewNote moment="review" />
        ) : page === 'join' ? (
          <img
            alt=""
            width="1402"
            height="1122"
            src={new URL('../../assets/priya-interview.webp', import.meta.url).href}
          />
        ) : (
          <RecruiterScene />
        )}
      </aside>
      <div className="fh-paper-stack">
        <section
          className={
            page === 'signin' || page === 'signup'
              ? 'fh-paper-form fh-access-form'
              : 'fh-paper-form'
          }
        >
          {children}
        </section>
      </div>
    </div>
  );
}
