import { PrivacyLink } from '@/components/layout/PrivacyLink';
import { InterviewCreatedModal } from './InterviewCreatedModal';
import { ModalDialog } from '@/components/shared/ModalDialog';
import { X } from 'lucide-react';
import Stepper, { Step } from '@/components/reactbits/Stepper';
import { type RoleWizardModalProps } from '../wizard/types';
import { STEP_LABELS } from '../wizard/options';
import { Purpose } from '../wizard/Purpose';
import { Qualifications } from '../wizard/Qualifications';
import { RoleSkills } from '../wizard/RoleSkills';
import { Rules } from '../wizard/Rules';
import { Tools } from '../wizard/Tools';
import { Questions } from '../wizard/Questions';
import { Review } from '../wizard/Review';
import { Launch } from '../wizard/Launch';
import { useRoleWizard } from '../wizard/useRoleWizard';
export function RoleWizardModal(props: RoleWizardModalProps) {
  const model = useRoleWizard(props);
  const {
    open,
    createdJob,
    setCreatedJob,
    onClose,
    onSaved,
    submitting,
    editingJob,
    step,
    error,
    handleFinalSubmit,
    goToStep,
    submitWizard,
    purpose,
    maxMinutes,
    experienceRequired,
    title,
    category,
    selectedRuleKeys,
    terminalRequired,
    dsaEnabled,
    compilerLangs,
    wordEditorRequired,
    selectedQuestions,
    selectedProblemIds,
    questionMode,
    maxQuestions,
  } = model;

  if (!open) return null;
  if (createdJob) {
    return (
      <InterviewCreatedModal
        job={createdJob}
        onClose={() => {
          setCreatedJob(null);
          onClose();
          onSaved(createdJob);
        }}
      />
    );
  }

  return (
    <ModalDialog
      onCloseRequest={() => {
        if (!submitting) onClose();
      }}
      aria-label="Interview setup"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4"
    >
      <div className="flex max-h-[92vh] w-full max-w-[960px] flex-col overflow-hidden rounded-[16px] border border-[var(--border-strong)] bg-[var(--surface)]">
        {/* Top Modal Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] bg-[var(--bg)] px-5 py-4">
          <div>
            <p className="font-mono text-xs text-[var(--accent)]">
              {editingJob ? `Editing Role · ${editingJob.title}` : title || 'New interview'}
            </p>
            <h2 className="mt-1 font-display text-[26px] leading-none text-[var(--text)]">
              {STEP_LABELS[step - 1]}
            </h2>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close role wizard"
            className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div
            className="mx-5 mt-3 rounded-[8px] px-3.5 py-2.5 text-[13px]"
            style={{ color: 'var(--status-red-text)', backgroundColor: 'var(--status-red-bg)' }}
          >
            {error}
          </div>
        )}

        {/* Body with ReactBits Stepper */}
        <form onSubmit={handleFinalSubmit} className="flex min-h-0 flex-1 flex-col p-4 sm:p-5">
          <Stepper
            step={step}
            onStepChange={goToStep}
            onFinalStepCompleted={submitWizard}
            orientation="vertical"
            scrollable
            frame={false}
            width="100%"
            radius={14}
            backButtonText="Back"
            nextButtonText="Continue"
            completeButtonText={
              submitting ? 'Saving...' : editingJob ? 'Save changes' : 'Create interview'
            }
            nextButtonProps={{ disabled: submitting }}
          >
            {/* STEP 1: PURPOSE & DURATION */}
            <Step title="Purpose" description={`${purpose} · ${maxMinutes}m`}>
              <Purpose model={model} />
            </Step>

            {/* STEP 2: QUALIFICATIONS & EXPERIENCE */}
            <Step title="Qualifications" description={experienceRequired}>
              <Qualifications model={model} />
            </Step>

            {/* STEP 3: CATEGORY, ROLE LIBRARY, SKILLS & JD */}
            <Step title="Role and skills" description={title.trim() ? title.trim() : category}>
              <RoleSkills model={model} />
            </Step>

            {/* STEP 4: ASSESSMENT & PROCTORING RULES */}
            <Step title="Rules" description={`${selectedRuleKeys.length} active rules`}>
              <Rules model={model} />
            </Step>

            {/* STEP 5: TOOLS & COMPILER */}
            <Step
              title="Interview tools"
              description={
                [
                  model.codingOnly
                    ? 'Coding only'
                    : terminalRequired || dsaEnabled
                      ? 'AI + coding (' + compilerLangs.length + ')'
                      : '',
                  wordEditorRequired ? 'Written docs' : '',
                ]
                  .filter(Boolean)
                  .join(' · ') || 'AI only'
              }
            >
              <Tools model={model} />
            </Step>

            {/* STEP 6: QUESTIONS & CODING / DSA (4 Big Boxes + Drill-Down) */}
            <Step
              title="Questions and coding"
              description={`${selectedQuestions.length} selected · ${dsaEnabled ? `${selectedProblemIds.length} DSA` : questionMode === 'ai_adaptive' ? 'AI follow-ups' : 'Custom'}`}
            >
              <Questions model={model} />
            </Step>

            {/* STEP 7: FINAL QUESTIONS REVIEW & CLARIFY */}
            <Step title="Review questions" description={`${selectedQuestions.length} selected`}>
              <Review model={model} />
            </Step>

            {/* STEP 8: REVIEW & LAUNCH */}
            <Step
              title="Launch"
              description={model.codingOnly ? 'Coding only' : `${maxQuestions} Q · ${maxMinutes}m`}
            >
              <Launch model={model} />
            </Step>
          </Stepper>
          <PrivacyLink />
        </form>
      </div>
    </ModalDialog>
  );
}
