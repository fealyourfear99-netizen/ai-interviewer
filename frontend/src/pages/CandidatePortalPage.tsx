import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Code2,
  FileUp,
  Headphones,
  Loader2,
  Mic,
  MicOff,
  Moon,
  Play,
  RotateCcw,
  Save,
  Send,
  ShieldAlert,
  ShieldCheck,
  Square,
  Sun,
  Terminal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { Brand } from '@/components/layout/Brand';
import MagicBento, { MagicBentoGroup, MagicBentoPanel } from '@/components/reactbits/MagicBento';
import { useTheme } from '@/hooks/useTheme';

interface InterviewTurn {
  idx?: number;
  role: 'ai' | 'candidate' | 'system' | string;
  text: string;
  skill?: string;
  level?: number;
  isFollowUp?: boolean;
}

interface CodingProblem {
  id: string;
  title?: string;
  difficulty?: string;
  description?: string;
  problem_statement?: string;
  starterCode?: string;
  starter_code?: string;
  starter_code_map?: Record<string, string>;
  test_cases?: Array<{ type?: string; input?: unknown; expected?: unknown }>;
  examples?: Array<{ input?: string; output?: string; explanation?: string }>;
}

interface FinalReport {
  score: number;
  questions: {question: string; answer: string; score: number; covered: string[]; missing: string[]}[];
}

interface InterviewSessionPayload {
  finalReport?: FinalReport | null;
  isJobLink?: boolean;
  jobId?: string;
  jobTitle?: string;
  companyName?: string;
  id?: string;
  job_id?: string;
  job_title?: string;
  company_name?: string;
  candidate_name?: string;
  candidate_email?: string;
  state?: string;
  max_minutes?: number;
  max_questions?: number;
  show_timer?: number | boolean;
  remainingSeconds?: number;
  leetcode_problem?: string;
  leetcode_problems?: CodingProblem[];
  custom_problem?: CodingProblem | null;
  code_draft?: string;
  code_lang?: string;
  disqualified_reason?: string;
  proctor_warnings?: number;
  turns?: InterviewTurn[];
}

type Stage =
  | 'entry'
  | 'loading'
  | 'error'
  | 'job_register'
  | 'consent'
  | 'preflight'
  | 'in_progress'
  | 'completed'
  | 'disqualified';

function extractTokenInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const url = new URL(trimmed);
      const qToken = url.searchParams.get('token');
      if (qToken) return qToken.trim();
      const segments = url.pathname.split('/').filter(Boolean);
      return segments[segments.length - 1] || '';
    }
  } catch {
    // Fall back to direct string parsing
  }
  const match = trimmed.match(/[?&]token=([^&]+)/);
  if (match?.[1]) return decodeURIComponent(match[1]).trim();
  return trimmed.replace(/^\/?(interview|portal)\//i, '').replace(/\/+$/, '');
}

