import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown } from 'lucide-react';
import { RevealBlock } from '@/components/home/RevealBlock';
import { MagicBentoPanel } from '@/components/reactbits/MagicBento';

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'beginner',
    question: 'Do I need any technical skills to set up and run interviews?',
    answer:
      'Not at all. Just pick a role template or type your job description in plain English, and RoundOne builds the interview for you in under two minutes.',
  },
  {
    id: 'candidate-setup',
    question: 'Do candidates need to download an app or create an account?',
    answer:
      'No. Candidates simply click the link you send them, check their microphone in seconds, and talk normally right inside their web browser.',
  },
  {
    id: 'roles',
    question: 'Which types of jobs work with RoundOne?',
    answer:
      'Any role that starts with a screening conversation — customer support, sales, operations, marketing, finance, management, as well as software and engineering jobs.',
  },
  {
    id: 'followups',
    question: 'How does it know if someone really has the experience?',
    answer:
      'Instead of reading a rigid checklist, RoundOne listens to each answer and asks polite, natural follow-up questions so you see real stories and reasoning in the summary.',
  },
  {
    id: 'sharing',
    question: 'Can I share results with my manager or team?',
    answer:
      'Yes. Every completed interview creates a clean summary report with one-click share links, so teammates can review scores and quotes without scheduling another meeting.',
  },
  {
    id: 'disconnect',
    question: 'What happens if a candidate’s Wi-Fi drops mid-interview?',
    answer:
      'Answers save automatically after every question. They can click the exact same link to pick up right where they left off without losing progress or costing extra credits.',
  },
];

export function FaqSection() {
  const [openId, setOpenId] = useState<string>(FAQ_ITEMS[0].id);

  return (
    <section
      id="faq"
      className="r1-section border-b border-[var(--border)] bg-[var(--bg)]"
      aria-labelledby="faq-heading"
    >
      <div className="r1-container">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
          <RevealBlock className="lg:col-span-4">
            <p className="font-mono text-[12px] uppercase tracking-[0.08em] text-[var(--accent)]">
              Common questions
            </p>
            <h2
              id="faq-heading"
              className="mt-2.5 font-display text-[38px] leading-[1.06] tracking-[-0.02em] text-[var(--text)] md:text-[44px]"
            >
              Quick answers before you{' '}
              <em className="italic" style={{ color: 'var(--accent)' }}>
                begin.
              </em>
            </h2>
            <p className="mt-3 max-w-[36ch] text-[16px] leading-[1.6] text-[var(--muted)]">
              Everything first-time HR teams and founders ask before sending their first invite.
            </p>
          </RevealBlock>

          <RevealBlock className="lg:col-span-8" delayIndex={1}>
            <MagicBentoPanel radius={12} bodyClassName="divide-y divide-[var(--border)]">
              {FAQ_ITEMS.map((item) => {
                const isOpen = openId === item.id;
                return (
                  <div key={item.id}>
                    <button
                      type="button"
                      onClick={() => setOpenId(isOpen ? '' : item.id)}
                      aria-expanded={isOpen}
                      aria-controls={`faq-panel-${item.id}`}
                      className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left transition-colors hover:bg-[var(--surface-subtle)]"
                    >
                      <span className="text-[16px] leading-[1.4] font-semibold text-[var(--text)]">
                        {item.question}
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-[var(--muted)] transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>

                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          id={`faq-panel-${item.id}`}
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                          className="overflow-hidden"
                        >
                          <p className="max-w-[65ch] px-6 pb-5 text-[15px] leading-[1.6] text-[var(--muted)]">
                            {item.answer}
                          </p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </MagicBentoPanel>
          </RevealBlock>
        </div>
      </div>
    </section>
  );
}
