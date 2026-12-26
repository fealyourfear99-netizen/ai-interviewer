import notice from '../../../../backend/src/interview/notice.json';
import { report as reportIncident } from '@/lib/incidents/recovery';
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

function starter(p: CodingProblem | undefined, lang: string, mode?: string) {
  return (
    (mode === 'fix_bug' ? p?.buggy_starter?.[lang] : undefined) ??
    p?.starter?.[lang] ??
    p?.starter_code_map?.[lang] ??
    p?.starterCode ??
    p?.starter_code ??
    ''
  );
}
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
  const [answerText, setAnswerText] = useState('');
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

  // Voice recording -> /i/:token/transcribe
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recStreamRef = useRef<MediaStream | null>(null);

  // Coding workbench
  const needsResume = Boolean(session?.resume_required && !session.resume_attached);
  const allowedLanguages = compilerLanguages(session?.compiler_languages);
  const compilerEnabled = Boolean(
    session?.terminal_required || session?.leetcode_problems?.length || session?.custom_problem,
  );
  const [codingReview, setCodingReview] = useState(false);
  const [showCodePanel, setShowCodePanel] = useState(false);
  const [activeProbIdx, setActiveProbIdx] = useState(0);
  const [codeLang, setCodeLang] = useState('javascript');
  const [codeText, setCodeText] = useState('// Write your solution here\n');
  const [judgeOutput, setJudgeOutput] = useState<{
    title: string;
    details?: string;
    passed?: number;
    total?: number;
    runtime?: number;
  } | null>(null);
  const drafts = useRef(new Map<string, string>());
  const [submissions, setSubmissions] = useState<Record<number, { lang: string; code: string }>>(
    {},
  );
  const [judgeBusy, setJudgeBusy] = useState(false);
  const [draftSaving, setDraftSaving] = useState(false);
  const [draftNote, setDraftNote] = useState<string | null>(null);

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

  function changeEditor(index: number, lang: string) {
    drafts.current.set(activeProbIdx + ':' + codeLang, codeText);
    setCodeText(
      drafts.current.get(index + ':' + lang) ??
        starter(problems[index], lang, session?.dsa_question_mode),
    );
    setCodeLang(lang);
    setActiveProbIdx(index);
    setJudgeOutput(null);
    setDraftNote(null);
  }
  function editCode(text: string) {
    setCodeText(text);
    setJudgeOutput(null);
    setDraftNote(null);
  }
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
      recStreamRef.current?.getTracks().forEach((track) => track.stop());
      setStage('hiring_closed');
      return true;
    },
    [stopAiAudio],
  );

  const loadSession = useCallback(
    async (tok: string) => {
      if (!tok) {
        setStage('entry');
        return;
      }
      setStage('loading');
      setErrorMsg('');
      try {
        const data = await apiFetch<InterviewSessionPayload>(`/i/${encodeURIComponent(tok)}`, {
          skipAuth: true,
        });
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
          setTurns(data.turns);
        }
        const maxCapSecs =
          typeof data.max_minutes === 'number' && data.max_minutes > 0
            ? data.max_minutes * 60
            : null;
        if (typeof data.remainingSeconds === 'number') {
          setRemainingSeconds(
            maxCapSecs && data.remainingSeconds > maxCapSecs + 60
              ? maxCapSecs
              : data.remainingSeconds,
          );
        } else if (maxCapSecs) {
          setRemainingSeconds(maxCapSecs);
        }
        const languages = compilerLanguages(data.compiler_languages);
        const restored: typeof submissions = {};
        drafts.current.clear();
        data.leetcode_problems?.forEach((problem, index) => {
          const saved = data.solutions?.[problem.id];
          if (saved && languages.includes(saved.lang)) {
            restored[index] = saved;
            drafts.current.set(index + ':' + saved.lang, saved.code);
          }
        });
        let firstDraftLang = '';
        for (const draft of data.drafts || []) {
          const i =
            data.leetcode_problems?.findIndex((p) => String(p.id) === draft.problemId) ?? -1;
          if (i < 0 || !languages.includes(draft.lang)) continue;
          drafts.current.set(i + ':' + draft.lang, draft.code);
          if (i === 0) firstDraftLang = draft.lang;
        }
        setCodingReview(
          Boolean(
            data.terminal_required &&
            data.leetcode_problems?.length &&
            data.turns?.at(-1)?.role === 'candidate' &&
            data.turns.filter((t) => t.role === 'ai').length >=
              Math.min(data.max_questions || 6, 6),
          ),
        );
        const language =
          firstDraftLang ||
          restored[0]?.lang ||
          (data.code_lang && languages.includes(data.code_lang) ? data.code_lang : languages[0]);
        setSubmissions(restored);
        setActiveProbIdx(0);
        setCodeLang(language);
        setJudgeOutput(null);
        setDraftNote(null);
        setCodeText(
          drafts.current.get('0:' + language) ||
            ((data.leetcode_problems?.length || 0) < 2 && data.code_draft) ||
            starter(
              data.leetcode_problems?.[0] ?? data.custom_problem ?? undefined,
              language,
              data.dsa_question_mode,
            ),
        );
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
        if (handleClosed(err)) return;
        setErrorMsg(
          err instanceof ApiError
            ? err.message
            : 'Unable to load interview session. Verify your link or token.',
        );
        setStage('error');
      }
    },
    [handleClosed],
  );

  useEffect(() => {
    const controller = new AbortController();
    setConsentChecked(false);
    if (resolvedToken) {
      void loadSession(resolvedToken);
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
      if (recStreamRef.current) {
        recStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [resolvedToken, publicJobId, handleClosed, loadSession, stopAiAudio]);

  // Live countdown timer during in_progress
  useEffect(() => {
    if (stage !== 'in_progress' || session?.show_timer === false || session?.show_timer === 0) {
      return;
    }
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [stage, session?.show_timer]);

  const live = stage === 'in_progress';
  const room = useInterviewRoom(
    live,
    resolvedToken,
    (reason) => {
      setSession((prev) => prev && { ...prev, disqualified_reason: reason });
      setStage('disqualified');
    },
    (reason) => {
      setWarningsCount((n) => n + 1);
      setProctorBanner(reason + ' Resume in fullscreen to continue.');
    },
    () => {
      stopAiAudio();
      if (recorderRef.current) {
        recorderRef.current.onstop = null;
        recorderRef.current.ondataavailable = null;
      }
      recStreamRef.current?.getTracks().forEach((track) => track.stop());
      setRecording(false);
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

  const handleResumeUpload = async (file: File) => {
    if (!resolvedToken) return;
    setResumeBusy(true);
    setResumeNote(null);
    try {
      const fd = new FormData();
      fd.append('resume', file);
      const res = await apiFetch<{ success?: boolean; data?: { skills?: string[] } }>(
        `/i/${encodeURIComponent(resolvedToken)}/resume`,
        {
          method: 'POST',
          skipAuth: true,
          body: fd,
        },
      );
      setSession((prev) => (prev ? { ...prev, resume_attached: true } : prev));
      const count = res.data?.skills?.length || 0;
      setResumeNote(
        count > 0
          ? `Resume parsed (${count} skills extracted for tailored questions).`
          : 'Resume attached cleanly for this screening.',
      );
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
      await apiFetch(`/i/${encodeURIComponent(resolvedToken)}/consent`, {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({ accepted: true, version: notice.version }),
      });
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
    if (!resolvedToken) return;
    stopAiAudio();
    if (session?.interview_type !== 'coding_only') enableVoice();
    setPreflightBusy(true);
    if (!(await room.enter())) {
      setPreflightBusy(false);
      return;
    }
    setErrorMsg('');
    try {
      const res = await apiFetch<{
        isCompleted?: boolean;
        question?: string;
        skill?: string;
        level?: number;
        turnIndex?: number;
        isFollowUp?: boolean;
      }>(`/i/${encodeURIComponent(resolvedToken)}/answer`, {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({ answerText: null }),
      });

      if (res.isCompleted) {
        room.leave();
        await completeInterviewSession();
        return;
      }

      if (res.question) {
        setTurns([
          {
            idx: res.turnIndex || 1,
            role: 'ai',
            text: res.question,
            skill: res.skill,
            level: res.level,
            isFollowUp: res.isFollowUp,
          },
        ]);
        if (room.canPlay()) void speakQuestion(res.question);
      }
      setStage('in_progress');
    } catch (err) {
      room.leave();
      if (handleClosed(err)) return;
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to start interview.');
    } finally {
      setPreflightBusy(false);
    }
  };

  const completeInterviewSession = async () => {
    if (blocked || room.ending.current) return;
    if (!resolvedToken) return;
    stopAiAudio();
    setErrorMsg('');
    setFinishing(true);
    try {
      const result = await apiFetch<{ finalReport: FinalReport }>(
        `/i/${encodeURIComponent(resolvedToken)}/finish`,
        {
          method: 'POST',
          skipAuth: true,
          body: JSON.stringify(
            compilerEnabled
              ? { code_draft: codeText, code_lang: codeLang, explicitSubmission: true }
              : {},
          ),
        },
      );
      if (room.ending.current) return;
      setFinalReport(result.finalReport);
      setStage('completed');
    } catch (err) {
      if (handleClosed(err)) return;
      if (room.ending.current) return;
      setErrorMsg('We couldn’t confirm submission. Check your connection and try again.');
      setStage('completed');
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
      recording ||
      transcribing
    )
      return;
    stopAiAudio();
    setAssistance('');
    const submitted = answerText.trim();
    setSubmittingAnswer(true);
    setErrorMsg('');
    setAnswerText('');

    const optimisticCandidate: InterviewTurn = {
      idx: turns.length + 1,
      role: 'candidate',
      text: submitted,
    };
    setTurns((prev) => [...prev, optimisticCandidate]);

    try {
      const res = await apiFetch<{
        isCompleted?: boolean;
        question?: string;
        skill?: string;
        level?: number;
        turnIndex?: number;
        assistance?: string;
        intent?: string;
        isFollowUp?: boolean;
      }>(`/i/${encodeURIComponent(resolvedToken)}/answer`, {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({ answerText: submitted, questionIndex: lastAiTurn?.idx }),
      });

      if (room.ending.current) return;
      if (res.assistance) {
        setTurns((prev) => prev.filter((t) => t !== optimisticCandidate));
        setAssistance(res.intent === 'repeat' ? 'Here’s the question again.' : res.assistance);
        if (room.canPlay()) void speakQuestion(res.assistance, res.intent !== 'repeat');
        return;
      }

      if (res.isCompleted) {
        if ('codingReview' in res && res.codingReview && problems.length) {
          setCodingReview(true);
          setShowCodePanel(true);
          return;
        }
        await completeInterviewSession();
        return;
      }

      if (res.question) {
        setTurns((prev) => [
          ...prev,
          {
            idx: res.turnIndex || prev.length + 1,
            role: 'ai',
            text: res.question!,
            skill: res.skill,
            level: res.level,
            isFollowUp: res.isFollowUp,
          },
        ]);
        if (
          res.skill?.toLowerCase().includes('coding') ||
          res.skill?.toLowerCase().includes('dsa') ||
          res.question.toLowerCase().includes('coding terminal')
        ) {
          setShowCodePanel(true);
        }
        if (room.canPlay()) void speakQuestion(res.question);
      }
    } catch (err) {
      if (handleClosed(err)) return;
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Answer submission failed. Please retry.',
      );
      setTurns((prev) => prev.filter((t) => t !== optimisticCandidate));
      setAnswerText(submitted);
    } finally {
      setSubmittingAnswer(false);
    }
  };

  const toggleRecording = async () => {
    if (!resolvedToken) return;
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }

    stopAiAudio();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!room.canPlay()) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      recStreamRef.current = stream;
      for (const track of stream.getAudioTracks()) {
        const lost = () => {
          if (recStreamRef.current === stream && recorderRef.current?.state === 'recording')
            room.microphoneInterrupted();
        };
        track.addEventListener('mute', lost, { once: true });
        track.addEventListener('ended', lost, { once: true });
      }
      chunksRef.current = [];
      const mr = new MediaRecorder(stream);
      recorderRef.current = mr;

      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' });
        if (blob.size < 200) return;
        setTranscribing(true);
        try {
          const fd = new FormData();
          fd.append('audio', blob, 'answer.webm');
          const res = await apiFetch<{ success?: boolean; transcript?: string }>(
            `/i/${encodeURIComponent(resolvedToken)}/transcribe`,
            {
              method: 'POST',
              skipAuth: true,
              body: fd,
            },
          );
          if (res.transcript) {
            setAnswerText((prev) =>
              prev ? `${prev.trim()} ${res.transcript!.trim()}` : res.transcript!.trim(),
            );
          }
        } catch (err) {
          if (handleClosed(err)) return;
          setErrorMsg(err instanceof ApiError ? err.message : 'Voice transcription failed.');
        } finally {
          setTranscribing(false);
        }
      };

      mr.start();
      setRecording(true);
    } catch {
      reportIncident('microphone');
      setErrorMsg('Microphone unavailable. Type your answer directly below.');
    }
  };

  const handleSaveDraft = async () => {
    if (!resolvedToken) return;
    setDraftSaving(true);
    setDraftNote(null);
    try {
      await apiFetch(`/i/${encodeURIComponent(resolvedToken)}/draft`, {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({
          code: codeText,
          lang: codeLang,
          keyframe: { t: Date.now(), problemId: activeProblem?.id, pasteDelta: 0 },
        }),
      });
      setDraftNote(`Saved ${codeText.length} chars`);
    } catch (err) {
      if (handleClosed(err)) return;
      setDraftNote('Draft save failed');
    } finally {
      setDraftSaving(false);
    }
  };

  const handleRunCode = async (submit = false) => {
    if (!resolvedToken || !codeText.trim()) return;
    setJudgeBusy(true);
    setJudgeOutput(null);
    try {
      const res = await apiFetch<{
        success?: boolean;
        blindMode?: boolean;
        message?: string;
        result?: {
          passedCount: number;
          totalCount: number;
          status: string;
          runtimeMs: number;
          error?: string;
        };
      }>('/api/compiler/judge', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({
          action: submit ? 'submit' : 'run',
          problemId: activeProblem?.id || session?.leetcode_problem || 'custom',
          lang: codeLang,
          code: codeText,
          token: resolvedToken,
        }),
      });
      if (submit && res.success)
        setSubmissions((prev) => ({
          ...prev,
          [activeProbIdx]: { lang: codeLang, code: codeText },
        }));
      const result = res.result;
      setJudgeOutput(
        result
          ? {
              title: (submit ? 'Submitted · ' : '') + result.status,
              passed: result.passedCount,
              total: result.totalCount,
              runtime: result.runtimeMs,
              details: result.error,
            }
          : { title: res.message || 'No test results available.' },
      );
    } catch (err) {
      if (handleClosed(err)) return;
      setJudgeOutput({
        title: submit ? 'Could not submit' : 'Could not run tests',
        details: err instanceof ApiError ? err.message : 'Try again.',
      });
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
    codingReview,
    compilerEnabled,
    showCodePanel,
    lastAiTurn,
    recording,
    submittingAnswer,
    enableVoice,
    speakQuestion,
    setShowCodePanel,
    assistance,
    answerText,
    transcribing,
    finishing,
    toggleRecording,
    setAnswerText,
    submitAnswer,
    completeInterviewSession,
    turns,
    problems,
    changeEditor,
    editCode,
    submissions,
    activeProbIdx,
    activeProblem,
    codeLang,
    allowedLanguages,
    draftNote,
    draftSaving,
    handleSaveDraft,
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
