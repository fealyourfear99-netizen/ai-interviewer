import crypto from 'node:crypto';
import fs from 'node:fs';
import { E2E_DB_PATH, E2E_PORT, E2E_STATE_PATH, deterministicSecret } from './constants.mjs';

// Enforce strict test isolation before importing any backend modules.
process.env.NODE_ENV = 'test';
process.env.PORT = String(E2E_PORT);
process.env.DATABASE_URL = '';
process.env.PGPASSWORD = '';
process.env.SUPABASE_URL = '';
process.env.GEMINI_API_KEY = '';
process.env.SQLITE_TEST_PATH = E2E_DB_PATH;
process.env.JWT_SECRET = process.env.JWT_SECRET || deterministicSecret('jwt');
process.env.ENCRYPTION_MASTER_KEY =
  process.env.ENCRYPTION_MASTER_KEY || deterministicSecret('vault');
process.env.ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'e2e-owner@platform.internal';
process.env.PUBLIC_APP_URL = `http://127.0.0.1:${E2E_PORT}`;

for (const suffix of ['', '-wal', '-shm']) {
  fs.rmSync(`${E2E_DB_PATH}${suffix}`, { force: true });
}

const { db, initDatabase } = await import('../backend/src/db/database.js');
const { hashPassword, signToken } = await import('../backend/src/auth/auth.js');
const { ready, subject, digest } = await import('../backend/src/privacy/store.js');
const { issueCandidateSession } = await import('../backend/src/candidate/candidateSession.js');

initDatabase();
ready();

const orgId = 'org_e2e_acme';
const recruiterId = 'usr_e2e_recruiter';
const recruiterEmail = 'recruiter@e2e.test';
const adminOrgId = 'org_platform_admins';
const ownerId = 'usr_e2e_owner';
const ownerEmail = process.env.ADMIN_EMAIL;
const staffAdminId = 'usr_e2e_admin';
const staffAdminEmail = 'admin@e2e.test';
const revocableAdminId = 'usr_e2e_revocable';
const revocableAdminEmail = 'revocable@e2e.test';
const developerAdminId = 'usr_e2e_developer';
const developerAdminEmail = 'developer@e2e.test';
const jobId = 'job_e2e_six_q';
const candidateId = 'cand_e2e_sam';
const candidateEmail = 'sam@e2e.test';
const interviewId = 'int_e2e_six_q';
const interviewToken = 'e2e-invite-token-six-q';
const completedCandidateId = 'cand_e2e_maya';
const completedCandidateEmail = 'maya@e2e.test';
const completedInterviewId = 'int_e2e_completed';

db.prepare(
  `INSERT INTO organizations (id, name, website, industry, company_size, country, plan, included_interviews)
   VALUES (?, 'Acme E2E Labs', 'https://acme.example.test', 'Software', '11-50', 'India', 'free_trial', 10)`,
).run(orgId);

db.prepare(
  `INSERT INTO users (id, org_id, full_name, job_title, email, password_hash, role, org_role, is_verified, approval_status)
   VALUES (?, ?, 'Alex Recruiter', 'Hiring Lead', ?, ?, 'recruiter', 'owner', 1, 'approved')`,
).run(recruiterId, orgId, recruiterEmail, hashPassword('E2ePass123!'));

db.prepare(
  `INSERT INTO flexhire_age (subject, state, scope, updated)
   VALUES (?, 'adult', 'workspace', ?)`,
).run(subject('workspace', recruiterId), Date.now());

db.prepare(
  `INSERT OR IGNORE INTO organizations (id, name, industry, plan, included_interviews)
   VALUES (?, 'Platform Operations', 'Platform', 'enterprise', 999999)`,
).run(adminOrgId);

db.prepare(
  `INSERT INTO users (id, org_id, full_name, job_title, email, password_hash, role, admin_uid, is_verified, approval_status)
   VALUES (?, ?, 'E2E Owner', 'Owner', ?, ?, 'superadmin', 'ADM-E2E-0001', 1, 'approved')`,
).run(ownerId, adminOrgId, ownerEmail, hashPassword('OwnerPass123!'));

db.prepare(
  `INSERT INTO users (id, org_id, full_name, job_title, email, password_hash, role, admin_uid, is_verified, approval_status)
   VALUES (?, ?, 'E2E Staff Admin', 'Administrator', ?, ?, 'superadmin', 'ADM-E2E-0002', 1, 'approved')`,
).run(staffAdminId, adminOrgId, staffAdminEmail, hashPassword('StaffPass123!'));

db.prepare(
  `INSERT INTO users (id, org_id, full_name, job_title, email, password_hash, role, admin_uid, is_verified, approval_status)
   VALUES (?, ?, 'E2E Revocable Admin', 'Developer', ?, ?, 'superadmin', 'ADM-E2E-0003', 1, 'approved')`,
).run(revocableAdminId, adminOrgId, revocableAdminEmail, hashPassword('RevokePass123!'));