function formatSeconds(sec: number): string {
  const clamped = Math.max(0, Math.floor(sec));
  const mins = Math.floor(clamped / 60);
  const rem = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function CandidatePortalPage() {
  const params = useParams<{ token?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isDark, toggleTheme } = useTheme();

  const resolvedToken = useMemo(() => {
    const raw = params.token || searchParams.get('token') || '';
    return raw.trim();
  }, [params.token, searchParams]);

  const [entryInput, setEntryInput] = useState('');
  const [stage, setStage] = useState<Stage>(resolvedToken ? 'loading' : 'entry');
  const [errorMsg, setErrorMsg] = useState('');
  const [session, setSession] = useState<InterviewSessionPayload | null>(null);

  // Job Self-Registration fields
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
  const [micState, setMicState] = useState<'idle' | 'active' | 'denied'>('idle');
  const [micLevel, setMicLevel] = useState(0);
  const [preflightBusy, setPreflightBusy] = useState(false);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micFrameRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  // Live Interview
  const [turns, setTurns] = useState<InterviewTurn[]>([]);
  const [answerText, setAnswerText] = useState('');
  const [submittingAnswer, setSubmittingAnswer] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(900);
  const [ttsMuted, setTtsMuted] = useState(false);
  const [finalReport, setFinalReport] = useState<FinalReport | null>(null);
  const [voiceNotice, setVoiceNotice] = useState('');
  const audioGeneration = useRef(0);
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
  const [showCodePanel, setShowCodePanel] = useState(false);
  const [activeProbIdx, setActiveProbIdx] = useState(0);
  const [codeLang, setCodeLang] = useState('javascript');
  const [codeText, setCodeText] = useState('// Write your solution here\n');
  const [judgeOutput, setJudgeOutput] = useState<string | null>(null);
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

  const lastAiTurn = useMemo(() => {
    for (let i = turns.length - 1; i >= 0; i -= 1) {
      if (turns[i].role === 'ai') return turns[i];
    }
    return null;
  }, [turns]);

  const stopPreflightMic = useCallback(() => {
    if (micFrameRef.current !== null) {
      cancelAnimationFrame(micFrameRef.current);
      micFrameRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }, []);

  const stopAiAudio = useCallback(() => {
    audioGeneration.current++;
    const audio = audioElRef.current;
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
    }
    if (audioUrl.current) URL.revokeObjectURL(audioUrl.current);
    audioUrl.current = '';
    setSpeakingAi(false);
  }, []);

  // Unlock one media element during a user gesture, before awaiting the question.
  const enableVoice = () => {
    if (ttsMuted || audioElRef.current) return;
    const audio = new Audio('data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQIAAACAgA==');
    audioElRef.current = audio;
    void audio.play().catch(() => {});
  };

  const speakQuestion = useCallback(async (text: string) => {
    if (ttsMuted || !text.trim()) return;
    stopAiAudio();
    const generation = audioGeneration.current;
    setVoiceNotice('');
    setSpeakingAi(true);
    try {
      let blob: Blob | undefined;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const res = await fetch('/api/tts/speak', {
            method: 'POST', headers: {'Content-Type':'application/json'},
            body: JSON.stringify({text, interviewToken: resolvedToken}), signal: AbortSignal.timeout(20000),
          });
          if (!res.ok || !res.headers.get('content-type')?.includes('audio')) throw new Error('Voice unavailable');
          blob = await res.blob();
          break;
        } catch (err) {
          if (attempt || generation !== audioGeneration.current) throw err;
        }
      }
      if (!blob || generation !== audioGeneration.current) return;
      const audio = audioElRef.current ??= new Audio();
      audioUrl.current = URL.createObjectURL(blob);
      audio.src = audioUrl.current;
      audio.onended = () => setSpeakingAi(false);
      audio.onerror = () => { setSpeakingAi(false); setVoiceNotice('Audio interrupted. Select Repeat question to listen again.'); };
      await audio.play();
    } catch {
      if (generation === audioGeneration.current) {
        setSpeakingAi(false);
        setVoiceNotice('Select Repeat question to play interviewer audio.');
      }
    }
  }, [resolvedToken, stopAiAudio, ttsMuted]);

  const loadSession = useCallback(async (tok: string) => {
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
      setSession(data);
      setFinalReport(data.finalReport ?? null);
      if (data.candidate_email) setFbEmail(data.candidate_email);

      if (data.isJobLink) {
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
      if (data.code_lang) setCodeLang(data.code_lang);
      if (data.code_draft) {
        setCodeText(data.code_draft);
      } else if (data.leetcode_problems?.[0]?.starterCode || data.custom_problem?.starterCode) {
        setCodeText(
          data.leetcode_problems?.[0]?.starterCode || data.custom_problem?.starterCode || '',
        );
      }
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
      } else if (st === 'in_progress') {
        setStage('in_progress');
      } else {
        setStage('consent');
      }
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Unable to load interview session. Verify your link or token.',
      );
      setStage('error');
    }
  }, []);

  useEffect(() => {
    if (resolvedToken) {
      void loadSession(resolvedToken);
    } else {
      setStage('entry');
    }
    return () => {
      stopPreflightMic();
      stopAiAudio();
      if (recStreamRef.current) {
        recStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [resolvedToken, loadSession, stopAiAudio, stopPreflightMic]);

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

  // Passive proctor tab visibility tracking during active interview
  useEffect(() => {
    if (stage !== 'in_progress' || !resolvedToken) return;
    const onVisibility = () => {
      if (document.hidden) {
        setWarningsCount((prev) => {
          const next = prev + 1;
          setProctorBanner(
            `Tab switch recorded (${next}/3 integrity notices). Keep this interview tab active.`,
          );
          void apiFetch(`/i/${encodeURIComponent(resolvedToken)}/proctor-event`, {
            method: 'POST',
            skipAuth: true,
            body: JSON.stringify({
              type: 'tab_switch',
              reason: 'Candidate switched browser tabs during screening',
              warningsCount: next,
            }),
          }).catch(() => {});
          return next;
        });
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [stage, resolvedToken]);

  const handleEntrySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const extracted = extractTokenInput(entryInput);
    if (!extracted) return;
    navigate(`/interview/${encodeURIComponent(extracted)}`);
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
            name: regName.trim(),
            email: regEmail.trim(),
            phone: regPhone.trim(),
            resume_text: regResumeText.trim(),
            source: 'interview_portal',
          }),
        },
      );
      if (res.token) {
        navigate(`/interview/${encodeURIComponent(res.token)}`, { replace: true });
      }
    } catch (err) {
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
      const count = res.data?.skills?.length || 0;
      setResumeNote(
        count > 0
          ? `Resume parsed (${count} skills extracted for tailored questions).`
          : 'Resume attached cleanly for this screening.',
      );
    } catch (err) {
      setResumeNote(err instanceof ApiError ? err.message : 'Resume upload failed.');
    } finally {
      setResumeBusy(false);
    }
  };

  const handleConsentContinue = async () => {
    if (!resolvedToken || !consentChecked) return;
    setConsentSubmitting(true);
    setErrorMsg('');
    try {
      await apiFetch(`/i/${encodeURIComponent(resolvedToken)}/consent`, {
        method: 'POST',
        skipAuth: true,
      });
      setStage('preflight');
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Could not save consent.');
    } finally {
      setConsentSubmitting(false);
    }
  };

  const startMicCheck = async () => {
    stopPreflightMic();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const buffer = new Uint8Array(analyser.frequencyBinCount);
      setMicState('active');

      const tick = () => {
        analyser.getByteFrequencyData(buffer);
        const sum = buffer.reduce((acc, v) => acc + v, 0);
        const avg = sum / buffer.length;
        setMicLevel(Math.min(100, Math.round((avg / 96) * 100)));
        micFrameRef.current = requestAnimationFrame(tick);
      };
      micFrameRef.current = requestAnimationFrame(tick);
    } catch {
      setMicState('denied');
    }
  };

  const beginLiveInterview = async () => {
    if (!resolvedToken) return;
    enableVoice();
    stopPreflightMic();
    setPreflightBusy(true);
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
        void speakQuestion(res.question);
      }
      setStage('in_progress');
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to start interview.');
    } finally {
      setPreflightBusy(false);
    }
  };

  const completeInterviewSession = async () => {
    if (!resolvedToken) return;
    stopAiAudio();
    setFinishing(true);
    try {
      const result = await apiFetch<{finalReport: FinalReport}>(`/i/${encodeURIComponent(resolvedToken)}/finish`, {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({ code_draft: codeText, code_lang: codeLang }),
      });
      setFinalReport(result.finalReport);
      setStage('completed');
    } catch {
      setErrorMsg('Your report could not be loaded. Select View final report to retry.');
      setStage('completed');
    } finally {
      setFinishing(false);
    }
  };

  const submitAnswer = async () => {
    if (!resolvedToken || !answerText.trim() || submittingAnswer || finishing || speakingAi) return;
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
        isFollowUp?: boolean;
      }>(`/i/${encodeURIComponent(resolvedToken)}/answer`, {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({ answerText: submitted, questionIndex: lastAiTurn?.idx }),
      });

      if (res.isCompleted) {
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
        void speakQuestion(res.question);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Answer submission failed. Please retry.',
      );
      setTurns(prev => prev.filter(t => t !== optimisticCandidate));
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

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recStreamRef.current = stream;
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
          setErrorMsg(err instanceof ApiError ? err.message : 'Voice transcription failed.');
        } finally {
          setTranscribing(false);
        }
      };

      mr.start();
      setRecording(true);
    } catch {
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
          keyframe: { t: Date.now(), pasteDelta: 0 },
        }),
      });
      setDraftNote(`Saved ${codeText.length} chars`);
    } catch {
      setDraftNote('Draft save failed');
    } finally {
      setDraftSaving(false);
    }
  };

  const handleRunCode = async () => {
    if (!resolvedToken || !codeText.trim()) return;
    setJudgeBusy(true);
    setJudgeOutput(null);
    try {
      const res = await apiFetch<{
        success?: boolean;
        blindMode?: boolean;
        message?: string;
        result?: { passed?: number; total?: number; output?: string; error?: string };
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
            'Solution recorded and evaluated on the server. Results are attached to your dossier.',
        );
      } else if (res.result) {
        const passed = res.result.passed ?? 0;
        const total = res.result.total ?? 0;
        setJudgeOutput(
          `Passed ${passed}/${total} test cases.${res.result.output ? `\n\n${res.result.output}` : ''}`,
        );
      } else {
        setJudgeOutput(res.message || 'Submission recorded.');
      }
    } catch (err) {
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

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg)] text-[var(--text)]">
      {/* Focused Your interview Header */}
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md"
        style={{ backgroundColor: 'var(--header-bg)', borderColor: 'var(--border)' }}
      >
        <div className="r1-container flex h-16 items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              to="/"
              className="flex shrink-0 items-center gap-2 no-underline"
              style={{ color: 'var(--text)' }}
            >
              <Brand />
            </Link>
            {session?.job_title || session?.jobTitle ? (
              <div className="hidden min-w-0 items-center gap-2 border-l border-[var(--border)] pl-3 sm:flex">
                <span className="truncate text-[14px] font-medium text-[var(--text)]">
                  {session.job_title || session.jobTitle}
                </span>
                {(session.company_name || session.companyName) && (
                  <span className="font-mono text-[12px] text-[var(--muted)]">
                    · {session.company_name || session.companyName}
                  </span>
                )}
              </div>
            ) : (
              <span className="hidden font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--muted)] sm:inline">
                Your interview
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {stage === 'in_progress' && (
              <>
                <span
                  className="hidden items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[12px] sm:inline-flex"
                  style={{
                    borderColor: 'var(--border)',
                    backgroundColor: 'var(--surface)',
                    color: warningsCount > 0 ? 'var(--status-amber-text)' : 'var(--status-green-text)',
                  }}
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  {warningsCount > 0 ? `${warningsCount} notice` : 'Verified room'}
                </span>
                {(session?.show_timer === undefined || Boolean(session?.show_timer)) && (
                  <span
                    className="inline-flex items-center gap-1.5 rounded-[8px] border px-2.5 py-1 font-mono text-[12px] font-semibold"
                    style={{
                      borderColor: 'var(--border)',
                      backgroundColor: 'var(--surface)',
                      color:
                        remainingSeconds < 120 ? 'var(--status-red-text)' : 'var(--text)',
                    }}
                  >
                    {formatSeconds(remainingSeconds)}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => { stopAiAudio(); setTtsMuted(v => !v); }}
                  aria-label={ttsMuted ? 'Unmute interviewer voice' : 'Mute interviewer voice'}
                  className="flex h-9 w-9 items-center justify-center rounded-[8px] border transition-colors"
                  style={{
                    borderColor: 'var(--border)',
                    backgroundColor: 'var(--surface)',
                    color: 'var(--muted)',
                  }}
                >
                  {ttsMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex h-9 w-9 items-center justify-center rounded-[8px] border transition-colors"
              style={{
                borderColor: 'var(--border)',
                backgroundColor: 'var(--surface)',
                color: 'var(--muted)',
              }}
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="r1-container flex-1 py-10 md:py-12">
        {(['consent', 'preflight', 'in_progress'] as const).some((item) => item === stage) && (
          <ol aria-label="Interview progress" className="r1-interview-progress">
            {([['consent', 'Consent'], ['preflight', 'Device check'], ['in_progress', 'Interview']] as const).map(([key, label]) => (
              <li key={key} aria-current={stage === key ? 'step' : undefined}>{label}</li>
            ))}
          </ol>
        )}
        <MagicBentoGroup>
        {stage === 'loading' && (
          <MagicBentoPanel className="mx-auto max-w-lg" bodyClassName="flex flex-col items-center gap-3 p-10 text-center" radius={12}>
            <Loader2 className="h-6 w-6 animate-spin text-[var(--accent)]" />
            <p className="text-[15px] text-[var(--muted)]">Preparing your interview room…</p>
          </MagicBentoPanel>
        )}

        {stage === 'entry' && (
          <MagicBentoPanel className="mx-auto max-w-lg" bodyClassName="p-7 sm:p-9" radius={12}>
            <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--muted)]">
              Your interview
            </p>
            <h1 className="mt-2 font-display text-[36px] leading-[1.08] tracking-[-0.02em]">
              Open your interview invitation
            </h1>
            <p className="mt-3 text-[15px] leading-[1.6] text-[var(--muted)]">
              Paste the link or code from your interview invitation.
            </p>
            <form onSubmit={handleEntrySubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="candidate-token-input"
                  className="mb-1.5 block text-[13px] font-medium text-[var(--text)]"
                >
                  Invitation link or code
                </label>
                <input
                  id="candidate-token-input"
                  type="text"
                  required
                  value={entryInput}
                  onChange={(e) => setEntryInput(e.target.value)}
                  placeholder="https://…/interview.html?token=… or token ID"
                  className="h-11 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 font-mono text-[13px] text-[var(--text)] outline-none focus:border-[var(--accent)]"
                />
              </div>
              <button type="submit" className="r1-btn-primary w-full">
                Open interview
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>

            <MagicBento
              className="mt-6"
              columns={3}
              minCellWidth={130}
              rowHeight={96}
              autoHeight
              interactive
              enableTilt
              intro={false}
              textAutoHide={false}
              gap={10}
              radius={10}
              items={[
                {
                  id: 'room-browser',
                  label: 'Browser Ready',
                  title: 'No Downloads',
                  description: 'Runs directly in your browser tab.',
                },
                {
                  id: 'room-voice',
                  label: 'Microphone',
                  title: 'Voice or text',
                  description: 'Speak your answer or type it.',
                },
                {
                  id: 'room-rubric',
                  label: 'After the interview',
                  title: 'Hiring team review',
                  description: 'The team reviews your answers.',
                },
              ]}
            />
          </MagicBentoPanel>
        )}

        {stage === 'error' && (
          <MagicBentoPanel className="mx-auto max-w-lg" bodyClassName="p-8" radius={12}>
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--status-red-text)]" />
              <div>
                <h1 className="font-display text-[30px] leading-tight">
                  Session unavailable
                </h1>
                <p className="mt-2 text-[15px] text-[var(--muted)]">{errorMsg}</p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setEntryInput('');
                      navigate('/interview');
                    }}
                    className="r1-btn-secondary"
                  >
                    Try another invitation
                  </button>
                  <Link to="/" className="r1-btn-primary no-underline">
                    Back to FlexHire
                  </Link>
                </div>
              </div>
            </div>
          </MagicBentoPanel>
        )}

        {stage === 'job_register' && (
          <MagicBentoPanel className="mx-auto max-w-xl" bodyClassName="p-7 sm:p-9" radius={12}>
            <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--muted)]">
              Role Screening · {session?.companyName || session?.company_name || 'Hiring Team'}
            </p>
            <h1 className="mt-2 font-display text-[38px] leading-[1.05] tracking-[-0.02em]">
              {session?.jobTitle || session?.job_title || 'Technical Interview'}
            </h1>
            <p className="mt-3 text-[15px] text-[var(--muted)]">
              Confirm your details before starting the interview.
            </p>
            {errorMsg && (
              <div
                className="mt-4 rounded-[8px] border px-3.5 py-2.5 text-[13px]"
                style={{
                  borderColor: 'var(--status-red-text)',
                  backgroundColor: 'var(--status-red-bg)',
                  color: 'var(--status-red-text)',
                }}
              >
                {errorMsg}
              </div>
            )}
            <form onSubmit={handleJobRegister} className="mt-6 space-y-4">
              <div>
                <label className="mb-1.5 block text-[13px] font-medium">Full name</label>
                <input
                  type="text"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="Priya Nair"
                  className="h-11 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[15px] outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium">Email</label>
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="priya@example.com"
                    className="h-11 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[15px] outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium">Phone (optional)</label>
                  <input
                    type="tel"
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    placeholder="+1 415 555 0140"
                    className="h-11 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[15px] outline-none focus:border-[var(--accent)]"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-[13px] font-medium">
                  Brief background / resume summary (optional)
                </label>
                <textarea
                  rows={4}
                  value={regResumeText}
                  onChange={(e) => setRegResumeText(e.target.value)}
                  placeholder="Paste key projects, stack experience, or highlights..."
                  className="w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3 text-[14px] outline-none focus:border-[var(--accent)]"
                />
              </div>
              <button type="submit" disabled={regSubmitting} className="r1-btn-primary w-full">
                {regSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Preparing session…
                  </>
                ) : (
                  <>
                    Review interview instructions
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </>
                )}
              </button>
            </form>
          </MagicBentoPanel>
        )}

        {stage === 'consent' && (
          <div className="mx-auto max-w-2xl space-y-6">
            <MagicBentoPanel bodyClassName="p-7 sm:p-9" radius={12}>
              <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--muted)]">
                Step 1 of 2 · Instructions and consent
              </p>
              <h1 className="mt-2 font-display text-[38px] leading-[1.06] tracking-[-0.02em]">
                {session?.candidate_name
                  ? `Welcome, ${session.candidate_name}`
                  : 'Prepare for your screening'}
              </h1>
              <p className="mt-3 text-[15px] leading-[1.6] text-[var(--muted)]">
                {session?.job_title || 'Technical Screening'} ·{' '}
                {session?.max_questions || 6} structured questions ·{' '}
                {session?.max_minutes || 15} minutes max. Responses are transcribed, quoted
                verbatim, and scored strictly against this role’s rubric.
              </p>

              {/* Optional Resume Upload */}
              <div className="mt-6 rounded-[10px] border border-[var(--border)] bg-[var(--bg)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[14px] font-semibold">Attach resume (optional)</p>
                    <p className="text-[13px] text-[var(--muted)]">
                      PDF, TXT, MD, or DOCX — used to tailor follow-up questions to your work.
                    </p>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.txt,.md,.doc,.docx"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleResumeUpload(file);
                    }}
                  />
                  <button
                    type="button"
                    disabled={resumeBusy}
                    onClick={() => fileInputRef.current?.click()}
                    className="r1-btn-secondary h-9 px-3.5 text-[13px]"
                  >
                    {resumeBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {resumeBusy ? 'Uploading…' : 'Upload resume'}
                  </button>
                </div>
                {resumeNote && (
                  <p className="mt-2.5 font-mono text-[12px] text-[var(--status-green-text)]">
                    {resumeNote}
                  </p>
                )}
              </div>

              {/* Consent Checkbox */}
              <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-[10px] border border-[var(--border)] p-4">
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[var(--accent)]"
                />
                <span className="text-[14px] leading-[1.55] text-[var(--muted)]">
                  I consent to audio transcription, answer evaluation, and keeping this interview
                  session on a single active tab for{' '}
                  <strong className="font-medium text-[var(--text)]">
                    {session?.company_name || 'the hiring organization'}
                  </strong>
                  .
                </span>
              </label>

              {errorMsg && (
                <p className="mt-4 text-[13px] text-[var(--status-red-text)]">{errorMsg}</p>
              )}

              <div className="mt-6 flex flex-wrap justify-end gap-3">
                <button
                  type="button"
                  disabled={!consentChecked || consentSubmitting}
                  onClick={handleConsentContinue}
                  className="r1-btn-primary disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {consentSubmitting ? 'Confirming…' : 'Agree & test microphone'}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </MagicBentoPanel>
          </div>
        )}

        {stage === 'preflight' && (
          <MagicBentoPanel className="mx-auto max-w-xl" bodyClassName="p-7 sm:p-9" radius={12}>
            <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--muted)]">
              Step 2 of 2 · Microphone check
            </p>
            <h1 className="mt-2 font-display text-[36px] leading-[1.06] tracking-[-0.02em]">
              Verify your microphone
            </h1>
            <p className="mt-3 text-[15px] text-[var(--muted)]">
              You can speak your answers via push-to-talk or type directly at any time.
            </p>

            <div className="mt-6 rounded-[10px] border border-[var(--border)] bg-[var(--bg)] p-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Headphones className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                  <span className="text-[14px] font-medium">
                    {micState === 'active'
                      ? 'Microphone live — speak a sentence'
                      : micState === 'denied'
                        ? 'Microphone unavailable — typed mode ready'
                        : 'Click to test microphone input'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void startMicCheck()}
                  className="r1-btn-secondary h-9 px-3 text-[13px]"
                >
                  <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                  {micState === 'active' ? 'Retest' : 'Test mic'}
                </button>
              </div>
              <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                <div
                  className="h-full rounded-full transition-all duration-75"
                  style={{
                    width: `${micState === 'active' ? Math.max(8, micLevel) : 0}%`,
                    backgroundColor: 'var(--accent)',
                  }}
                />
              </div>
            </div>

            {errorMsg && (
              <p className="mt-4 text-[13px] text-[var(--status-red-text)]">{errorMsg}</p>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <span className="font-mono text-[12px] text-[var(--muted)]">
                Questions begin once you click start.
              </span>
              <button
                type="button"
                disabled={preflightBusy}
                onClick={() => void beginLiveInterview()}
                className="r1-btn-primary"
              >
                {preflightBusy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Connecting AI interviewer…
                  </>
                ) : (
                  <>
                    Begin interview
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </>
                )}
              </button>
            </div>
          </MagicBentoPanel>
        )}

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
                  className="font-mono text-[11px] uppercase underline"
                >
                  Dismiss
                </button>
              </div>
            )}

            <div
              className={`grid gap-6 ${
                showCodePanel ? 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]' : 'mx-auto max-w-3xl'
              }`}
            >
              {/* Left Column: Interview Prompt & Response */}
              <section className="flex flex-col gap-5">
                <MagicBentoPanel bodyClassName="p-6" radius={12}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{
                          backgroundColor: speakingAi
                            ? 'var(--accent)'
                            : 'var(--status-green-text)',
                        }}
                      />
                      <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--muted)]">
                        {lastAiTurn?.skill || 'Technical Screening'}
                        {lastAiTurn?.isFollowUp ? ' · Follow-up' : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {lastAiTurn?.text && (
                        <button
                          type="button"
                          onClick={() => void speakQuestion(lastAiTurn.text)}
                          className="inline-flex items-center gap-1.5 rounded-[7px] border border-[var(--border)] px-2.5 py-1 font-mono text-[11px] text-[var(--muted)] hover:text-[var(--text)]"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Repeat question
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowCodePanel((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-[7px] border border-[var(--border)] px-2.5 py-1 font-mono text-[11px] text-[var(--muted)] hover:text-[var(--text)]"
                      >
                        <Code2 className="h-3 w-3" />
                        {showCodePanel ? 'Hide editor' : 'Code editor'}
                      </button>
                    </div>
                  </div>

                  <h1 className="mt-4 font-display text-[28px] leading-[1.2] tracking-[-0.015em] sm:text-[32px]">
                    {lastAiTurn?.text || 'Preparing your next question…'}
                  </h1>
                </MagicBentoPanel>

                {/* Previous turns transcript */}
                {turns.length > 1 && (
                  <MagicBentoPanel bodyClassName="max-h-60 space-y-2.5 overflow-y-auto p-4" radius={12}>
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--muted)]">
                      Session transcript ({turns.length} turns)
                    </p>
                    {turns.slice(0, -1).map((t, idx) => (
                      <div
                        key={idx}
                        className="rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-[13px]"
                      >
                        <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--muted)]">
                          {t.role === 'ai' ? 'Interviewer' : t.role === 'system' ? 'System' : 'You'}
                        </span>
                        <p className="mt-1 leading-[1.5] text-[var(--text)]">{t.text}</p>
                      </div>
                    ))}
                  </MagicBentoPanel>
                )}

                {voiceNotice && <p role="status">{voiceNotice}</p>}
                {/* Answer Input */}
                <MagicBentoPanel bodyClassName="p-5" radius={12}>
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--muted)]">
                      Your response
                    </span>
                    <button
                      type="button"
                      disabled={transcribing}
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
                    rows={5}
                    value={answerText}
                    onChange={(e) => setAnswerText(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                        e.preventDefault();
                        void submitAnswer();
                      }
                    }}
                    placeholder="Speak via Dictate answer or type your reasoning here…"
                    className="w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3.5 text-[15px] leading-[1.55] text-[var(--text)] outline-none focus:border-[var(--accent)]"
                  />

                  {errorMsg && (
                    <p className="mt-2.5 text-[13px] text-[var(--status-red-text)]">{errorMsg}</p>
                  )}

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      disabled={finishing}
                      onClick={() => void completeInterviewSession()}
                      className="inline-flex items-center gap-1.5 text-[13px] text-[var(--muted)] hover:text-[var(--text)]"
                    >
                      <MicOff className="h-3.5 w-3.5" />
                      {finishing ? 'Submitting session…' : 'Finish interview early'}
                    </button>
                    <button
                      type="button"
                      disabled={!answerText.trim() || submittingAnswer || finishing || speakingAi}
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
                          Submit answer
                          <Send className="h-4 w-4" aria-hidden="true" />
                        </>
                      )}
                    </button>
                  </div>
                </MagicBentoPanel>
              </section>

              {/* Right Column: Embedded Coding / SQL Workbench */}
              {showCodePanel && (
                <MagicBentoPanel as="section" bodyClassName="flex flex-col" radius={12}>
                  {problems.length > 0 && (
                    <div className="border-b border-[var(--border)] p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--muted)]">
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
                                className="rounded-[6px] border px-2 py-1 font-mono text-[11px]"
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
                        value={codeLang}
                        onChange={(e) => setCodeLang(e.target.value)}
                        aria-label="Programming language"
                        className="h-8 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-2 font-mono text-[12px]"
                      >
                        <option value="javascript">JavaScript</option>
                        <option value="typescript">TypeScript</option>
                        <option value="python">Python</option>
                        <option value="sql">SQL</option>
                        <option value="java">Java</option>
                        <option value="cpp">C++</option>
                      </select>
                      {draftNote && (
                        <span className="font-mono text-[11px] text-[var(--muted)]">
                          {draftNote}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={draftSaving}
                        onClick={() => void handleSaveDraft()}
                        className="inline-flex h-8 items-center gap-1.5 rounded-[7px] border border-[var(--border)] bg-[var(--surface)] px-2.5 font-mono text-[12px]"
                      >
                        <Save className="h-3.5 w-3.5" />
                        Save draft
                      </button>
                      <button
                        type="button"
                        disabled={judgeBusy}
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

        {(stage === 'completed' || stage === 'disqualified') && (
          <div className="mx-auto max-w-2xl space-y-6">
            <MagicBentoPanel bodyClassName="p-7 sm:p-9" radius={12}>
              <div className="flex items-start gap-3">
                {stage === 'disqualified' ? (
                  <ShieldAlert className="mt-1 h-6 w-6 shrink-0 text-[var(--status-red-text)]" />
                ) : (
                  <CheckCircle2 className="mt-1 h-6 w-6 shrink-0 text-[var(--status-green-text)]" />
                )}
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--muted)]">
                    {stage === 'disqualified' ? 'Session Terminated' : 'Session Recorded'}
                  </p>
                  <h1 className="mt-1.5 font-display text-[38px] leading-[1.06] tracking-[-0.02em]">
                    {stage === 'disqualified'
                      ? 'Interview ended due to integrity alert'
                      : 'Thank you for completing your screening'}
                  </h1>
                  <p className="mt-3 text-[15px] leading-[1.6] text-[var(--muted)]">
                    {stage === 'disqualified'
                      ? session?.disqualified_reason ||
                        'Your session was closed by room integrity rules and flagged for hiring review.'
                      : 'The hiring team can now review your answers and any code you submitted.'}
                  </p>
                  <Link className="r1-btn-secondary mt-4" to="/portal/profile">View my interview profile</Link>
                </div>
              </div>
            </MagicBentoPanel>

            <MagicBento
              columns={3}
              minCellWidth={160}
              rowHeight={96}
              autoHeight
              interactive
              enableTilt
              intro={false}
              textAutoHide={false}
              gap={12}
              radius={12}
              items={[
                {
                  id: 'done-role',
                  label: 'Assessment Role',
                  title: session?.job_title || session?.jobTitle || 'Role Screening',
                  description: session?.company_name || session?.companyName || 'Hiring Team',
                },
                {
                  id: 'done-turns',
                  label: 'Transcript Logged',
                  title: `${turns.length} Dialogue Turn${turns.length === 1 ? '' : 's'}`,
                  description: 'Verified timestamps & verbatim responses',
                },
                {
                  id: 'done-status',
                  label: 'Room Status',
                  title: stage === 'disqualified' ? 'Flagged for Review' : 'Submitted Cleanly',
                  description: stage === 'disqualified' ? 'Integrity rule triggered' : 'Ready for the hiring team to review',
                },
              ]}
            />

            {stage === 'completed' && <MagicBentoPanel as="section" bodyClassName="space-y-4 p-6" aria-label="Interview report">
              <h2 className="font-display text-2xl">Final interview report</h2>
              {finalReport ? <>
                <p>AI assessment score <strong>{finalReport.score}/100</strong></p>
                {finalReport.questions.map((q, i) => <details key={i}>
                  <summary className="cursor-pointer">{i + 1}. {q.question}</summary>
                  <p className="mt-2">Your answer: {q.answer}</p>
                  <p>Coverage score: {q.score}/100</p>
                  {q.missing.length > 0 && <p>Areas to review: {q.missing.join(', ')}</p>}
                </details>)}
              </> : <><p role="status">{errorMsg || 'Your assessment is ready to generate.'}</p>
                <button className="r1-btn-secondary" disabled={finishing} onClick={() => void completeInterviewSession()}>View final report</button></>}
            </MagicBentoPanel>}

            {/* Candidate Experience Feedback */}
            <MagicBentoPanel
              as="form"
              onSubmit={handleFeedbackSubmit}
              bodyClassName="p-6 sm:p-7"
              radius={12}
            >
              <h2 className="font-sans text-[17px] font-semibold">
                How was your screening experience?
              </h2>
              <p className="mt-1 text-[13px] text-[var(--muted)]">
                Optional product feedback goes to the FlexHire reliability team, not your evaluation
                score.
              </p>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[12px] font-medium">Email</label>
                  <input
                    type="email"
                    value={fbEmail}
                    onChange={(e) => setFbEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="h-10 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[14px]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-medium">Audio & UX rating</label>
                  <select
                    value={fbRating}
                    onChange={(e) => setFbRating(e.target.value)}
                    className="h-10 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[14px]"
                  >
                    <option value="5">5 — Smooth session</option>
                    <option value="4">4 — Good overall</option>
                    <option value="3">3 — Minor friction</option>
                    <option value="2">2 — Audio or UI delay</option>
                    <option value="1">1 — Blocked by issue</option>
                  </select>
                </div>
              </div>

              <textarea
                rows={3}
                value={fbMessage}
                onChange={(e) => setFbMessage(e.target.value)}
                placeholder="Any notes on audio latency, question clarity, or editor behavior…"
                className="mt-3 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3 text-[14px]"
              />

              {fbStatus && (
                <p
                  className="mt-3 text-[13px]"
                  style={{
                    color:
                      fbStatus.kind === 'ok'
                        ? 'var(--status-green-text)'
                        : 'var(--status-red-text)',
                  }}
                >
                  {fbStatus.text}
                </p>
              )}

              <div className="mt-4 flex justify-end">
                <button type="submit" disabled={fbBusy} className="r1-btn-secondary h-10 text-[14px]">
                  {fbBusy ? 'Sending…' : 'Send feedback'}
                </button>
              </div>
            </MagicBentoPanel>
          </div>
        )}
        </MagicBentoGroup>
      </main>
    </div>
  );
}
export default CandidatePortalPage;
