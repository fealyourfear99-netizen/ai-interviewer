import { useState, useEffect } from 'react';
import { questionCount } from '@/components/shared/QuestionCount';
import { CodingDesk } from './CodingDesk';
import { Code2, Loader2, Mic, MicOff, RotateCcw, Send, ShieldAlert, Square } from 'lucide-react';
import { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import type { CandidatePortalModel } from './useCandidatePortal';
export function LiveInterview({ model }: { model: CandidatePortalModel }) {
  const {
    stage,
    proctorBanner,
    setProctorBanner,
    compilerEnabled,
    showCodePanel,
    speakingAi,
    lastAiTurn,
    recording,
    submittingAnswer,
    stopAiAudio,
    enableVoice,
    speakQuestion,
    setShowCodePanel,
    assistance,
    voiceNotice,
    session,
    answerText,
    transcribing,
    finishing,
    toggleRecording,
    setAnswerText,
    submitAnswer,
    errorMsg,
    completeInterviewSession,
    turns,
    judgeBusy,
    draftSaving,
  } = model;
  const total = questionCount(session?.max_questions);
  const current = turns.filter((t) => t.role === 'ai').length;
  const [confirmFinish, setConfirmFinish] = useState(false);
  useEffect(() => setConfirmFinish(false), [current, stage, submittingAnswer]);
  const busy =
    judgeBusy || draftSaving || finishing || submittingAnswer || recording || transcribing;
  if (
    stage === 'in_progress' &&
    (session?.interview_type === 'coding_only' || model.codingReview)
  ) {
    const count = Object.keys(model.submissions).length;
    return (
      <div className="space-y-4">
        {proctorBanner && <p role="alert">{proctorBanner}</p>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl">
            {model.codingReview ? 'Review your code' : 'Coding assessment'}
          </h1>
          <span>
            {count} of {model.problems.length} submitted
          </span>
        </div>
        <CodingDesk model={model} />
        {errorMsg && <p role="alert">{errorMsg}</p>}
        <div className="flex flex-wrap items-center justify-end gap-3">
          {confirmFinish && (
            <>
              <p role="alert">Only submitted solutions count. You can’t edit after finishing.</p>
              <button className="r1-btn-secondary" onClick={() => setConfirmFinish(false)}>
                Keep editing
              </button>
            </>
          )}
          <button
            className="r1-btn-primary"
            disabled={busy}
            onClick={() =>
              confirmFinish ? void completeInterviewSession() : setConfirmFinish(true)
            }
          >
            {finishing ? 'Finishing…' : confirmFinish ? 'Confirm and finish' : 'Finish assessment'}
          </button>
        </div>
      </div>
    );
  }
  return (
    <>
      {stage === 'in_progress' && (
        <div className="space-y-4">
          {proctorBanner && (
            <div
              className="flex items-center justify-between gap-3 rounded-[10px] border px-4 py-2.5 text-[13px]"
              style={{
                borderColor: 'var(--status-amber-text)',
                backgroundColor: 'var(--status-amber-bg)',
                color: 'var(--status-amber-text)',
              }}
            >
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>{proctorBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => setProctorBanner(null)}
                className="font-sans text-[13px] underline"
              >
                Dismiss
              </button>
            </div>
          )}

          <div
            className={`grid gap-6 ${
              compilerEnabled && showCodePanel
                ? 'lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]'
                : 'mx-auto max-w-3xl'
            }`}
          >
            {/* Left Column: Interview Prompt & Response */}
            <section className="flex min-w-0 flex-col gap-5">
              {current > 0 && (
                <div className="fh-progress">
                  <span>
                    Question {current} of {total}
                  </span>
                  <progress aria-label="Question progress" max={total} value={current} />
                </div>
              )}
              <MagicBentoPanel bodyClassName="p-6" radius={12}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{
                        backgroundColor: speakingAi ? 'var(--accent)' : 'var(--status-green-text)',
                      }}
                    />
                    <span className="font-sans text-[13px] text-[var(--muted)]">
                      {lastAiTurn?.skill || 'Technical Screening'}
                      {lastAiTurn?.isFollowUp ? ' · Follow-up' : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {lastAiTurn?.text && (
                      <button
                        type="button"
                        disabled={recording || submittingAnswer}
                        onClick={() => {
                          if (speakingAi) stopAiAudio();
                          else {
                            enableVoice();
                            void speakQuestion(lastAiTurn.text);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-[7px] border border-[var(--border)] px-3 py-2 font-sans text-[13px] text-[var(--muted)] hover:text-[var(--text)]"
                      >
                        <RotateCcw className="h-3 w-3" />
                        {speakingAi ? 'Stop voice' : 'Repeat question'}
                      </button>
                    )}
                    {compilerEnabled && (
                      <button
                        type="button"
                        onClick={() => setShowCodePanel((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-[7px] border border-[var(--border)] px-3 py-2 font-sans text-[13px] text-[var(--muted)] hover:text-[var(--text)]"
                      >
                        <Code2 className="h-3 w-3" />
                        {showCodePanel ? 'Hide editor' : 'Code editor'}
                      </button>
                    )}
                  </div>
                </div>

                <h1 className="mt-4 font-display text-[28px] leading-[1.2] tracking-[-0.015em] sm:text-[32px]">
                  {lastAiTurn?.text || 'Preparing your next question…'}
                </h1>
                <p role="status" className="mt-3 text-sm text-[var(--muted)]">
                  {assistance || 'You can say or type “Please clarify” or “Repeat the question”.'}
                </p>
              </MagicBentoPanel>

              {voiceNotice && <p role="status">{voiceNotice}</p>}
              {/* Answer Input */}
              <MagicBentoPanel bodyClassName="p-5" radius={12}>
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-sans text-[13px] text-[var(--muted)]">
                    {session?.word_editor_required
                      ? 'Written docs · ' +
                        (answerText.trim() ? answerText.trim().split(/\s+/).length : 0) +
                        ' words'
                      : 'Your response'}
                  </span>
                  <button
                    type="button"
                    disabled={transcribing || submittingAnswer || finishing}
                    onClick={() => void toggleRecording()}
                    className="inline-flex items-center gap-1.5 rounded-[8px] border px-3 py-1.5 font-mono text-[12px] font-medium transition-colors"
                    style={{
                      borderColor: recording ? 'var(--accent)' : 'var(--border)',
                      backgroundColor: recording ? 'var(--accent-tint)' : 'var(--bg)',
                      color: recording ? 'var(--accent)' : 'var(--text)',
                    }}
                  >
                    {transcribing ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Transcribing…
                      </>
                    ) : recording ? (
                      <>
                        <Square className="h-3.5 w-3.5" />
                        Stop voice capture
                      </>
                    ) : (
                      <>
                        <Mic className="h-3.5 w-3.5" />
                        Dictate answer
                      </>
                    )}
                  </button>
                </div>

                <textarea
                  rows={session?.word_editor_required ? 14 : 5}
                  aria-label={session?.word_editor_required ? 'Written document' : 'Your response'}
                  value={answerText}
                  onChange={(e) => setAnswerText(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                      e.preventDefault();
                      void submitAnswer();
                    }
                  }}
                  placeholder={
                    session?.word_editor_required
                      ? 'Write your response here. Use paragraphs to structure your answer.'
                      : 'Type your answer or use Dictate answer above…'
                  }
                  className="w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3.5 text-[15px] leading-[1.55] text-[var(--text)] outline-none focus:border-[var(--accent)]"
                />

                {errorMsg && (
                  <p className="mt-2.5 text-[13px] text-[var(--status-red-text)]">{errorMsg}</p>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={busy}
                    aria-expanded={confirmFinish}
                    onClick={() => setConfirmFinish(!confirmFinish)}
                    className="inline-flex items-center gap-1.5 text-[13px] text-[var(--muted)] hover:text-[var(--text)]"
                  >
                    <MicOff className="h-3.5 w-3.5" />
                    {finishing ? 'Submitting session…' : 'Finish interview early'}
                  </button>
                  <button
                    type="button"
                    disabled={
                      !answerText.trim() ||
                      submittingAnswer ||
                      finishing ||
                      recording ||
                      transcribing
                    }
                    onClick={() => void submitAnswer()}
                    className="r1-btn-primary disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {submittingAnswer ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Evaluating…
                      </>
                    ) : (
                      <>
                        {current === total ? 'Submit final answer' : 'Submit answer'}
                        <Send className="h-4 w-4" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </div>
                {confirmFinish && !busy && (
                  <div
                    role="group"
                    aria-label="Finish early"
                    className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4"
                  >
                    <p role="status" className="text-sm">
                      {answerText.trim()
                        ? 'You have an unsent answer. Submit it above, or clear the text to end early without it.'
                        : 'End this interview now? Only submitted answers will count. You won’t be able to return.'}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="r1-btn-primary"
                        onClick={() => setConfirmFinish(false)}
                      >
                        Keep answering
                      </button>
                      {!answerText.trim() && (
                        <button
                          type="button"
                          className="r1-btn-secondary"
                          onClick={() => void completeInterviewSession()}
                        >
                          End interview
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </MagicBentoPanel>

              {/* Previous turns transcript */}
              {turns.length > 1 && (
                <MagicBentoPanel
                  bodyClassName="max-h-60 space-y-2.5 overflow-y-auto p-4"
                  radius={12}
                >
                  <p className="font-mono text-xs text-[var(--muted)]">
                    Session transcript ({turns.length - 1} previous turns)
                  </p>
                  {turns.slice(0, -1).map((t, idx) => (
                    <div
                      key={idx}
                      className="rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-[13px]"
                    >
                      <span className="font-mono text-xs text-[var(--muted)]">
                        {t.role === 'ai' ? 'Interviewer' : t.role === 'system' ? 'System' : 'You'}
                      </span>
                      <p className="mt-1 leading-[1.5] text-[var(--text)]">{t.text}</p>
                    </div>
                  ))}
                </MagicBentoPanel>
              )}
            </section>

            {/* Right Column: Embedded Coding / SQL Workbench */}
            {compilerEnabled && showCodePanel && <CodingDesk model={model} />}
          </div>
        </div>
      )}
    </>
  );
}
