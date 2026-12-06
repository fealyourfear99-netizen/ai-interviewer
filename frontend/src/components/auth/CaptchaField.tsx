import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import { apiFetch } from '@/lib/api';

export interface CaptchaChallengeResponse {
  enabled: boolean;
  provider: 'builtin' | 'turnstile' | 'hcaptcha' | 'disabled';
  siteKey?: string;
  challengeToken?: string;
  prompt?: string;
}

interface CaptchaFieldProps {
  onPayloadChange: (payload: Record<string, string>) => void;
  refreshSignal?: number;
}

export function CaptchaField({ onPayloadChange, refreshSignal = 0 }: CaptchaFieldProps) {
  const [challenge, setChallenge] = useState<CaptchaChallengeResponse | null>(null);
  const [answer, setAnswer] = useState('');
  const [loading, setLoading] = useState(false);

  const loadChallenge = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<CaptchaChallengeResponse>('/api/auth/captcha/challenge', {
        skipAuth: true,
      });
      setChallenge(data);
      setAnswer('');
      onPayloadChange({});
    } catch {
      setChallenge(null);
    } finally {
      setLoading(false);
    }
  }, [onPayloadChange]);

  useEffect(() => {
    loadChallenge();
  }, [loadChallenge, refreshSignal]);

  if (!challenge || !challenge.enabled || challenge.provider === 'disabled') {
    return null;
  }

  if (challenge.provider === 'builtin') {
    return (
      <div className="rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--muted)]">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
            Human verification
          </span>
          <button
            type="button"
            onClick={loadChallenge}
            disabled={loading}
            className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--muted)] hover:text-[var(--text)]"
            aria-label="Refresh verification challenge"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            New check
          </button>
        </div>

        <div className="mt-2.5 flex items-center gap-3">
          <span className="rounded-[6px] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 font-mono text-[14px] font-semibold text-[var(--text)] whitespace-nowrap">
            {challenge.prompt}
          </span>
          <input
            type="text"
            inputMode="numeric"
            value={answer}
            onChange={(e) => {
              const next = e.target.value;
              setAnswer(next);
              if (challenge.challengeToken && next.trim()) {
                onPayloadChange({
                  captchaChallengeToken: challenge.challengeToken,
                  captchaAnswer: next.trim(),
                });
              } else {
                onPayloadChange({});
              }
            }}
            placeholder="Result"
            required
            aria-label={`Human verification: solve ${challenge.prompt}`}
            className="h-[40px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-3 font-mono text-[14px] text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3 text-[13px] text-[var(--muted)]">
      Verification provider ({challenge.provider}) configured.
    </div>
  );
}
