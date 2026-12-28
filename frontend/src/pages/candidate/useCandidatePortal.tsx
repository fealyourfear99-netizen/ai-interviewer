import { useInterviewDraft } from './useInterviewDraft';
import { startRoom, submitTranscript, type QuestionReady } from '@/lib/roomEvents';
import notice from '../../../../backend/src/interview/notice.json';
import { useAnswerRecording } from './useAnswerRecording';
import { deviceSpeech, requestVoice } from '@/lib/interviewVoice';
import { useInterviewRoom } from '@/hooks/useInterviewRoom';
import { interviewChannels, interviewDestination } from '@/lib/interviewLinks';
import { compilerLanguages } from '@/data/roleCatalog';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { apiFetch, ApiError } from '@/lib/api';
import { useTheme } from '@/hooks/useTheme';
import { type FinalReport } from '@/components/candidate/CandidateScorecard';
import {
  type Stage,
  type InterviewSessionPayload,
  type InterviewTurn,
  type CodingProblem,
} from './types';

export function useCandidatePortal() {
  const params = useParams<{ token?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isDark, toggleTheme } = useTheme();

  const resolvedToken = useMemo(() => {
    const raw = params.token || searchParams.get('token') || '';
    return raw.trim();
  }, [params.token, searchParams]);

  const publicJobId = searchParams.get('job')?.trim();
  const source = interviewChannels.find((ch) => ch.source === searchParams.get('source'))?.source;
  const [entryInput, setEntryInput] = useState('');
  const [stage, setStage] = useState<Stage>(resolvedToken || publicJobId ? 'loading' : 'entry');
  const [errorMsg, setErrorMsg] = useState('');
  const [session, setSession] = useState<InterviewSessionPayload | null>(null);

  // Job Self-Registration fields
  const [ageNonce, setAgeNonce] = useState('');
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regResumeText, setRegResumeText] = useState('');
  const [regSubmitting, setRegSubmitting] = useState(false);

  // Consent + Resume Upload
  const [consentChecked, setConsentChecked] = useState(false);
  const [consentSubmitting, setConsentSubmitting] = useState(false);
  const [resumeBusy, setResumeBusy] = useState(false);
  const [resumeNote, setResumeNote] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Pre-flight Audio Check
  const [preflightBusy, setPreflightBusy] = useState(false);

  // Live Interview
  const [turns, setTurns] = useState<InterviewTurn[]>([]);
  const {
    fields: { answer: answerText, code: codeText, lang: codeLang },
    edit,
    restore,
    advance,
    flush,
    draftNote,
    draftSaving,
    hasConflict,
    discardAndReload,
  } = useInterviewDraft(resolvedToken);
  const deadline = useRef(0);
  const [submittingAnswer, setSubmittingAnswer] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(900);
  const [ttsMuted, setTtsMuted] = useState(false);
  const [finalReport, setFinalReport] = useState<FinalReport | null>(null);
  const [voiceNotice, setVoiceNotice] = useState('');
  const [assistance, setAssistance] = useState('');
  const voiceFetch = useRef<AbortController | null>(null);
  const lastClip = useRef<{ token: string; text: string; blob: Blob } | null>(null);
  useEffect(() => {
    lastClip.current = null;
  }, [resolvedToken]);
  const utterance = useRef<SpeechSynthesisUtterance | null>(null);
  const audioUrl = useRef('');
  const [speakingAi, setSpeakingAi] = useState(false);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  // Coding workbench
  const needsResume = Boolean(session?.resume_required && !session.resume_attached);
  const allowedLanguages = compilerLanguages(session?.compiler_languages);
  const compilerEnabled = Boolean(
    session?.terminal_required || session?.leetcode_problems?.length || session?.custom_problem,
  );
  const [showCodePanel, setShowCodePanel] = useState(false);
  const [activeProbIdx, setActiveProbIdx] = useState(0);
  const [judgeOutput, setJudgeOutput] = useState<string | null>(null);
  const [judgeBusy, setJudgeBusy] = useState(false);

  // Proctoring & post-interview feedback
  const [warningsCount, setWarningsCount] = useState(0);
  const [proctorBanner, setProctorBanner] = useState<string | null>(null);
  const [fbEmail, setFbEmail] = useState('');
  const [fbRating, setFbRating] = useState('5');
  const [fbMessage, setFbMessage] = useState('');
  const [fbStatus, setFbStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [fbBusy, setFbBusy] = useState(false);

  const problems = useMemo<CodingProblem[]>(() => {
    if (!session) return [];
    const list: CodingProblem[] = [];
    if (Array.isArray(session.leetcode_problems)) {
      for (const p of session.leetcode_problems) {
        if (p && typeof p === 'object') list.push(p);
      }
    }
    if (session.custom_problem && typeof session.custom_problem === 'object') {
      const exists = list.some((p) => p.id === session.custom_problem?.id);
      if (!exists) list.push(session.custom_problem);
    }
    return list;
  }, [session]);

  const activeProblem = problems[activeProbIdx] || problems[0] || null;

  const lastAiTurn = useMemo(() => {
    for (let i = turns.length - 1; i >= 0; i -= 1) {
      if (turns[i].role === 'ai') return turns[i];
    }
    return null;
  }, [turns]);

  const stopAiAudio = useCallback(() => {
    voiceFetch.current?.abort();
    if (utterance.current) {
      utterance.current = null;
      window.speechSynthesis.cancel();
    }
    const audio = audioElRef.current;
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
    }
    if (audioUrl.current) URL.revokeObjectURL(audioUrl.current);
    audioUrl.current = '';
    setSpeakingAi(false);
    setVoiceNotice('');
  }, []);

  // Unlock one media element during a user gesture, before awaiting the question.
  const enableVoice = () => {
    if (ttsMuted || audioElRef.current) return;
    const audio = new Audio(
      'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQIAAACAgA==',
    );
    audioElRef.current = audio;
    void audio.play().catch(() => {});
  };

  const speakQuestion = useCallback(
    async (text: string, deviceOnly = false, preview = false) => {
      if (ttsMuted || !text.trim()) return;
      stopAiAudio();
      const controller = new AbortController();
      voiceFetch.current = controller;
      const { signal } = controller;
      setSpeakingAi(true);

      const play = (blob: Blob) =>
        new Promise<void>((resolve, reject) => {
          if (signal.aborted) return resolve();
          const audio = (audioElRef.current ??= new Audio());
          if (audioUrl.current) URL.revokeObjectURL(audioUrl.current);
          audioUrl.current = URL.createObjectURL(blob);
          const cleanup = () => {
            signal.removeEventListener('abort', done);
            audio.onended = null;
            audio.onerror = null;
          };
          const done = () => {
            cleanup();
            resolve();
          };
          const failed = (error: unknown) => {
            if (signal.aborted) return;
            cleanup();
            reject(error);
          };
          signal.addEventListener('abort', done, { once: true });
          audio.onended = done;
          audio.onerror = failed;
          audio.src = audioUrl.current;
          void audio.play().catch(failed);
        });

      try {
        if (deviceOnly) throw new Error('Local guidance');
        const clip = lastClip.current;
        const cached = clip?.token === resolvedToken && clip.text === text ? clip.blob : null;
        setVoiceNotice('Loading interviewer audio…');
        const audio =
          cached ?? (await requestVoice(text, preview ? undefined : resolvedToken, signal));
        if (signal.aborted) return;
        lastClip.current = { token: resolvedToken, text, blob: audio };
        setVoiceNotice('');
        await play(audio);
        if (!signal.aborted) {
          setSpeakingAi(false);
          setVoiceNotice('');
        }
      } catch (error) {
        if (signal.aborted) return;
        setSpeakingAi(false);
        const retry = preview ? 'Test voice' : 'Repeat question';
        if (error instanceof DOMException && error.name === 'NotAllowedError') {
          setVoiceNotice('Playback was blocked. Select ' + retry + ' to enable sound.');
          return;
        }
        const speech = deviceSpeech(text);
        const unavailable = () => {
          if (signal.aborted) return;
          setSpeakingAi(false);
          setVoiceNotice('Audio could not start. Check your connection and select ' + retry + '.');
        };
        if (!speech) return unavailable();
        utterance.current = speech;
        speech.onend = () => {
          if (!signal.aborted) {
            setSpeakingAi(false);
            setVoiceNotice('');
          }
        };
        speech.onerror = unavailable;
        setSpeakingAi(true);
        setVoiceNotice('Using device voice');
        try {
          window.speechSynthesis.resume();
          window.speechSynthesis.speak(speech);
        } catch {
          unavailable();
        }
      }
    },
    [resolvedToken, stopAiAudio, ttsMuted],
  );

  const handleClosed = useCallback(
    (error: unknown) => {
      if (!(error instanceof ApiError) || error.payload.code !== 'HIRING_CLOSED') return false;
      stopAiAudio();
      setStage('hiring_closed');
      return true;
    },
    [stopAiAudio],
  );

  const loadSession = useCallback(
    async (tok: string, signal?: AbortSignal) => {
      if (!tok) {
        setStage('entry');
        return;
      }
      setStage('loading');
      setErrorMsg('');
      try {
        const data = await apiFetch<InterviewSessionPayload>(`/i/${encodeURIComponent(tok)}`, {
          skipAuth: true,
          signal,
        });
        if (signal?.aborted) return;
        if (data.ageRequired) {
          setSession(null);
          setStage('age_check');
          return;
        }
        setSession(data);
        setFinalReport(data.finalReport ?? null);
        if (data.candidate_email) setFbEmail(data.candidate_email);

        if (data.isJobLink) {
          setAgeNonce('');
          setRegEmail('');
          setStage('job_register');
          return;
        }

        if (Array.isArray(data.turns)) {
          const current = data.currentQuestion;
          setTurns(
            data.turns.map((t) =>
              current?.version === 1 &&
              current.type === 'question.ready' &&
              t.idx === current.revision &&
              current.interviewId === data.id &&
              t.role === 'ai'
                ? { ...t, event: current }
                : t,
            ),
          );
        }
        const seconds = data.remainingSeconds ?? (data.max_minutes ?? 15) * 60;
        deadline.current = Date.now() + seconds * 1000;
        setRemainingSeconds(seconds);
        const languages = compilerLanguages(data.compiler_languages);
        restore(
          data,
          data.code_lang && languages.includes(data.code_lang) ? data.code_lang : languages[0],
        );
        setActiveProbIdx(0);
        setShowCodePanel(false);
        if (
          (data.leetcode_problems && data.leetcode_problems.length > 0) ||
          Boolean(data.custom_problem)
        ) {
          setShowCodePanel(true);
        }
        if (typeof data.proctor_warnings === 'number') {
          setWarningsCount(data.proctor_warnings);
        }

        const st = (data.state || '').toLowerCase();
        if (st === 'disqualified') {
          setStage('disqualified');
        } else if (st === 'completed' || st === 'report_ready') {
          setStage('completed');
        } else if (st === 'in_progress' && data.consentAccepted) {
          setStage(data.turns?.some((t) => t.role === 'ai') ? 'in_progress' : 'preflight');
        } else {
          setStage('consent');
        }
      } catch (err) {
        if (signal?.aborted || handleClosed(err)) return;
        setErrorMsg(
          err instanceof ApiError
            ? err.message
            : 'Unable to load interview session. Verify your link or token.',
        );
        setStage('error');
      }
    },
    [handleClosed, restore],
  );

  useEffect(() => {
    const controller = new AbortController();
    setConsentChecked(false);
    if (resolvedToken) {
      void loadSession(resolvedToken, controller.signal);
    } else if (publicJobId) {
      setStage('loading');
      setErrorMsg('');
      void apiFetch<{ id: string; title: string; company_name?: string }>(
        '/public/jobs/' + encodeURIComponent(publicJobId),
        { skipAuth: true, signal: controller.signal },
      )
        .then((job) => {
          if (controller.signal.aborted) return;
          if (job.id !== publicJobId) throw new Error('Interview unavailable');
          setSession({
            isJobLink: true,
            jobId: job.id,
            jobTitle: job.title,
            companyName: job.company_name,
          });
          setAgeNonce('');
          setRegEmail('');
          setStage('job_register');
        })
        .catch((err) => {
          if (controller.signal.aborted || handleClosed(err)) return;
          setErrorMsg(
            'This interview could not be loaded. Check the link or contact the recruiter.',
          );
          setStage('error');
        });
    } else {
      setErrorMsg('');
      setStage('entry');
    }
    return () => {
      controller.abort();
      stopAiAudio();
    };
  }, [resolvedToken, publicJobId, handleClosed, loadSession, stopAiAudio]);

  useEffect(() => {
    if (stage !== 'error' || !resolvedToken) return;
    const retry = () => void loadSession(resolvedToken);
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [stage, resolvedToken, loadSession]);

  // Recompute from the deadline so throttled tabs cannot pause the clock.
  useEffect(() => {
    if (stage !== 'in_progress' || session?.show_timer === false || session?.show_timer === 0) {
      return;
    }
    const tick = () =>
      setRemainingSeconds(Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000)));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [stage, session?.show_timer]);

  const live = stage === 'in_progress';
  const capture = useAnswerRecording(
    resolvedToken,
    live ? lastAiTurn?.event : undefined,
    (text) => edit({ answer: [answerText.trim(), text].filter(Boolean).join(' ') }),
    handleClosed,
  );
  const room = useInterviewRoom(
    live,
    resolvedToken,
    lastAiTurn?.event,
    (reason) => {
      advance();
      setSession((prev) => prev && { ...prev, disqualified_reason: reason });
      setStage('disqualified');
    },
    (reason) => {
      setWarningsCount((n) => n + 1);
      setProctorBanner(reason + ' Resume in fullscreen to continue.');
    },
    () => {
      stopAiAudio();
      capture.interrupt();
    },
  );
  const blocked = live && room.gate !== null;

  const handleEntrySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const destination = interviewDestination(entryInput);
    if (!destination) {
      setErrorMsg('Paste the full interview link or the code from your invitation.');
      return;
    }
    setErrorMsg('');
    navigate(destination);
  };

  const handleJobRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.jobId) return;
    setRegSubmitting(true);
    setErrorMsg('');
    try {
      const res = await apiFetch<{ token: string }>(
        `/public/jobs/${encodeURIComponent(session.jobId)}/start`,
        {
          method: 'POST',
          skipAuth: true,
          body: JSON.stringify({
            ageNonce,
            name: regName.trim(),
            email: regEmail.trim(),
            phone: regPhone.trim(),
            resume_text: regResumeText.trim(),
            source: source || 'interview_portal',
          }),
        },
      );
      if (res.token) {
        navigate(`/interview/${encodeURIComponent(res.token)}`, { replace: true });
      }
    } catch (err) {
      if (handleClosed(err)) return;
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to start session.');
    } finally {
      setRegSubmitting(false);
    }
  };

  const handleResumeUpload = async (file: File | string) => {
    if (!resolvedToken) return;
    setResumeBusy(true);
    setResumeNote(null);
    try {
      const fd = new FormData();
      if (typeof file !== 'string') fd.append('resume', file);
      const res = await apiFetch<{ success?: boolean; data?: { skills?: string[] } }>(
        `/i/${encodeURIComponent(resolvedToken)}/resume`,
        {
          method: 'POST',
          skipAuth: true,
          body: typeof file === 'string' ? JSON.stringify({ text: file.trim() }) : fd,
        },
      );
      if (!res.success) throw new Error('Resume was not saved.');
      setSession((prev) => (prev ? { ...prev, resume_attached: true } : prev));
      const count = res.data?.skills?.length || 0;
      setResumeNote(
        count > 0
          ? `Resume parsed (${count} skills extracted for tailored questions).`
          : 'Resume attached cleanly for this screening.',
      );
      return true;
    } catch (err) {
      if (handleClosed(err)) return;
      setResumeNote(err instanceof ApiError ? err.message : 'Resume upload failed.');
    } finally {
      setResumeBusy(false);
    }
  };

  const handleConsentContinue = async () => {
    if (!resolvedToken || !consentChecked || needsResume || resumeBusy) return;
    setConsentSubmitting(true);
    setErrorMsg('');
    try {
      const accepted = await apiFetch<{ startedAt?: string }>(
        `/i/${encodeURIComponent(resolvedToken)}/consent`,
        {
          method: 'POST',
          skipAuth: true,
          body: JSON.stringify({ accepted: true, version: notice.version }),
        },
      );
      if (accepted.startedAt)
        deadline.current =
          Date.parse(accepted.startedAt) + (session?.remainingSeconds ?? 900) * 1000;
      setStage(session?.turns?.some((t) => t.role === 'ai') ? 'in_progress' : 'preflight');
    } catch (err) {
      if (handleClosed(err)) return;
      setErrorMsg(err instanceof ApiError ? err.message : 'Could not save consent.');
    } finally {
      setConsentSubmitting(false);
    }
  };

  const previewVoice = () => {
    enableVoice();
    void speakQuestion('Hello. Can you hear me?', false, true);
  };

  const beginLiveInterview = async () => {
    if (!resolvedToken || !session?.id) return;
    stopAiAudio();
    enableVoice();
    setPreflightBusy(true);
    if (!(await room.enter())) {
      setPreflightBusy(false);
      return;
    }
    setErrorMsg('');
    try {
      const res = await apiFetch<{
        isCompleted?: boolean;
        event?: QuestionReady;
        skill?: string;
        level?: number;
        isFollowUp?: boolean;
      }>(`/i/${encodeURIComponent(resolvedToken)}/answer`, {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify(startRoom(session.id)),
      });

      if (res.isCompleted) {
        room.leave();
        await completeInterviewSession();
        return;
      }

      if (
        res.event?.type !== 'question.ready' ||
        res.event.version !== 1 ||
        res.event.revision !== 1 ||
        res.event.interviewId !== session.id
      )
        throw new Error('Unexpected question');
      advance(res.event);
      setTurns([
        {
          idx: res.event.revision,
          event: res.event,
          role: 'ai',
          text: res.event.text,
          skill: res.skill,
          level: res.level,
          isFollowUp: res.isFollowUp,
        },
      ]);
      if (room.canPlay()) void speakQuestion(res.event.spokenText);
      setStage('in_progress');
    } catch (err) {
      room.leave();
      if (handleClosed(err)) return;
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to start interview.');
    } finally {
      setPreflightBusy(false);
    }
  };

  const completeInterviewSession = async (endEarly = false) => {
    if (blocked || room.ending.current || capture.active.current || finishing) return;
    if (endEarly && (answerText.trim() || submittingAnswer)) return;
    if (!resolvedToken) return;
    stopAiAudio();
    setErrorMsg('');
    setFinishing(true);
    try {
      if (endEarly && !(await flush())) {
        setErrorMsg('Save your draft before finishing. Check your connection and retry.');
        return;
      }
      const result = await apiFetch<{ finalReport: FinalReport }>(
        `/i/${encodeURIComponent(resolvedToken)}/finish`,
        {
          method: 'POST',
          skipAuth: true,
          body: JSON.stringify({
            ...(compilerEnabled ? { code_draft: codeText, code_lang: codeLang } : {}),
            ...(endEarly
              ? { endAtQuestion: lastAiTurn?.idx, recordingFailed: Boolean(capture.issue) }
              : {}),
          }),
        },
      );
      if (room.ending.current) return;
      advance();
      setFinalReport(result.finalReport);
      setStage('completed');
    } catch (err) {
      if (handleClosed(err)) return;
      if (room.ending.current) return;
      if (err instanceof ApiError && err.status === 409 && !room.ending.current) {
        await loadSession(resolvedToken);
        setErrorMsg(err.message);
        return;
      }
      setErrorMsg(
        err instanceof ApiError && err.status === 402
          ? err.message
          : 'We couldn’t confirm submission. Check your connection and try again.',
      );
      if (!endEarly) setStage('completed');
    } finally {
      setFinishing(false);
    }
  };

  const submitAnswer = async () => {
    if (blocked || room.ending.current) return;
    if (
      !resolvedToken ||
      !answerText.trim() ||
      submittingAnswer ||
      finishing ||
      capture.active.current
    )
      return;
    if (!lastAiTurn?.event || lastAiTurn.event.interviewId !== session?.id) {
      setErrorMsg('Reload the interview to confirm the current question.');
      return;
    }
    stopAiAudio();
    setAssistance('');
    const submitted = answerText.trim();
    setSubmittingAnswer(true);
    setErrorMsg('');
    if (!(await flush())) {
      setSubmittingAnswer(false);
      setErrorMsg('Your answer wasn’t submitted. Check your connection and retry.');
      return;
    }

    const optimisticCandidate: InterviewTurn = {
      idx: turns.length + 1,
      role: 'candidate',
      text: submitted,
    };
    setTurns((prev) => [...prev, optimisticCandidate]);

    try {
      const res = await apiFetch<{
        isCompleted?: boolean;
        event?: QuestionReady;
        skill?: string;
        level?: number;
        assistance?: string;
        intent?: string;
        isFollowUp?: boolean;
      }>(`/i/${encodeURIComponent(resolvedToken)}/answer`, {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify(submitTranscript(lastAiTurn.event, submitted)),
      });

      if (room.ending.current) return;
      if (res.assistance) {
        edit({ answer: '' });
        setTurns((prev) => prev.filter((t) => t !== optimisticCandidate));
        setAssistance(res.intent === 'repeat' ? 'Here’s the question again.' : res.assistance);
        if (room.canPlay()) void speakQuestion(res.assistance, res.intent !== 'repeat');
        return;
      }

      if (res.isCompleted) {
        advance();
        await completeInterviewSession();
        return;
      }

      if (
        res.event?.type !== 'question.ready' ||
        res.event.version !== 1 ||
        res.event.interviewId !== session?.id ||
        res.event.revision !== lastAiTurn.event.revision + 2
      )
        throw new Error('Unexpected question');
      const ready = res.event;
      advance(ready);
      setTurns((prev) => [
        ...prev,
        {
          idx: ready.revision,
          event: ready,
          role: 'ai',
          text: ready.text,
          skill: res.skill,
          level: res.level,
          isFollowUp: res.isFollowUp,
        },
      ]);
      if (
        ready.mode === 'coding' ||
        res.skill?.toLowerCase().includes('coding') ||
        res.skill?.toLowerCase().includes('dsa') ||
        ready.text.toLowerCase().includes('coding terminal')
      ) {
        setShowCodePanel(true);
      }
      if (room.canPlay()) void speakQuestion(res.event.spokenText);
    } catch (err) {
      if (handleClosed(err)) return;
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Answer submission failed. Please retry.',
      );
      setTurns((prev) => prev.filter((t) => t !== optimisticCandidate));
    } finally {
      setSubmittingAnswer(false);
    }
  };

  const toggleRecording = () => {
    if (blocked || room.ending.current || submittingAnswer || finishing) return;
    stopAiAudio();
    setErrorMsg('');
    return capture.toggle(room);
  };

  const handleRunCode = async () => {
    if (!resolvedToken || !codeText.trim()) return;
    setJudgeBusy(true);
    setJudgeOutput(null);
    try {
      if (!(await flush())) {
        setJudgeOutput('Reconnect to save and run your code.');
        return;
      }
      const res = await apiFetch<{
        success?: boolean;
        blindMode?: boolean;
        message?: string;
        result?: { passedCount: number; totalCount: number; status?: string };
      }>('/api/compiler/judge', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({
          problemId: activeProblem?.id || session?.leetcode_problem || 'custom',
          lang: codeLang,
          code: codeText,
          token: resolvedToken,
        }),
      });
      if (res.blindMode) {
        setJudgeOutput(
          res.message ||
            'Your solution has been evaluated. The results are in your interview report.',
        );
      } else if (res.result) {
        const { status, passedCount, totalCount } = res.result;
        setJudgeOutput(
          `${status || 'Run complete'} · ${passedCount}/${totalCount} tests credited.`,
        );
      } else {
        setJudgeOutput(res.message || 'Submission recorded.');
      }
    } catch (err) {
      if (handleClosed(err)) return;
      setJudgeOutput(err instanceof ApiError ? err.message : 'Execution failed.');
    } finally {
      setJudgeBusy(false);
    }
  };

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFbBusy(true);
    setFbStatus(null);
    try {
      await apiFetch('/api/feedback', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({
          name: session?.candidate_name || 'Candidate',
          email: fbEmail.trim(),
          rating: fbRating,
          category: 'candidate_experience',
          message: fbMessage.trim() || 'Smooth interview session.',
          sourcePage: 'candidate_interview',
        }),
      });
      setFbStatus({ kind: 'ok', text: 'Thank you. Your feedback was logged for our team.' });
      setFbMessage('');
    } catch (err) {
      setFbStatus({
        kind: 'err',
        text: err instanceof ApiError ? err.message : 'Could not send feedback.',
      });
    } finally {
      setFbBusy(false);
    }
  };
  return {
    room,
    blocked,
    live,
    session,
    stage,
    warningsCount,
    remainingSeconds,
    stopAiAudio,
    setTtsMuted,
    ttsMuted,
    toggleTheme,
    isDark,
    handleEntrySubmit,
    clearEntryError: () => setErrorMsg(''),
    entryInput,
    setEntryInput,
    errorMsg,
    navigate,
    handleJobRegister,
    regName,
    setRegName,
    resolvedToken,
    loadSession,
    ageNonce,
    setAgeNonce,
    regEmail,
    setRegEmail,
    regPhone,
    setRegPhone,
    regResumeText,
    setRegResumeText,
    regSubmitting,
    needsResume,
    fileInputRef,
    handleResumeUpload,
    resumeBusy,
    resumeNote,
    consentChecked,
    setConsentChecked,
    consentSubmitting,
    handleConsentContinue,
    preflightBusy,
    speakingAi,
    previewVoice,
    voiceNotice,
    beginLiveInterview,
    proctorBanner,
    setProctorBanner,
    compilerEnabled,
    showCodePanel,
    lastAiTurn,
    recordingPhase: capture.phase,
    recordingIssue: capture.issue,
    submittingAnswer,
    enableVoice,
    speakQuestion,
    setShowCodePanel,
    assistance,
    answerText,
    finishing,
    toggleRecording,
    setAnswerText: (answer: string) => edit({ answer }),
    submitAnswer,
    completeInterviewSession,
    turns,
    problems,
    setActiveProbIdx,
    setCodeText: (code: string) => edit({ code }),
    activeProbIdx,
    activeProblem,
    codeLang,
    setCodeLang: (lang: string) => edit({ lang }),
    allowedLanguages,
    draftNote,
    draftSaving,
    hasConflict,
    discardAndReload,
    handleSaveDraft: () => {
      edit({ code: codeText, lang: codeLang });
      return flush();
    },
    judgeBusy,
    handleRunCode,
    codeText,
    judgeOutput,
    finalReport,
    handleFeedbackSubmit,
    fbEmail,
    setFbEmail,
    fbRating,
    setFbRating,
    fbMessage,
    setFbMessage,
    fbStatus,
    fbBusy,
  };
}
export type CandidatePortalModel = ReturnType<typeof useCandidatePortal>;