db.prepare(
  `INSERT INTO users (id, org_id, full_name, job_title, email, password_hash, role, admin_uid, is_verified, approval_status)
   VALUES (?, ?, 'E2E Developer', 'Developer', ?, ?, 'superadmin', 'ADM-E2E-0004', 1, 'approved')`,
).run(developerAdminId, adminOrgId, developerAdminEmail, hashPassword('DevPass123!'));

db.prepare(
  `INSERT INTO platform_activities (id, action, actor_type, actor_id, actor_email, entity_type, details)
   VALUES ('act_e2e_seed', 'ADMIN_LOGIN_VERIFIED', 'admin', ?, ?, 'admin_security', '{"note":"E2E seed"}')`,
).run(ownerId, ownerEmail);

db.exec(`CREATE TABLE IF NOT EXISTS admin_access (
  id TEXT PRIMARY KEY, email TEXT NOT NULL, admin_id TEXT NOT NULL,
  permission TEXT, code_hash TEXT, attempts INTEGER NOT NULL DEFAULT 0,
  expires BIGINT NOT NULL, session_id TEXT
)`);

const ownerChallenge = crypto.randomUUID();
const ownerSession = crypto.randomUUID();
db.prepare(
  `INSERT INTO admin_access (id, email, admin_id, permission, attempts, expires, session_id)
   VALUES (?, ?, ?, 'owner', 0, ?, ?)`,
).run(ownerChallenge, ownerEmail, ownerId, Date.now() + 3_600_000, ownerSession);

const staffChallenge = crypto.randomUUID();
const staffSession = crypto.randomUUID();
db.prepare(
  `INSERT INTO admin_access (id, email, admin_id, permission, attempts, expires, session_id)
   VALUES (?, ?, ?, 'administrator', 0, ?, ?)`,
).run(staffChallenge, staffAdminEmail, staffAdminId, Date.now() + 3_600_000, staffSession);

const revocableChallenge = crypto.randomUUID();
const revocableSession = crypto.randomUUID();
db.prepare(
  `INSERT INTO admin_access (id, email, admin_id, permission, attempts, expires, session_id)
   VALUES (?, ?, ?, 'developer', 0, ?, ?)`,
).run(
  revocableChallenge,
  revocableAdminEmail,
  revocableAdminId,
  Date.now() + 3_600_000,
  revocableSession,
);

const developerChallenge = crypto.randomUUID();
const developerSession = crypto.randomUUID();
db.prepare(
  `INSERT INTO admin_access (id, email, admin_id, permission, attempts, expires, session_id)
   VALUES (?, ?, ?, 'developer', 0, ?, ?)`,
).run(
  developerChallenge,
  developerAdminEmail,
  developerAdminId,
  Date.now() + 3_600_000,
  developerSession,
);

db.prepare(
  `INSERT INTO jobs (id, org_id, title, jd_text, skills, level, max_minutes, max_questions, interview_type, question_mode, category, resume_required)
   VALUES (?, ?, 'Backend Engineer (E2E)', 'Build reliable APIs and databases.', 'Node.js, SQL, Redis', 'mid', 15, 6, 'technical', 'ai_adaptive', 'Engineering', 0)`,
).run(jobId, orgId);

db.prepare(
  `INSERT INTO candidates (id, org_id, name, email)
   VALUES (?, ?, 'Sam Applicant', ?)`,
).run(candidateId, orgId, candidateEmail);

db.prepare(
  `INSERT INTO interviews (id, job_id, candidate_id, token_hash, state)
   VALUES (?, ?, ?, ?, 'pending')`,
).run(interviewId, jobId, candidateId, digest(interviewToken));

db.prepare(
  `INSERT INTO flexhire_age (subject, state, scope, updated)
   VALUES (?, 'adult', 'candidate', ?)`,
).run(subject('candidate', candidateId), Date.now());

// Seed one completed interview with released candidate feedback for report/history tests.
db.prepare(
  `INSERT INTO candidates (id, org_id, name, email)
   VALUES (?, ?, 'Maya Finalist', ?)`,
).run(completedCandidateId, orgId, completedCandidateEmail);

