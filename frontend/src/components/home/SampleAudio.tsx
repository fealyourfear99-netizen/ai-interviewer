import { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';

// These short, fictional exchanges use two Kokoro voices. The bars are the
// measured levels of the MP3, so showing the waveform needs no audio download.
type Clip = {
  src: string;
  answerAt: number;
  duration: number;
  waveform: number[];
};

export function SampleAudio({ clip }: { clip: Clip }) {
  const player = useRef<HTMLAudioElement>(null);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const audio = player.current!;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) audio.pause();
    });
    // Keep playing while the visitor reads the transcript or its scorecard.
    observer.observe(audio.closest('.fh-conversation')!);
    const hide = () => {
      if (document.hidden) audio.pause();
    };
    document.addEventListener('visibilitychange', hide);
    return () => {
      audio.pause();
      observer.disconnect();
      document.removeEventListener('visibilitychange', hide);
    };
  }, []);

  function toggle() {
    const audio = player.current!;
    if (!audio.paused) {
      audio.pause();
      return;
    }
    if (failed) audio.load();
    setFailed(false);
    void audio.play().catch((error) => {
      if (error.name !== 'AbortError') setFailed(true);
    });
  }

  const label = playing
    ? time < clip.answerAt
      ? 'Interviewer'
      : 'Priya'
    : failed
      ? 'Retry audio'
      : ended
        ? 'Replay'
        : time > 0
          ? 'Resume'
          : 'Listen';
  const Icon = playing ? Pause : ended ? RotateCcw : Play;
  const remaining = ended ? clip.duration : Math.max(0, clip.duration - time);

  return (
    <div className="fh-sample-audio" data-speaker={playing ? label : undefined}>
      <audio
        ref={player}
        preload="none"
        src={clip.src}
        onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
        onPlaying={() => {
          setPlaying(true);
          setEnded(false);
        }}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setEnded(true);
          setPlaying(false);
        }}
        onError={() => {
          setFailed(true);
          setPlaying(false);
        }}
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? 'Pause sample · ' + label : label + ' · Sample question and answer'}
      >
        <span className="fh-play-icon">
          <Icon aria-hidden="true" size={15} fill={ended ? 'none' : 'currentColor'} />
        </span>
        <span>{label}</span>
        <svg
          aria-hidden="true"
          viewBox={`0 0 ${clip.waveform.length * 4} 26`}
          preserveAspectRatio="none"
        >
          {clip.waveform.map((level, index) => (
            <rect
              key={index}
              x={index * 4}
              y={13 - level / 2}
              width={2.5}
              height={level}
              rx={1.25}
              fill="currentColor"
              opacity={!ended && index < (time / clip.duration) * clip.waveform.length ? 1 : 0.4}
            />
          ))}
        </svg>
        <time aria-hidden="true">0:{String(Math.ceil(remaining)).padStart(2, '0')}</time>
      </button>
      {failed && <span role="status">Audio couldn’t play. You can read the exchange below.</span>}
    </div>
  );
}
