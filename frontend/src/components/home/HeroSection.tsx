import { TermsLink } from '@/components/layout/PrivacyLink';
import { SectionLink } from '../layout/SectionLink';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowRight, Pause, Play } from 'lucide-react';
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
  const [autoplay] = useState(
    () =>
      typeof window !== 'undefined' &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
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
      void video.play().catch(() => setPlaying(false));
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

  function finishFilm() {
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

  return (
    <section
      id="top"
      className="fh-film"

      aria-labelledby="hero-heading"
      data-scene={second ? 'interview' : 'queue'}
    >
      <div className="fh-film-stage">
        <div className="fh-intro r1-container">
          <h1 id="hero-heading">
            {!copy || copy.title === 'AI interviews by voice or text' ? (
              <>
                AI interviews <em>by voice or text</em>
              </>
            ) : (
              copy.title
            )}
          </h1>
          <div className="fh-intro-actions">
            <p className="fh-hero-copy">
              {copy?.summary ??
                'Send candidates one link. Review their answers and compare scores by skill.'}
            </p>
            <div className="fh-hero-actions">
              <button type="button" onClick={onStartTrial} className="r1-btn-primary">
                {isAuthenticated ? 'Open workspace' : 'Start free trial'}
                <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
              </button>
              <SectionLink section="inside-interview" className="fh-text-link">
                <Play size={16} strokeWidth={1.5} aria-hidden="true" />
                Hear a sample
              </SectionLink>
            </div>
            {!isAuthenticated && (
              <div className="fh-trial-terms">
                <TermsLink />
              </div>
            )}
          </div>
        </div>
        <div className="fh-film-frame">
          <video
            ref={player}
            muted
            playsInline
            preload="none"
            onTimeUpdate={(event) => setSecond(event.currentTarget.currentTime >= 3.62)}
            width="1600"
            height="580"
            poster={queue}
            aria-label="A recruiter interviews a long line of applicants. Priya then takes a voice interview from home while the recruiter reviews her answers."
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={finishFilm}
            onError={() => setFailed(true)}
            hidden={failed}
          />
          {failed && (
            <img
              width="1600"
              height="580"
              src={second ? conversation : queue}
              alt={
                second
                  ? 'Priya speaking with the AI interviewer'
                  : 'Candidates waiting to talk to a recruiter'
              }
            />
          )}
        </div>
        <div className="fh-film-controls r1-container">
          {!failed && (
            <button type="button" onClick={toggleFilm}>
              {playing ? <Pause size={15} /> : <Play size={15} />}
              {playing ? 'Pause film' : 'Play film'}
            </button>
          )}
          <SectionLink section="how-it-works">
            <ArrowDown size={17} /> How it works
          </SectionLink>
          <Link to="/interview">
            Join interview <ArrowRight size={15} />
          </Link>
        </div>
      </div>
    </section>
  );
}