db.prepare(
  `INSERT INTO interviews (id, job_id, candidate_id, token_hash, state, started_at, ended_at)
   VALUES (?, ?, ?, ?, 'completed', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
).run(completedInterviewId, jobId, completedCandidateId, digest('e2e-completed-token'));

db.prepare(
  `INSERT INTO reports (id, interview_id, json, model)
   VALUES (?, ?, ?, 'adaptive-engine')`,
).run(
  'rep_e2e_maya',
  completedInterviewId,
  JSON.stringify({
    overall_score: 86,
    recommendation: 'advance',
    summary: 'Strong grasp of SQL indexing and retry idempotency.',
    skills: [{ skill: 'SQL', score: 88, evidence: 'Used partial indexes.' }],
    questions: [],
  }),
);

db.prepare(
  `INSERT INTO candidate_reports (interview_id, outcome, feedback, ai_score)
   VALUES (?, 'selected', 'Great clarity on backend reliability trade-offs. Moving to final panel.', 86)`,
).run(completedInterviewId);

const state = {
  port: E2E_PORT,
  orgId,
  recruiterEmail,
  recruiterToken: signToken({
    id: recruiterId,
    org_id: orgId,
    email: recruiterEmail,
    role: 'owner',
  }),
  ownerToken: signToken({
    id: ownerId,
    org_id: adminOrgId,
    email: ownerEmail,
    full_name: 'E2E Owner',
    admin_uid: 'ADM-E2E-0001',
    role: 'superadmin',
    type: 'admin_session',
    accessCodeVerified: true,
    challenge: ownerChallenge,
    session: ownerSession,
  }),
  staffAdminToken: signToken({
    id: staffAdminId,
    org_id: adminOrgId,
    email: staffAdminEmail,
    full_name: 'E2E Staff Admin',
    admin_uid: 'ADM-E2E-0002',
    role: 'superadmin',
    type: 'admin_session',
    accessCodeVerified: true,
    challenge: staffChallenge,
    session: staffSession,
  }),
  revocableAdminId,
  revocableAdminToken: signToken({
    id: revocableAdminId,
    org_id: adminOrgId,
    email: revocableAdminEmail,
    full_name: 'E2E Revocable Admin',
    admin_uid: 'ADM-E2E-0003',
    role: 'superadmin',
    type: 'admin_session',
    accessCodeVerified: true,
    challenge: revocableChallenge,
    session: revocableSession,
  }),
  developerAdminToken: signToken({
    id: developerAdminId,
    org_id: adminOrgId,
    email: developerAdminEmail,
    full_name: 'E2E Developer',
    admin_uid: 'ADM-E2E-0004',
    role: 'superadmin',
    type: 'admin_session',
    accessCodeVerified: true,
    challenge: developerChallenge,
    session: developerSession,
  }),
  // Dedicated isolated recruiter org for stateful billing order tests (no cross-test interference).
  billingRecruiterToken: (() => {
    const bOrg = 'org_e2e_billing';
    const bUsr = 'usr_e2e_billing';
    db.prepare(
      `INSERT INTO organizations (id, name, industry, country, plan, included_interviews)
       VALUES (?, 'Billing Test Org', 'Software', 'India', 'free_trial', 10)`,
    ).run(bOrg);
    db.prepare(
      `INSERT INTO users (id, org_id, full_name, job_title, email, password_hash, role, org_role, is_verified, approval_status)
       VALUES (?, ?, 'Billing Tester', 'Finance', 'billing@e2e.test', ?, 'recruiter', 'owner', 1, 'approved')`,
    ).run(bUsr, bOrg, hashPassword('BillPass123!'));
    db.prepare(
      `INSERT INTO flexhire_age (subject, state, scope, updated)
       VALUES (?, 'adult', 'workspace', ?)`,
    ).run(subject('workspace', bUsr), Date.now());
    return signToken({ id: bUsr, org_id: bOrg, email: 'billing@e2e.test', role: 'owner' });
  })(),
  // Dedicated isolated recruiter org for sign-out revocation tests.
  signoutRecruiterToken: (() => {
    const sOrg = 'org_e2e_signout';
    const sUsr = 'usr_e2e_signout';
    db.prepare(
      `INSERT INTO organizations (id, name, industry, country, plan, included_interviews)
       VALUES (?, 'Signout Test Org', 'Software', 'India', 'free_trial', 10)`,
    ).run(sOrg);
    db.prepare(
      `INSERT INTO users (id, org_id, full_name, job_title, email, password_hash, role, org_role, is_verified, approval_status)
       VALUES (?, ?, 'Signout Tester', 'Recruiter', 'signout@e2e.test', ?, 'recruiter', 'owner', 1, 'approved')`,
    ).run(sUsr, sOrg, hashPassword('SignoutPass123!'));
    db.prepare(
      `INSERT INTO flexhire_age (subject, state, scope, updated)
       VALUES (?, 'adult', 'workspace', ?)`,
    ).run(subject('workspace', sUsr), Date.now());
    return signToken({ id: sUsr, org_id: sOrg, email: 'signout@e2e.test', role: 'owner' });
  })(),
  jobId,
  interviewId,
  interviewToken,
  completedInterviewId,
  completedCandidateEmail,
  completedCandidateSession: issueCandidateSession(completedCandidateEmail),
};

fs.writeFileSync(E2E_STATE_PATH, JSON.stringify(state, null, 2), 'utf8');

await import('../backend/src/server.js');
