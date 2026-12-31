import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCheck,
  FileText,
  ListChecks,
  MessagesSquare,
  Sparkles,
  X,
} from 'lucide-react';
import './StudioIntro.css';

const titles = ['Welcome to FlexHire', 'Describe your interview', 'Ready to go'];
const steps = ['Welcome', 'Instructions', 'Ready'];

function Preview({ step }: { step: number }) {
  return (
    <div className="fh-tour-art" aria-hidden="true">
      <div className="fh-tour-sheet">
        <div className="fh-tour-example">
          <Sparkles size={20} /> {['Prompt example', 'Draft preview', 'Final review'][step]}
        </div>
        {step === 0 ? (
          <>
            <p>
              Build a 30-minute interview with five questions about teamwork and problem-solving.
            </p>
            <div className="fh-tour-reply">
              <CheckCheck size={22} /> 5 questions · 30 min
            </div>
          </>
        ) : (
          <ul>
            {(step === 1
              ? ['Role and skills', 'Questions and difficulty', 'Time per question']
              : ['Describe your role', 'Review your draft', 'Share when ready']
            ).map((line, i) => (
              <li key={line}>
                <span>{step === 1 ? i + 1 : <Check size={16} />}</span>
                {line}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function CreateInterview({
  onClose,
  children,
}: {
  onClose: () => void;
  children: ReactNode;
}) {
  const [step, setStep] = useState(0);
  const [accepted, setAccepted] = useState(false);
  const page = useRef<HTMLDivElement>(null);
  const building = step === 3 && accepted;
  useLayoutEffect(() => {
    const root = document.getElementById('root');
    const prior = root?.inert;
    const focus = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (root) root.inert = true;
    return () => {
      document.body.style.overflow = overflow;
      if (root) root.inert = !!prior;
      if (focus instanceof HTMLElement) focus.focus({ preventScroll: true });
    };
  }, []);
  useLayoutEffect(() => {
    page.current?.scrollTo(0, 0);
    page.current?.querySelector<HTMLElement>('h1:not([hidden])')?.focus({ preventScroll: true });
  }, [step]);
  return createPortal(
    <div className="fh-create" ref={page}>
      <header>
        <div className="fh-tour-brand">
          <MessagesSquare aria-hidden /> FlexHire
        </div>
        <h1 hidden={!building} tabIndex={-1}>
          Create interview
        </h1>
        {!building && step < 2 && (
          <button type="button" onClick={() => setStep(2)}>
            Skip <ArrowRight size={17} />
          </button>
        )}
        <button type="button" aria-label="Close studio" onClick={onClose}>
          <X size={22} />
        </button>
      </header>
      {building ? (
        <div className="fh-create-builder">{children}</div>
      ) : (
        <>
          <main key={step}>
            <div className="fh-tour-content">
              <div className="fh-tour-kicker">Interview studio · Step {step + 1} of 3</div>
              <h1 tabIndex={-1}>{titles[step]}</h1>
              {step === 0 && (
                <>
                  <p>
                    Enter a role, then choose Browse templates, write your own questions or ask AI
                    for a draft.
                  </p>
                  <p>
                    Candidates get the right tools for each question, from a microphone to a code
                    editor.
                  </p>
                </>
              )}
              {step === 1 && (
                <ol>
                  <li>
                    <MessagesSquare />
                    Type the role, skills and experience level in the chat.
                  </li>
                  <li>
                    <FileText />
                    Set the number of questions and the duration. You can also attach a job
                    description as a PDF.
                  </li>
                  <li>
                    <ListChecks />
                    Preview combined tools, approve the workspace and review each question before
                    sharing.
                  </li>
                </ol>
              )}
              {step === 2 && (
                <>
                  <p>Review the policies below before you start creating your interview.</p>
                  <div className="fh-tour-consent">
                    <input
                      id="fh-tour-agree"
                      type="checkbox"
                      checked={accepted}
                      onChange={(e) => setAccepted(e.target.checked)}
                    />
                    <label htmlFor="fh-tour-agree">
                      I accept the{' '}
                      <a href="/privacy" target="_blank" rel="noopener noreferrer">
                        Privacy Policy
                      </a>{' '}
                      and{' '}
                      <a href="/terms" target="_blank" rel="noopener noreferrer">
                        Terms and Conditions
                      </a>
                      .
                    </label>
                  </div>
                </>
              )}
            </div>
            <Preview step={step} />
          </main>
          <footer>
            <ol aria-label="Interview setup">
              {steps.map((name, i) => (
                <li
                  key={name}
                  aria-current={i === step ? 'step' : undefined}
                  data-active={i <= step}
                >
                  <span>{i < step ? <Check size={15} /> : i + 1}</span>
                  <b>{name}</b>
                </li>
              ))}
            </ol>
            {step > 0 && (
              <button type="button" onClick={() => setStep(step - 1)}>
                <ArrowLeft size={17} /> Back
              </button>
            )}
            <button
              type="button"
              className="fh-tour-next"
              disabled={step === 2 && !accepted}
              onClick={() => setStep(Math.min(3, step + 1))}
            >
              {step === 2 ? 'Open builder' : 'Next'} <ArrowRight size={18} />
            </button>
          </footer>
        </>
      )}
    </div>,
    document.body,
  );
}
