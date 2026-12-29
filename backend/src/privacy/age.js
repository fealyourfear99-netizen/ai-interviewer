import { randomBytes, randomUUID } from 'node:crypto';
import { consentFor } from '../interview/consent.js';
import { z } from 'zod';
import { adminStore as sql } from '../db/adminStore.js';
import { ageRecord, allowed, digest, mailbox, needsAge, origin, ready, subject } from './store.js';
import { configured, decision } from './didit.js';
import { sendPlatformEmail } from '../services/notifications/emailService.js';
import { hiringBlocked } from '../interview/hiring.js';

export const emailSchema = z.string().trim().email().max(254).toLowerCase();
export const applicationKey = (job, email, nonce) =>
  subject('registration', [job, mailbox(email), nonce]);
export const validNonce = (nonce) => typeof nonce === 'string' && /^[a-f0-9-]{36}$/.test(nonce);

export async function interviewIdentity(token) {
  if (typeof token !== 'string' || !token) return;
  return sql.get(
    'SELECT i.candidate_id,i.job_id,i.state,i.proctor_logs,c.email FROM interviews i JOIN jobs j ON j.id=i.job_id JOIN candidates c ON c.id=i.candidate_id AND c.org_id=j.org_id AND c.deleted_at IS NULL WHERE i.token_hash=?',
    digest(token),
  );
}

export async function protectInterview(req, res, next) {
  const token =
    req.params.token ||
    (req.route?.path === '/api/compiler/judge' ? req.body?.token : req.body?.interviewToken);
  if (!token) return next();
  const row = await interviewIdentity(token);
  if (!row) return res.status(404).json({ error: 'Invalid interview invitation.' });
  if (!(await candidateAllowed(row))) return needsAge(res);
  const path = req.path.toLowerCase().replace(/\/$/, '');
  if (path === '/snapshot')
    return res.status(403).json({ error: 'Camera snapshots are disabled for this interview.' });
  if (
    !['/resume', '/consent', '/disqualify', '/proctor-event'].includes(path) &&
    !['completed', 'report_ready', 'disqualified'].includes(row.state) &&
    !consentFor(row)
  ) {
    if (await hiringBlocked(res, row.job_id)) return;
    return res
      .status(403)
      .json({ error: 'Confirm interview consent before continuing.', code: 'CONSENT_REQUIRED' });
  }
  return next();
}
export async function candidateAllowed(row) {
  const saved = await ageRecord(subject('candidate', row.candidate_id));
  // Existing sessions that started before this feature can finish without losing time.
  return (
    allowed(saved) ||
    (!saved && ['in_progress', 'completed', 'report_ready', 'disqualified'].includes(row.state))
  );
}

export async function candidateAge(req, res) {
  const applicant = await interviewIdentity(req.body?.invitation);
  if (!applicant) return res.status(404).json({ error: 'Invitation not found.' });
  if (await hiringBlocked(res, applicant.job_id)) return;
  return handleAge(
    req,
    res,
    'candidate',
    subject('candidate', applicant.candidate_id),
    applicant.email,
  );
}
export async function registrationAge(req, res) {
  const { jobId, email, nonce } = req.body || {};
  const parsed = emailSchema.safeParse(email);
  if (!parsed.success || !validNonce(nonce) || typeof jobId !== 'string')
    return res.status(400).json({ error: 'Enter a valid application email.' });
  const job = await sql.get('SELECT id FROM jobs WHERE id=?', jobId);
  if (!job) return res.status(404).json({ error: 'Job not found.' });
  if (await hiringBlocked(res, job.id)) return;
  return handleAge(req, res, 'candidate', applicationKey(job.id, parsed.data, nonce), parsed.data);
}
export async function claimRegistration(job, email, nonce, id) {
  if (!validNonce(nonce)) return false;
  await ready();
  const result = await sql.run(
    `UPDATE flexhire_age SET subject=? WHERE subject=? AND state IN ('adult','approved') AND updated>?`,
    subject('candidate', id),
    applicationKey(job, email, nonce),
    Date.now() - 86400000,
  );
  return result.changes === 1;
}

