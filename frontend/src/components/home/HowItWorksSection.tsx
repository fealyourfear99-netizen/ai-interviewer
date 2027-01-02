import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Link2, PencilLine, RotateCcw, Headphones } from 'lucide-react';
import { SectionLink } from '../layout/SectionLink';

const questions = {
  'Customer support': 'Tell me about a time a delivery went wrong.',
  'Sales executive': 'A customer says the price is too high. What would you ask them first?',
  'Data analyst': 'Sales fell last week. Which numbers would you check first, and why?',
};

export function HowItWorksSection() {
  const [role, setRole] = useState<keyof typeof questions>('Customer support');
  const [prompt, setPrompt] = useState(questions[role]);
  const [preview, setPreview] = useState(false);
  const editor = useRef<HTMLTextAreaElement>(null);
  const figure = useRef<HTMLElement>(null);
  const [nearby, setNearby] = useState(false);
  useEffect(() => {
    const el = figure.current;
    if (!el || !('IntersectionObserver' in window)) {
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
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <section id="how-it-works" className="fh-prepare" aria-labelledby="how-it-works-heading">
      <div className="r1-container fh-process">
        <div>
          <span className="fh-kicker">01 / Prepare</span>
          <h2 id="how-it-works-heading">
            Set the questions once.
            <br />
            <em>Send one link.</em>
          </h2>
          <p className="fh-subtitle">
            Choose a role and edit the sample question. See what a candidate would open.
          </p>
          <div className="fh-editor">
            <label>
              Sample role
              <select
                value={role}
                onChange={(event) => {
                  const choice = event.target.value as keyof typeof questions;
                  setRole(choice);
                  setPrompt(questions[choice]);
                  setPreview(false);
                }}
              >
                {Object.keys(questions).map((title) => (
                  <option key={title}>{title}</option>
                ))}
              </select>
            </label>
            <label>
              Interview question
              <textarea
                ref={editor}
                value={prompt}
                rows={3}
                maxLength={260}
                placeholder="Write a question…"
                onChange={(event) => {
                  setPreview(false);
                  setPrompt(event.target.value);
                }}
              />
            </label>
            <div className="fh-editor-actions">
              <button
                className="r1-btn-primary"
                type="button"
                aria-expanded={preview}
                aria-controls="interview-step-preview"
                disabled={!prompt.trim()}
                onClick={() => {
                  if (!preview && matchMedia('(max-width:879px)').matches)
                    figure.current?.scrollIntoView({ block: 'start' });
                  if (preview) editor.current?.focus();
                  setPreview(!preview);
                }}
              >
                {preview ? (
                  <>
                    <PencilLine size={17} />
                    Back to editing
                  </>
                ) : (
                  <>
                    <Link2 size={17} />
                    Preview invite
                  </>
                )}
              </button>
              <button
                className="fh-text-link"
                type="button"
                onClick={() => {
                  setPrompt(questions[role]);
                  setPreview(false);
                }}
              >
                <RotateCcw size={15} /> Reset
              </button>
            </div>
          </div>
        </div>
        <figure
          className="fh-invite"
          ref={figure}
          data-preview={preview}
          id="interview-step-preview"
          aria-live="polite"
        >
          <img
            src={
              nearby
                ? new URL('../../assets/priya-interview.webp', import.meta.url).href
                : undefined
            }
            width="1402"
            height="1122"
            decoding="async"
            loading="lazy"
            alt="Priya taking an interview from home"
          />
          <figcaption key={String(preview)}>
            {preview ? (
              <>
                <strong>
                  <Check size={16} />
                  Candidate preview · {role}
                </strong>
                <p>{prompt.trim()}</p>
                <small>Demo only. No invitation was sent.</small>
              </>
            ) : (
              <>
                <strong>
                  <Headphones size={18} />
                  On the candidate’s side
                </strong>
                <p>Priya opens the link and answers from home.</p>
              </>
            )}
            <SectionLink section="inside-interview" className="fh-text-link">
              Hear Priya’s support interview <ArrowRight size={16} />
            </SectionLink>
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
