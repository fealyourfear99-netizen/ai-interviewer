import { warningFor, type Warning, type Signal, type QuestionReady } from '@/lib/roomEvents';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch, ApiError } from '@/lib/api';

type KeyboardAccess = { lock?: (keys: string[]) => Promise<void>; unlock?: () => void };
const keyboard = () => (navigator as Navigator & { keyboard?: KeyboardAccess }).keyboard;
type Gate = 'resume' | 'interrupted' | 'saving' | 'offline' | null;

export function useInterviewRoom(
  active: boolean,
  token: string,
  question: QuestionReady | undefined,
  onEnd: (reason: string) => void,
  onWarning: (reason: string) => void,
  onPause: () => void,
) {
  const room = useRef<HTMLDivElement>(null);
  const [gate, setGate] = useState<Gate>(null);
  const [error, setError] = useState('');
  const callbacks = useRef({ onEnd, onWarning, onPause, question });
  callbacks.current = { onEnd, onWarning, onPause, question };
  const ending = useRef(false);
  const interrupted = useRef(false);
  const [warning, setWarning] = useState('');
  const [reportedReason, setReportedReason] = useState('');
  const [resuming, setResuming] = useState(false);
  const pending = useRef<{ event: Warning; saved: Promise<'saved' | 'retry' | 'stale'> } | null>(
    null,
  );
  const mic = useRef(() => {});
  const saveWarning = useCallback(
    async (event: Warning, reportedReason?: string) => {
      try {
        await apiFetch('/i/' + encodeURIComponent(token) + '/proctor-event', {
          method: 'POST',
          skipAuth: true,
          keepalive: true,
          body: JSON.stringify({ event: { ...event, reportedReason } }),
        });
        return 'saved' as const;
      } catch (err) {
        return err instanceof ApiError && err.status === 409
          ? ('stale' as const)
          : ('retry' as const);
      }
    },
    [token],
  );
  const inRoom = () => !!room.current && document.fullscreenElement === room.current;
  const leave = useCallback(() => {
    keyboard()?.unlock?.();
    if (inRoom()) void document.exitFullscreen().catch(() => {});
  }, []);

  const enter = async () => {
    setError('');
    try {
      if (!room.current?.requestFullscreen || !document.fullscreenEnabled) throw new Error();
      if (!inRoom()) await room.current.requestFullscreen({ navigationUI: 'hide' });
      if (!inRoom()) throw new Error();
      interrupted.current = false;
      setGate(null);
      return true;
    } catch {
      setError(
        'Fullscreen is required. Allow fullscreen or open this link in a supported desktop browser.',
      );
      return false;
    }
  };

  const resume = async () => {
    const interruption = pending.current;
    if (!interruption) return enter();
    setResuming(true);
    setError('');
    try {
      // Fullscreen must start during the click, before awaiting network I/O.
      if (!inRoom()) await room.current?.requestFullscreen({ navigationUI: 'hide' });
      if (!inRoom()) throw new Error();
      let status = await interruption.saved;
      if (status === 'retry' || (status === 'saved' && reportedReason)) {
        interruption.saved = saveWarning(interruption.event, reportedReason || undefined);
        status = await interruption.saved;
      }
      if (status !== 'saved') {
        setError(
          status === 'stale'
            ? 'The question changed. Reload the interview to resume.'
            : 'Could not save this interruption. Reconnect and retry.',
        );
        return false;
      }
      if (!inRoom() || document.hidden || !document.hasFocus()) throw new Error();
      pending.current = null;
      interrupted.current = false;
      setGate(null);
      return true;
    } catch {
      setError('Return to the interview window and allow fullscreen to resume.');
      return false;
    } finally {
      setResuming(false);
    }
  };
  const recordExit = useCallback(async () => {
    setGate('saving');
    try {
      const result = await apiFetch<{ reason: string }>(
        '/i/' + encodeURIComponent(token) + '/disqualify',
        {
          skipAuth: true,
          method: 'POST',
          keepalive: true,
          body: JSON.stringify({ type: 'fullscreen_escape' }),
        },
      );
      callbacks.current.onEnd(result.reason);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        window.location.reload();
        return;
      }
      setGate('offline');
    }
  }, [token]);

  useEffect(() => {
    if (!active || !token) return;
    ending.current = false;
    interrupted.current = false;
    let disposed = false;
    let blurTimer: number | undefined;
    const warn = (type: Signal) => {
      const current = callbacks.current.question;
      if (!current || interrupted.current || ending.current) return;
      interrupted.current = true;
      callbacks.current.onPause();
      const reason =
        type === 'microphone_interruption'
          ? 'Microphone interrupted. Record your answer again.'
          : type === 'tab_switch'
            ? 'The interview tab was hidden.'
            : type === 'focus_interruption'
              ? 'Interview window lost focus.'
              : 'Fullscreen was interrupted.';
      const event = warningFor(current, type);
      pending.current = { event, saved: saveWarning(event) };
      setWarning(reason);
      setError('');
      setReportedReason('');
      callbacks.current.onWarning(reason);
      setGate('interrupted');
    };
    const captureEscape = () => {
      // Some browsers consume Escape. Never infer a keypress from fullscreenchange.
      void keyboard()
        ?.lock?.(['Escape'])
        .then(() => {
          if (disposed || !inRoom()) keyboard()?.unlock?.();
        })
        .catch(() => {});
    };
    const fullscreen = () => {
      if (ending.current) return;
      if (inRoom()) {
        if (!pending.current) {
          interrupted.current = false;
          setGate(null);
        }
        captureEscape();
      } else {
        keyboard()?.unlock?.();
        warn('fullscreen_interruption');
      }
    };
    const key = (event: KeyboardEvent) => {
      if (
        !event.isTrusted ||
        event.key !== 'Escape' ||
        event.repeat ||
        event.isComposing ||
        event.defaultPrevented ||
        !inRoom() ||
        interrupted.current ||
        ending.current ||
        document.hidden ||
        !document.hasFocus()
      )
        return;
      if (event.target instanceof HTMLSelectElement) return;
      ending.current = true;
      callbacks.current.onPause();
      leave();
      void recordExit();
    };
    const reconnect = () => {
      if (ending.current) void recordExit();
    };
    const visibility = () => {
      if (document.hidden) warn('tab_switch');
    };
    const blur = () => {
      window.clearTimeout(blurTimer);
      blurTimer = window.setTimeout(() => {
        if (!document.hasFocus()) warn('focus_interruption');
      }, 800);
    };

    mic.current = () => warn('microphone_interruption');
    if (inRoom()) captureEscape();
    else setGate('resume');
    document.addEventListener('fullscreenchange', fullscreen);
    document.addEventListener('keydown', key);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('blur', blur);
    window.addEventListener('online', reconnect);

    const element = room.current;
    return () => {
      disposed = true;
      mic.current = () => {};
      pending.current = null;
      window.clearTimeout(blurTimer);
      document.removeEventListener('fullscreenchange', fullscreen);
      document.removeEventListener('keydown', key);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('blur', blur);
      window.removeEventListener('online', reconnect);

      keyboard()?.unlock?.();
      if (element && document.fullscreenElement === element)
        void document.exitFullscreen().catch(() => {});
      setGate(null);
    };
  }, [active, token, leave, recordExit, saveWarning]);

  return {
    room,
    enter,
    leave,
    gate,
    error,
    ending,
    recordExit,
    warning,
    resume,
    resuming,
    reportedReason,
    setReportedReason,
    microphoneInterrupted: () => mic.current(),
    canPlay: () => inRoom() && !interrupted.current && !ending.current,
  };
}
