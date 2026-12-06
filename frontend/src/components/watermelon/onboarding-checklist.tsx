'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronUp, ChevronRight, Check } from 'lucide-react';

export interface ChecklistStep {
  id: number;
  title: string;
  detail: string;
  isCompleted: boolean;
}

interface OnboardingChecklistProps {
  steps?: ChecklistStep[];
  title?: string;
}

const DEFAULT_STEPS: ChecklistStep[] = [
  { id: 1, title: 'Match JD to 4,111+ DSA & System Rubrics', detail: 'Zero prompt tuning', isCompleted: true },
  { id: 2, title: 'Conduct 380ms AI Voice Follow-Up Probe', detail: 'Adaptive depth', isCompleted: true },
  { id: 3, title: 'Grade Runtime & Hidden Edge Cases Live', detail: 'Multi-language IDE', isCompleted: true },
  { id: 4, title: 'Deliver 30s Quote-Backed Hiring Dossier', detail: 'PDF + HMAC Webhook', isCompleted: false },
];

export const OnboardingChecklist: React.FC<OnboardingChecklistProps> = ({
  steps: initialSteps = DEFAULT_STEPS,
  title = 'Autonomous Pipeline',
}) => {
  const [steps, setSteps] = useState<ChecklistStep[]>(initialSteps);
  const [isExpanded, setIsExpanded] = useState(true);

  const completedCount = steps.filter((s) => s.isCompleted).length;
  const totalSteps = steps.length;
  const springConfig = { type: 'spring', stiffness: 320, damping: 28 } as const;

  const toggleStep = (id: number) => {
    setSteps((prev) => prev.map((s) => (s.id === id ? { ...s, isCompleted: !s.isCompleted } : s)));
  };

  return (
    <div className="tw-reset-scope w-full text-left">
      <motion.div
        layout
        transition={springConfig}
        className="w-full overflow-hidden rounded-2xl border border-zinc-200/90 bg-zinc-50 shadow-xs dark:border-zinc-800 dark:bg-zinc-900/90"
      >
        <div
          onClick={() => setIsExpanded(!isExpanded)}
          role="button"
          tabIndex={0}
          aria-expanded={isExpanded}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setIsExpanded(!isExpanded);
            }
          }}
          className="flex cursor-pointer items-center justify-between px-4 py-3.5 select-none"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <motion.div
              animate={{ rotate: isExpanded ? 0 : 180 }}
              transition={springConfig}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#8c6352] dark:text-[#b99687]"
            >
              <ChevronUp size={18} />
            </motion.div>
            <span className="truncate pr-1 text-sm font-bold text-zinc-950 dark:text-white">
              {title}
            </span>
          </div>

          <div className="ml-2 flex shrink-0 items-center gap-2.5">
            <div className="flex gap-[3px]" aria-hidden="true">
              {Array.from({ length: 12 }).map((_, i) => (
                <div
                  key={i}
                  className={`h-3.5 w-[3px] rounded-full transition-colors duration-300 ${
                    i < Math.round((completedCount / totalSteps) * 12)
                      ? 'bg-[#e8551a] dark:bg-[#ff6a2b]'
                      : 'bg-zinc-300 dark:bg-zinc-700'
                  }`}
                />
              ))}
            </div>
            <span className="min-w-[28px] text-right font-mono text-xs font-bold text-zinc-600 dark:text-zinc-300">
              {completedCount}/{totalSteps}
            </span>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {isExpanded && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={springConfig}
              className="overflow-hidden rounded-t-2xl border-t border-zinc-200/80 bg-white dark:border-zinc-800 dark:bg-zinc-950"
            >
              <div className="space-y-1 p-2">
                {steps.map((step) => (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => toggleStep(step.id)}
                    className="group flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 text-left transition-all hover:bg-zinc-50 active:scale-[0.99] dark:hover:bg-zinc-900"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {step.isCompleted ? (
                        <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#e8551a] shadow-xs dark:bg-[#ff6a2b]">
                          <Check size={11} strokeWidth={3.5} className="text-white" />
                        </div>
                      ) : (
                        <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-zinc-300 font-mono text-[10px] font-bold text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
                          {step.id}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div
                          className={`truncate text-xs sm:text-[13px] font-semibold transition-colors ${
                            step.isCompleted
                              ? 'text-zinc-500 dark:text-zinc-400'
                              : 'text-zinc-950 dark:text-zinc-100'
                          }`}
                        >
                          {step.title}
                        </div>
                      </div>
                    </div>

                    <div className="ml-2 flex shrink-0 items-center gap-1.5">
                      <span className="hidden sm:inline-block font-mono text-[10px] text-zinc-400 dark:text-zinc-500">
                        {step.detail}
                      </span>
                      {!step.isCompleted && (
                        <ChevronRight size={14} className="text-zinc-400 dark:text-zinc-500" />
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
};
