import { useState, useEffect } from 'react';
import { questionCount } from '@/components/shared/QuestionCount';
import { COMPILER_LANGUAGE_OPTIONS } from '@/data/roleCatalog';
import {
  Code2,
  Loader2,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Save,
  Send,
  ShieldAlert,
  Square,
  Terminal,
} from 'lucide-react';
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
    recordingPhase,
    recordingIssue,
    submittingAnswer,
    stopAiAudio,
    enableVoice,
    speakQuestion,
    setShowCodePanel,
    assistance,
    voiceNotice,
    session,
    answerText,
    finishing,
    toggleRecording,
    setAnswerText,
    submitAnswer,
    errorMsg,
    completeInterviewSession,
    turns,
    problems,
    setActiveProbIdx,
    setCodeText,
    activeProbIdx,
    activeProblem,
    codeLang,
    setCodeLang,
    allowedLanguages,
    draftNote,
    draftSaving,
    hasConflict,
    discardAndReload,
    handleSaveDraft,
    judgeBusy,
    handleRunCode,
    codeText,
    judgeOutput,
  } = model;
  const total = questionCount(session?.max_questions);
  const current = turns.filter((t) => t.role === 'ai').length;
  const [confirmFinish, setConfirmFinish] = useState(false);
  useEffect(() => setConfirmFinish(false), [current, stage, submittingAnswer, recordingPhase]);
  const recording = recordingPhase === 'recording';
  const busy = finishing || submittingAnswer || recordingPhase !== 'idle';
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
                ? 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]'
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
                        disabled={busy}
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
                    disabled={busy && !recording}
                    onClick={() => void toggleRecording()}
                    className="inline-flex items-center gap-1.5 rounded-[8px] border px-3 py-1.5 font-mono text-[12px] font-medium transition-colors"
                    style={{
                      borderColor: recording ? 'var(--accent)' : 'var(--border)',
                      backgroundColor: recording ? 'var(--accent-tint)' : 'var(--bg)',
                      color: recording ? 'var(--accent)' : 'var(--text)',
                    }}
                  >
                    {recordingPhase === 'transcribing' || recordingPhase === 'starting' ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        {recordingPhase === 'starting' ? 'Opening microphone…' : 'Transcribing…'}
                      </>
                    ) : recording ? (
                      <>
                        <Square className="h-3.5 w-3.5" />
                        Stop voice capture
                      </>
                    ) : (
                      <>
                        <Mic className="h-3.5 w-3.5" />
                        {recordingIssue ? 'Retry recording' : 'Dictate answer'}
                      </>
                    )}
                  </button>
                </div>

                {recordingIssue && (
                  <p role="alert" className="mb-3 text-sm text-[var(--status-amber-text)]">
                    {recordingIssue} Retry recording or type your answer. Nothing was submitted.
                  </p>
                )}
                <textarea
                  rows={session?.word_editor_required ? 14 : 5}
                  aria-label={session?.word_editor_required ? 'Written document' : 'Your response'}
                  readOnly={submittingAnswer || finishing}
                  maxLength={50000}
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

                {draftNote && (
                  <p role="status" className="mt-2 text-[13px] text-[var(--muted)]">
                    {draftNote}
                  </p>
                )}
                {hasConflict && (
                  <button type="button" className="r1-btn-secondary" onClick={discardAndReload}>
                    Discard local edits and load saved version
                  </button>
                )}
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
                    disabled={!answerText.trim() || busy}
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
                        : 'This question is unanswered. You can record again or type a response. Ending now sends the interview for human review without a score.'}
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
                          onClick={() => void completeInterviewSession(true)}
                        >
                          End for review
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
            {compilerEnabled && showCodePanel && (
              <MagicBentoPanel as="section" bodyClassName="flex flex-col" radius={12}>
                {problems.length > 0 && (
                  <div className="border-b border-[var(--border)] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-sans text-[13px] text-[var(--muted)]">
                        Coding Challenge
                      </span>
                      {problems.length > 1 && (
                        <div className="flex flex-wrap gap-1.5">
                          {problems.map((p, idx) => (
                            <button
                              key={p.id || idx}
                              type="button"
                              onClick={() => {
                                setActiveProbIdx(idx);
                                if (p.starterCode || p.starter_code) {
                                  setCodeText(p.starterCode || p.starter_code || '');
                                }
                              }}
                              className="rounded-[6px] border px-2 py-1 font-sans text-[13px]"
                              style={{
                                borderColor:
                                  idx === activeProbIdx ? 'var(--accent)' : 'var(--border)',
                                backgroundColor:
                                  idx === activeProbIdx ? 'var(--accent-tint)' : 'transparent',
                                color: idx === activeProbIdx ? 'var(--accent)' : 'var(--muted)',
                              }}
                            >
                              Problem {idx + 1}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    {activeProblem && (
                      <>
                        <h2 className="mt-2 font-sans text-[17px] font-semibold">
                          {activeProblem.title || activeProblem.id}
                        </h2>
                        <p className="mt-2 whitespace-pre-wrap text-[14px] leading-[1.55] text-[var(--muted)]">
                          {activeProblem.description ||
                            activeProblem.problem_statement ||
                            'Implement your solution cleanly in the editor below.'}
                        </p>
                      </>
                    )}
                  </div>
                )}

                {/* Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--bg)] px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <Terminal className="h-4 w-4 text-[var(--muted)]" aria-hidden="true" />
                    <select
                      disabled={submittingAnswer || finishing}
                      value={codeLang}
                      onChange={(e) => setCodeLang(e.target.value)}
                      aria-label="Programming language"
                      className="h-8 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-2 font-mono text-[12px]"
                    >
                      {COMPILER_LANGUAGE_OPTIONS.filter((lang) =>
                        allowedLanguages.includes(lang.id),
                      ).map((lang) => (
                        <option key={lang.id} value={lang.id}>
                          {lang.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={draftSaving || busy}
                      onClick={() => void handleSaveDraft()}
                      className="inline-flex h-8 items-center gap-1.5 rounded-[7px] border border-[var(--border)] bg-[var(--surface)] px-2.5 font-mono text-[12px]"
                    >
                      <Save className="h-3.5 w-3.5" />
                      Save draft
                    </button>
                    <button
                      type="button"
                      disabled={judgeBusy || busy}
                      onClick={() => void handleRunCode()}
                      className="inline-flex h-8 items-center gap-1.5 rounded-[7px] px-3 font-mono text-[12px] font-semibold"
                      style={{
                        backgroundColor: 'var(--accent-btn, var(--accent))',
                        color: 'var(--accent-ink)',
                      }}
                    >
                      {judgeBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
                      Run code
                    </button>
                  </div>
                </div>

                {/* Code Surface */}
                <textarea
                  rows={14}
                  spellCheck={false}
                  aria-label="Code draft"
                  readOnly={submittingAnswer || finishing}
                  maxLength={100000}
                  value={codeText}
                  onChange={(e) => setCodeText(e.target.value)}
                  className="min-h-[300px] w-full flex-1 resize-y p-4 font-mono text-[13px] leading-[1.6] outline-none"
                  style={{
                    backgroundColor: 'var(--code-surface)',
                    color: 'var(--code-text)',
                  }}
                />

                {judgeOutput && (
                  <pre
                    className="m-0 max-h-40 overflow-y-auto border-t border-[var(--border)] p-3.5 font-mono text-[12px] whitespace-pre-wrap"
                    style={{
                      backgroundColor: 'var(--bg)',
                      color: 'var(--text)',
                    }}
                  >
                    {judgeOutput}
                  </pre>
                )}
              </MagicBentoPanel>
            )}
          </div>
        </div>
      )}
    </>
  );
}