export async function handleAge(req, res, scope, key, email) {
  const { age, parentEmail, action } = req.body || {};
  const now = Date.now();
  let row = await ageRecord(key);
  if (row?.state === 'starting' && row.updated < now - 60000) {
    await sql.run(
      "UPDATE flexhire_age SET state='pending' WHERE subject=? AND request_id=? AND state='starting'",
      key,
      row.request_id,
    );
    row = await ageRecord(key);
  }
  if (action === 'declare' && !row) {
    if (!Number.isInteger(age) || age < 1 || age > 120)
      return res.status(400).json({ error: 'Enter your age in completed years.' });
    await sql.run(
      'INSERT INTO flexhire_age(subject,state,scope,updated) VALUES(?,?,?,?) ON CONFLICT(subject) DO NOTHING',
      key,
      age >= 18 ? 'adult' : 'minor',
      scope,
      now,
    );
    row = await ageRecord(key);
  }
  if (allowed(row)) {
    if (req.path === '/registration') {
      await sql.run('UPDATE flexhire_age SET updated=? WHERE subject=?', now, key);
    }
    return res.json({ state: 'allowed' });
  }
  if (!row) return res.json({ state: 'required' });
  if (row.state === 'declined') return res.json({ state: 'declined' });
  if (row.state === 'verifying' && row.expires > now && action === 'check' && configured()) {
    let state;
    try {
      state = await decision(row);
    } catch {
      return res
        .status(503)
        .json({ error: 'Verification is unavailable. Please check again shortly.' });
    }
    if (state === 'invalid')
      return res
        .status(409)
        .json({ error: 'Parent identity could not be confirmed. Contact support.' });
    if (state !== 'verifying') {
      const saved = await sql.run(
        "UPDATE flexhire_age SET state=?, updated=?,link_hash=NULL WHERE subject=? AND request_id=? AND state='verifying' AND expires>?",
        state,
        Date.now(),
        key,
        row.request_id,
        Date.now(),
      );
      if (!saved.changes)
        return res.status(409).json({ error: 'Request changed. Refresh to check its status.' });
      return res.json({ state: state === 'approved' ? 'allowed' : 'failed' });
    }
  }
  if (!configured()) return res.json({ state: 'unconfigured' });
  if (action !== 'request') {
    const state = row.expires > now ? row.state : 'minor';
    return res.json({
      state,
      reference: state === 'pending' ? row.request_id?.slice(0, 8) : undefined,
    });
  }
  const parsed = emailSchema.safeParse(parentEmail);
  if (!parsed.success || parsed.data === email?.trim().toLowerCase())
    return res.status(400).json({ error: 'Use a different, valid parent or guardian email.' });
  if (row.expires > now && row.state === 'verifying') return res.json({ state: 'verifying' });
  const id = randomUUID();
  const code = randomBytes(32).toString('hex');
  const result = await sql.run(
    `UPDATE flexhire_age SET state='pending',request_id=?,parent_hash=?,link_hash=?,expires=?,updated=?,verification=NULL,consent_at=NULL WHERE subject=? AND
 (state IN ('minor','failed') OR (state='pending' AND updated<?) OR (state='verifying' AND expires<=?))`,
    id,
    mailbox(parsed.data),
    digest(code),
    now + 86400000,
    now,
    key,
    now - 60000,
    now,
  );
  if (!result.changes)
    return res.status(429).json({ error: 'Wait one minute before requesting a new email.' });
  const purpose = scope === 'candidate' ? 'an AI-assisted interview' : 'a recruiter workspace';
  const url = origin() + '/api/privacy/parent/' + code;
  const delivery = await sendPlatformEmail({
    to: parsed.data,
    recipientOnly: true,
    subject: 'Parent or guardian approval requested for FlexHire',
    html: `<h2>Review a request for ${purpose}</h2><p>A young person provided this address for guardian approval. Ask them to confirm the reference <b>${id.slice(0, 8)}</b>. Only continue if you recognize this request.</p><p><a href="${url}">Review and approve or decline</a></p><p>This private link expires in 24 hours. Approval requires an adult identity check with Didit. Ignore unexpected requests.</p>`,
  });
  if (!delivery.sent) {
    await sql.run(
      "UPDATE flexhire_age SET state='minor',link_hash=NULL WHERE subject=? AND request_id=? AND state='pending'",
      key,
      id,
    );
    return res
      .status(503)
      .json({ error: 'Could not deliver the parent request. Check the address and retry.' });
  }
  return res.json({ state: 'pending', reference: id.slice(0, 8) });
}
