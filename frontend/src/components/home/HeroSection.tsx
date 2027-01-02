import { TermsLink } from '@/components/layout/PrivacyLink';
import { SectionLink } from '../layout/SectionLink';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowRight,
  Pause,
  Play,
  RotateCcw,
  AudioLines,
  Check,
  Link2,
} from 'lucide-react';
import { useReducedMotion } from './useReducedMotion';
import { mainDefaults } from '@/lib/mainPages';
import { useAuth } from '@/contexts/AuthContext';

const movie = new URL('../../assets/first-interviews.mp4', import.meta.url).href;
const queue = new URL('../../assets/interview-line.webp', import.meta.url).href;
const conversation = new URL('../../assets/interview-at-home.webp', import.meta.url).href;

export function HeroSection({
  copy,
  onStartTrial,
}: {
  copy?: import('@/lib/mainPages').MainCopy;
  onStartTrial: () => void;
}) {
  const { isAuthenticated } = useAuth();
  const player = useRef<HTMLVideoElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const autoplay = !reduced;
  const [ended, setEnded] = useState(false);
  const [review, setReview] = useState(false);
  const inStory = useRef(false);
  const resume = useRef(false);
  const playsLeft = useRef(autoplay ? 2 : 0);
  const [playing, setPlaying] = useState(false);
  const [second, setSecond] = useState(false);
  const [failed, setFailed] = useState(false);
  // Leave src unset until the poster has had a chance to paint. Autoplay
  // otherwise overrides preload="none", even on a cold mobile connection.
  useEffect(() => {
    const video = player.current;
    if (!autoplay || !video) return;
    let cancelled = false;
    let frame = 0;
    const poster = new Image();
    poster.fetchPriority = 'high';
    poster.src = queue;
    const start = () => {
      if (cancelled || !playsLeft.current || video.hasAttribute('src')) return;
      video.src = movie;
      if (inStory.current) resume.current = true;
      else void video.play().catch(() => setPlaying(false));
    };
    const timeout = window.setTimeout(start, 2500);
    void poster
      .decode()
      .catch(() => {})
      .then(() => {
        if (cancelled) return;
        frame = requestAnimationFrame(() => {
          frame = requestAnimationFrame(start);
        });
      });
    return () => {
      cancelled = true;
      clearTimeout(timeout);
      cancelAnimationFrame(frame);
    };
  }, [autoplay]);

  // The film owns playback above the fold. During the sticky part of the
  // story, blend from the current frame into the home interview still.
  useEffect(() => {
    const scene = track.current;
    const video = player.current;
    if (!scene || !video) return;
    if (reduced) {
      resume.current = false;
      video.pause();
    }
    let frame = 0;
    function update() {
      frame = 0;
      if (!scene || !video) return;
      const box = scene.getBoundingClientRect();
      const run = box.height - scene.firstElementChild!.getBoundingClientRect().height;
      const fraction = !reduced && run > 20 ? Math.min(1, Math.max(0, (78 - box.top) / run)) : 0;
      scene.style.setProperty('--journey', String(fraction));
      setReview(fraction > 0.7);
      const away = box.bottom <= 0 || document.hidden || fraction > 0;
      if (away && !inStory.current) {
        if (!video.paused) {
          resume.current = true;
          video.pause();
        }
      } else if (!away && inStory.current && resume.current) {
        resume.current = false;
        void video.play().catch(() => setPlaying(false));
      }
      inStory.current = away;
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      document.removeEventListener('visibilitychange', update);
      cancelAnimationFrame(frame);
    };
  }, [reduced]);

  function finishFilm() {
    setEnded(true);
    setSecond(true);
    const video = player.current;
    if (!video || playsLeft.current <= 1) return;
    playsLeft.current -= 1;
    video.currentTime = 0;
    setSecond(false);
    void video.play().catch(() => setPlaying(false));
  }
  function toggleFilm() {
    const video = player.current;
    if (!video) return;
    playsLeft.current = 0;
    resume.current = false;
    if (inStory.current) {
      track.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
      inStory.current = false;
    }
    if (!video.hasAttribute('src')) video.src = movie;
    if (!video.paused) return video.pause();
    if (video.ended) {
      video.currentTime = 0;
      setSecond(false);
    }

    void video.play().catch((error) => {
      if (error.name !== 'AbortError') setFailed(true);
    });
  }

  const defaults = mainDefaults['/'];
  return (
    <section
      id="top"
      className="fh-film"
      aria-labelledby="hero-heading"
      data-scene={second ? 'interview' : 'queue'}
    >
      <div className="fh-intro r1-container">
        <span className="fh-kicker">
          <AudioLines size={18} aria-hidden="true" />
          AI first interviews
        </span>
        <h1 id="hero-heading">
          {!copy?.title || copy.title === defaults.title ? (
            <>
              One role.{' '}
              <em>
                A line out the door.
                <svg viewBox="0 0 370 18" preserveAspectRatio="none" aria-hidden="true">
                  <path
                    d="M4 15 Q120 -3 366 8 M70 15 Q234 4 329 12"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                </svg>
              </em>
            </>
          ) : (
            copy.title
          )}
        </h1>
        <p className="fh-hero-copy">
          {!copy?.summary || copy.summary === defaults.summary
            ? 'FlexHire asks your questions by voice or text. You review the answers and choose who to meet.'
            : copy.summary}
        </p>
        <div className="fh-hero-actions">
          <button type="button" onClick={onStartTrial} className="r1-btn-primary">
            {isAuthenticated ? 'Open workspace' : 'Start for free'} <ArrowRight size={18} />
          </button>
          <SectionLink section="inside-interview" className="r1-btn-secondary">
            <Play size={15} fill="currentColor" />
            Hear a sample
          </SectionLink>
        </div>
        {!isAuthenticated && <TermsLink className="fh-terms" />}
      </div>
      <div ref={track} className="fh-film-track">
        <div className="fh-film-stage">
          <div className="fh-film-frame">
            <video
              ref={player}
              muted
              playsInline
              preload="none"
              width="1600"
              height="580"
              poster={queue}
              aria-label="A recruiter faces a queue of applicants. Priya interviews from home while the recruiter reviews her answers."
              onTimeUpdate={(e) => setSecond(e.currentTarget.currentTime >= 3.62)}
              onPlay={() => {
                setEnded(false);
                setPlaying(true);
                if (inStory.current) {
                  resume.current = true;
                  player.current?.pause();
                }
              }}
              onPause={() => setPlaying(false)}
              onEnded={finishFilm}
              onError={() => setFailed(true)}
              hidden={failed}
            />
            {failed && (
              <img
                src={second ? conversation : queue}
                alt="A recruiter and candidates at the first interview"
              />
            )}
            {!reduced && (
              <div className="fh-reveal">
                <img className="fh-resolution" src={conversation} alt="" decoding="async" />
              </div>
            )}
            <div aria-hidden="true" className="fh-flight">
              <svg viewBox="0 0 1000 180" preserveAspectRatio="none">
                <path d="M815 165 C835 15 592 80 503 80 S233 4 207 165" pathLength="1" />
              </svg>
              <span>
                {review ? (
                  <>
                    <Check /> Ready to review
                  </>
                ) : (
                  <>
                    <Link2 /> One interview link
                  </>
                )}
              </span>
            </div>
          </div>
          <div className="fh-film-controls r1-container">
            {!failed && (
              <button type="button" onClick={toggleFilm}>
                {playing ? (
                  <Pause size={15} />
                ) : ended ? (
                  <RotateCcw size={15} />
                ) : (
                  <Play size={15} />
                )}
                {playing ? 'Pause film' : ended ? 'Replay film' : 'Play film'}
              </button>
            )}
            <SectionLink section="how-it-works">
              <ArrowDown size={15} />
              How it works
            </SectionLink>
            <Link to="/interview">
              Join interview <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
