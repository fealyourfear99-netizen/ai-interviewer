import {
  contextOf,
  sameQuestion,
  type QuestionReady,
  type FinalTranscript,
} from '@/lib/roomEvents';
import { useEffect, useRef, useState } from 'react';
import { apiFetch, ApiError } from '@/lib/api';
import { report as reportIncident } from '@/lib/incidents/recovery';

type Phase = 'idle' | 'starting' | 'recording' | 'transcribing';
type Attempt = { cancel: () => void; stop?: () => void };
type Room = { canPlay: () => boolean; microphoneInterrupted: () => void };

export function useAnswerRecording(
  token: string,
  question: QuestionReady | undefined,
  onText: (text: string) => void,
  handleClosed: (error: unknown) => boolean,
) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [issue, setIssue] = useState('');
  const active = useRef<Attempt | null>(null);
  const applied = useRef(new Set<string>());
  const interrupted = 'Recording interrupted.';

  useEffect(() => {
    applied.current.clear();
    setPhase('idle');
    setIssue('');
    return () => active.current?.cancel();
  }, [token, question?.turnId]);

  function interrupt() {
    if (!active.current) return;
    active.current.cancel();
    setPhase('idle');
    setIssue(interrupted);
  }

  async function toggle(room: Room) {
    if (active.current) {
      active.current.stop?.();
      return;
    }
    if (!token || !question || !room.canPlay()) return;

    // Keep each stream, upload and callback bound to a single attempt.
    const controller = new AbortController();
    const chunks: Blob[] = [];
    let recorder: MediaRecorder | undefined;
    let stream: MediaStream | undefined;
    let timeout: number | undefined;
    let stopping = false;
    function cancel() {
      if (controller.signal.aborted) return;
      active.current = null;
      controller.abort();
      window.clearTimeout(timeout);
      if (recorder) {
        recorder.onstop = recorder.onerror = recorder.ondataavailable = null;
      }
      stream?.getTracks().forEach((track) => track.stop());
    }
    function finish(message = '') {
      if (controller.signal.aborted) return;
      cancel();
      setIssue(message);
      setPhase('idle');
    }
    function deadline(ms: number, message: string) {
      window.clearTimeout(timeout);
      timeout = window.setTimeout(() => finish(message), ms);
    }
    const attempt: Attempt = { cancel };
    active.current = attempt;
    setIssue('');
    setPhase('starting');
    deadline(30000, 'Microphone access timed out.');
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (controller.signal.aborted || !room.canPlay()) {
        stream.getTracks().forEach((track) => track.stop());
        finish(interrupted);
        return;
      }
      window.clearTimeout(timeout);
      const tracks = stream.getAudioTracks();
      if (!tracks.some((track) => track.readyState === 'live' && !track.muted)) {
        finish('Microphone unavailable.');
        return;
      }
      for (const track of tracks) {
        const lost = () => {
          if (!controller.signal.aborted && !stopping) {
            finish(interrupted);
            room.microphoneInterrupted();
          }
        };
        track.addEventListener('mute', lost, { signal: controller.signal });
        track.addEventListener('ended', lost, { signal: controller.signal });
      }
      const mic = new MediaRecorder(stream);
      recorder = mic;
      mic.onerror = () => finish('Recording failed.');
      mic.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      mic.onstop = async () => {
        if (controller.signal.aborted) return;
        if (!stopping) return finish(interrupted);
        stream?.getTracks().forEach((track) => track.stop());
        const blob = new Blob(chunks, { type: mic.mimeType || 'audio/webm' });
        if (blob.size < 200) return finish('Recording was too short.');
        deadline(35000, 'Transcription timed out.');
        try {
          const body = new FormData();
          body.append('audio', blob, 'answer.webm');
          body.append('context', JSON.stringify(contextOf(question)));
          const result = await apiFetch<{ event?: FinalTranscript; success?: boolean }>(
            '/i/' + encodeURIComponent(token) + '/transcribe',
            {
              method: 'POST',
              skipAuth: true,
              body,
              signal: controller.signal,
            },
          );
          if (controller.signal.aborted) return;
          if (
            result.event?.type !== 'transcript.final' ||
            result.event.version !== 1 ||
            !sameQuestion(result.event, question)
          )
            return finish('Recording did not match this question.');
          const text = result.event.text.trim();
          if (!text || result.success === false) return finish('No speech detected.');
          if (!result.event.eventId || applied.current.has(result.event.eventId))
            return finish('Recording already added.');
          applied.current.add(result.event.eventId);
          onText(text);
          finish();
        } catch (error) {
          if (controller.signal.aborted || handleClosed(error)) return;
          finish(
            error instanceof ApiError && error.status === 422
              ? 'No speech detected.'
              : 'Transcription failed.',
          );
        }
      };
      mic.start();
      setPhase('recording');
      attempt.stop = () => {
        if (stopping) return;
        stopping = true;
        setPhase('transcribing');
        deadline(5000, 'Recording could not be saved.');
        try {
          mic.stop();
        } catch {
          finish('Recording failed.');
        }
      };
    } catch {
      if (controller.signal.aborted) return;
      finish('Microphone unavailable.');
      reportIncident('microphone');
    }
  }

  return { phase, issue, toggle, interrupt, active };
}
