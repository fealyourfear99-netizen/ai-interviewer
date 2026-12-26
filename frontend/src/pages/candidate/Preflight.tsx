import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowRight,
  Camera,
  Loader2,
  Mic,
  Monitor,
  Volume2,
  Wifi,
  type LucideIcon,
} from 'lucide-react';
import { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import type { CandidatePortalModel } from './useCandidatePortal';
import { useConnectionCheck, useDeviceTest } from './useDeviceChecks';

const button = 'r1-btn-secondary text-[13px] disabled:opacity-50';

function Check({
  icon: Icon,
  title,
  detail,
  children,
}: {
  icon: LucideIcon;
  title: string;
  detail: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="flex min-w-0 flex-[1_1_230px] gap-3">
        <Icon aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
        <div>
          <h2 className="text-sm font-semibold">{title}</h2>
          <p role="status" className="mt-0.5 text-[13px] leading-5 text-[var(--muted)]">
            {detail}
          </p>
        </div>
      </div>
      {children}
    </div>
  );
}

export function Preflight({ model }: { model: CandidatePortalModel }) {
  if (model.stage === 'preflight' && model.session?.interview_type === 'coding_only')
    return (
      <section className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6">
        <h1 className="text-3xl">Coding assessment</h1>
        <p>
          {model.problems.length} coding {model.problems.length === 1 ? 'problem' : 'problems'} · No
          voice questions
        </p>
        <p>Run tests as often as you like. Submit each solution before finishing.</p>
        {model.errorMsg && <p role="alert">{model.errorMsg}</p>}
        <button
          className="r1-btn-primary"
          disabled={model.preflightBusy || !model.problems.length}
          onClick={() => void model.beginLiveInterview()}
        >
          {model.problems.length ? 'Start coding' : 'No problems available. Contact the recruiter.'}
        </button>
      </section>
    );
  return model.stage === 'preflight' ? <DevicePanel model={model} /> : null;
}

function DevicePanel({ model }: { model: CandidatePortalModel }) {
  const {
    ttsMuted,
    preflightBusy,
    speakingAi,
    stopAiAudio,
    previewVoice,
    voiceNotice,
    errorMsg,
    room,
    beginLiveInterview,
  } = model;
  const { browser, network, offline, retry } = useConnectionCheck();
  const camera = useDeviceTest('video');
  const mic = useDeviceTest('audio');
  const [sound, setSound] = useState<'idle' | 'confirm' | 'yes' | 'no'>('idle');
  const tone = useRef<AudioContext | null>(null);
  const playback = useRef<HTMLAudioElement>(null);
  const [playError, setPlayError] = useState(false);
  const [draft, setDraft] = useState('');
  const stopTone = () => {
    const ctx = tone.current;
    tone.current = null;
    if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => {});
  };
  useEffect(() => stopTone, []);
  const playTone = async () => {
    stopAiAudio();
    playback.current?.pause();
    stopTone();
    try {
      const ctx = new AudioContext();
      tone.current = ctx;
      await ctx.resume();
      if (tone.current !== ctx) return;
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      const now = ctx.currentTime;
      oscillator.frequency.setValueAtTime(440, now);
      oscillator.frequency.setValueAtTime(660, now + 0.35);
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(0.15, now + 0.04);
      gain.gain.linearRampToValueAtTime(0, now + 0.85);
      oscillator.connect(gain).connect(ctx.destination);
      oscillator.onended = () => {
        if (tone.current === ctx) {
          stopTone();
          setSound('confirm');
        }
      };
      oscillator.start();
      oscillator.stop(now + 0.85);
    } catch {
      stopTone();
      setSound('no');
    }
  };
  const stopAudio = () => {
    stopTone();
    stopAiAudio();
    playback.current?.pause();
  };
  const begin = () => {
    stopAudio();
    mic.reset();
    camera.reset();
    setDraft('');
    void beginLiveInterview();
  };
  return (
    <MagicBentoPanel className="mx-auto max-w-2xl" bodyClassName="p-5 sm:p-8" radius={12}>
      <h1 className="font-display text-[32px] leading-tight tracking-[-0.02em]">
        Check your setup
      </h1>
      <p className="mt-2 text-sm leading-5 text-[var(--muted)]">
        Test your devices before you begin. Camera and voice checks are optional. You can type your
        answers.
      </p>
      <fieldset disabled={preflightBusy} className="mt-3 min-w-0 divide-y divide-[var(--border)]">
        <Check title="Browser" icon={Monitor} detail={browser} />
        <Check title="Connection" icon={Wifi} detail={network}>
          <button type="button" className={button} onClick={retry}>
            Recheck
          </button>
        </Check>
        <div>
          <Check
            title="Speakers"
            icon={Volume2}
            detail={
              {
                idle: 'Play a short tone to check your volume.',
                confirm: 'Did you hear the two notes?',
                yes: 'Playback confirmed.',
                no: 'Check your output device, unmute and retry.',
              }[sound]
            }
          >
            <div className="flex flex-wrap gap-2">
              {sound === 'confirm' ? (
                <>
                  <button type="button" className={button} onClick={() => setSound('yes')}>
                    Yes, I heard it
                  </button>
                  <button type="button" className={button} onClick={() => setSound('no')}>
                    No sound
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className={button}
                  disabled={mic.running}
                  onClick={() => void playTone()}
                >
                  {sound === 'no' ? 'Retry tone' : 'Play tone'}
                </button>
              )}
              {!ttsMuted && (
                <button
                  type="button"
                  className={button}
                  disabled={mic.running}
                  onClick={() => {
                    stopTone();
                    playback.current?.pause();
                    if (speakingAi) stopAiAudio();
                    else void previewVoice();
                  }}
                >
                  {speakingAi ? 'Stop preview' : 'Test voice'}
                </button>
              )}
            </div>
          </Check>
          {voiceNotice && (
            <p role="status" className="pb-3 text-sm">
              {voiceNotice}
            </p>
          )}
        </div>
        <div>
          <Check
            title="Camera"
            icon={Camera}
            detail={camera.message || 'Preview for 10 seconds on this device only.'}
          >
            <button
              type="button"
              className={button}
              onClick={() => (camera.running ? camera.reset() : void camera.start())}
            >
              {camera.running ? 'Stop preview' : camera.message ? 'Retry camera' : 'Test camera'}
            </button>
          </Check>
          <video
            ref={camera.video}
            muted
            playsInline
            autoPlay
            hidden={!camera.running}
            aria-label="Your camera preview"
            className="mx-auto mb-3 max-h-48 w-full rounded-lg bg-black"
          />
        </div>
        <div className="pb-4">
          <Check
            title="Microphone · Practice question"
            icon={Mic}
            detail="Record up to 10 seconds locally or type a response. Practice answers are never submitted or scored."
          />
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4">
            <p className="mb-3 text-[16px] font-medium">
              What’s one project you’re proud of, and why?
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                className={button}
                onClick={() => {
                  stopAudio();
                  setPlayError(false);
                  if (mic.running) mic.reset();
                  else void mic.start();
                }}
              >
                {mic.running ? 'Cancel recording' : mic.message ? 'Retry mic' : 'Test mic & record'}
              </button>
              {mic.running && (
                <meter
                  aria-label="Microphone level"
                  ref={mic.meter}
                  className="h-5 w-full max-w-48"
                  min="0"
                  max="1"
                />
              )}
              {(mic.clip || draft) && (
                <button
                  type="button"
                  className="text-sm underline"
                  onClick={() => {
                    mic.reset();
                    setDraft('');
                    setPlayError(false);
                  }}
                >
                  Clear practice
                </button>
              )}
            </div>
            {mic.message && (
              <p role="status" className="mt-2 text-sm">
                {mic.message}
              </p>
            )}
            {mic.clip && (
              <audio
                aria-label="Practice answer"
                ref={playback}
                className="mt-3 w-full"
                controls
                src={mic.clip}
                onPlay={() => {
                  stopTone();
                  stopAiAudio();
                }}
                onError={() => setPlayError(true)}
              />
            )}
            {playError && (
              <p role="alert" className="text-sm">
                Playback failed. Retry or type your answer.
              </p>
            )}
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer">Practice typing</summary>
              <textarea
                className="mt-2 w-full rounded-lg border border-[var(--border)] bg-transparent p-3"
                aria-label="Practice answer"
                placeholder="Type your practice answer…"
                value={draft}
                maxLength={3000}
                rows={3}
                onChange={(event) => setDraft(event.target.value)}
              />
            </details>
          </div>
        </div>
      </fieldset>
      <div className="border-t border-[var(--border)] pt-4 text-[13px] leading-5">
        <strong>Fullscreen interview rules</strong>
        <p>
          Pressing Escape to exit fullscreen ends the interview and disqualifies you. Your browser
          may ask for permission to detect Escape.
        </p>
        <p className="mt-1">
          Calls, focus changes and other interruptions trigger a warning. Resume in fullscreen to
          continue. The timer keeps running.
        </p>
      </div>
      {(errorMsg || room.error) && (
        <p role="alert" className="mt-3 text-sm text-[var(--status-red-text)]">
          {room.error || errorMsg}
        </p>
      )}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <span className="text-sm text-[var(--muted)]">
          {offline ? 'Reconnect to begin.' : 'Fullscreen is required.'}
        </span>
        <button
          type="button"
          disabled={preflightBusy || offline}
          onClick={begin}
          className="r1-btn-primary disabled:opacity-50"
        >
          {preflightBusy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Connecting AI interviewer…
            </>
          ) : (
            <>
              Begin in fullscreen
              <ArrowRight className="h-4 w-4" aria-hidden />
            </>
          )}
        </button>
      </div>
    </MagicBentoPanel>
  );
}
