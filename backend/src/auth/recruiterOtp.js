import { adminStore } from '../db/adminStore.js';
import crypto from 'crypto';
import { verifyStatelessOtpChallenge } from './auth.js';
import {
  getEffectiveCaptchaConfig,
  verifyCaptchaResponse,
} from '../services/security/captchaService.js';

// --- Auth Endpoints ---
// --- Recruiter Email + Password + Email OTP Auth Endpoints ---
// Only the newest signed challenge is valid across all instances.
const fingerprint = (token) => crypto.createHash('sha256').update(token).digest('hex').slice(0, 32);
export async function rememberChallenge(email, token) {
  const result = await adminStore.run(
    'UPDATE users SET verification_code=? WHERE LOWER(email)=?',
    fingerprint(token),
    email,
  );
  return result.changes === 1;
}

export function generate6DigitOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

export async function verifyRecruiterOtpCode({ cleanEmail, code, purposes, otpToken }) {
  if (
    typeof otpToken === 'string' &&
    otpToken.length <= 8192 &&
    /^\d{6}$/.test(String(code).trim())
  ) {
    for (const purpose of purposes) {
      const check = verifyStatelessOtpChallenge(otpToken, cleanEmail, code, purpose);
      if (!check.valid) continue;
      const consumed = await adminStore.run(
        'UPDATE users SET verification_code=NULL WHERE LOWER(email)=? AND id=? AND org_id=? AND verification_code=?',
        cleanEmail,
        check.decoded.userId,
        check.decoded.orgId,
        fingerprint(otpToken),
      );
      if (consumed.changes === 1) return check;
    }
  }
  return { valid: false, error: 'Invalid or expired code. Request a new one.' };
}

export async function verifyAuthCaptchaIfApplicable(req, { requireChallenge = false } = {}) {
  const captchaCfg = getEffectiveCaptchaConfig();
  if (!captchaCfg.enabled) return { valid: true };

  const hasCaptchaPayload = Boolean(
    req.headers['x-captcha-ui'] === '1' ||
    req.body?.captchaToken ||
    req.body?.captchaChallengeToken,
  );

  if (!requireChallenge && !hasCaptchaPayload && !captchaCfg.strictApiEnforcement) {
    return { valid: true };
  }

  return await verifyCaptchaResponse({
    captchaToken: req.body?.captchaToken,
    captchaChallengeToken: req.body?.captchaChallengeToken,
    captchaAnswer: req.body?.captchaAnswer,
    remoteIp: req.ip,
  });
}
