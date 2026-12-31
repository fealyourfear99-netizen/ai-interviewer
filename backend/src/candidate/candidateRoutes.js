import { reportSignInFailure } from '../services/security/signInFailure.js';
import { signInOrigin } from '../services/security/signInOrigin.js';
import { recordLogin } from '../services/security/loginHistory.js';
import { Router } from 'express';
import { requireAuth } from '../auth/auth.js';
import { issueCandidateSession, readCandidateSession } from './candidateSession.js';
import { previewLoginMail, sendPlatformEmail } from '../services/notifications/emailService.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { recordServerEvent } from '../services/platform/serverMonitorService.js';
import {
  aiScore,
  candidateHistory,
  reviewSource,
  saveCandidateReport,
} from './candidateReports.js';

export const candidateRouter = Router();
candidateRouter.use((_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

const mailLimit = createRateLimiter({ windowMs: 900000, max: 8, keyPrefix: 'candidate-mail' });
const mailboxLimit = createRateLimiter({
  windowMs: 900000,
  max: 3,
  keyPrefix: 'candidate-mailbox',
  keyGenerator: (req) =>
    String(req.body?.email || '')
      .trim()
      .toLowerCase()
      .slice(0, 254),
});
candidateRouter.post('/sign-in', mailLimit, mailboxLimit, async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email)) {
    return res.status(400).json({ error: 'Enter your interview invitation email.' });
  }
  let delivery;
  try {
    const preview = previewLoginMail(email);
    if (preview && !preview.allowed) return res.json({ sent: true });
    const origin = signInOrigin(
      process.env.NODE_ENV === 'production' || process.env.VERCEL
        ? 'https://flexhire.live'
        : 'http://localhost:5173',
    );
    const link = new URL('/portal/profile', origin);
    link.hash = new URLSearchParams({ session: issueCandidateSession(email) }).toString();
    delivery = await sendPlatformEmail({
      to: email,
      subject: 'Open your FlexHire candidate profile',
      html: `<p>Open your candidate profile to see your interview history and published reports.</p>
        <p><a href="${link.href}">View my candidate profile</a></p><p>This private link expires in 30 minutes. If you did not request it, you may ignore this email.</p>`,
      recipientOnly: true,
      signIn: true,
    });
    if (!delivery.sent) throw new Error('Candidate sign-in email delivery unavailable');
    return res.json({ sent: true });
  } catch (error) {
    reportSignInFailure('candidate.signin', error, delivery);
    return res.status(503).json({
      error: 'We could not send your sign-in email. Please try again or contact the hiring team.',
    });
  }
});

candidateRouter.get('/profile', async (req, res) => {
  try {
    const bearer = req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];
    const email = readCandidateSession(bearer);
    if (!email)
      return res
        .status(401)
        .json({ error: 'Request a fresh sign-in link to view your interviews.' });
    const result = await candidateHistory(email);
    await recordLogin(req, result.profile, 'Candidate', bearer);
    res.json(result);
  } catch (error) {
    recordServerEvent({ level: 'error', source: 'candidate.profile', message: error.message });
    res
      .status(503)
      .json({ error: 'Your interview history could not be loaded. Please try again.' });
  }
});

candidateRouter
  .route('/reviews/:id')
  .all(requireAuth)
  .all(async (req, res, next) => {
    try {
      const source = await reviewSource(req.params.id, req.user.org_id);
      if (!source) return res.status(404).json({ error: 'Interview not found.' });
      res.locals.source = source;
      next();
    } catch (error) {
      recordServerEvent({ level: 'error', source: 'candidate.review', message: error.message });
      res.status(503).json({ error: 'The candidate report could not be loaded.' });
    }
  })
  .get((_req, res) => {
    const { outcome, feedback, published_at, ai_score } = res.locals.source;
    res.json({
      outcome,
      feedback,
      published_at,
      ai_score,
      availableScore: aiScore(res.locals.source),
    });
  })
  .put(async (req, res) => {
    const { outcome, feedback, includeScore } = req.body || {};
    if (!['completed', 'report_ready', 'disqualified'].includes(res.locals.source.state)) {
      return res
        .status(409)
        .json({ error: 'The interview must end before publishing a final report.' });
    }
    if (
      !['selected', 'borderline', 'rejected'].includes(outcome) ||
      typeof feedback !== 'string' ||
      feedback.trim().length < 10 ||
      feedback.trim().length > 4000 ||
      typeof includeScore !== 'boolean'
    ) {
      return res
        .status(400)
        .json({ error: 'Choose a result and write 10–4,000 characters of candidate feedback.' });
    }
    try {
      await saveCandidateReport(
        req.params.id,
        outcome,
        feedback.trim(),
        includeScore ? aiScore(res.locals.source) : null,
      );
      res.json({ success: true });
    } catch (error) {
      recordServerEvent({ level: 'error', source: 'candidate.publish', message: error.message });
      res
        .status(503)
        .json({ error: 'Your candidate report could not be published. Please try again.' });
    }
  });
