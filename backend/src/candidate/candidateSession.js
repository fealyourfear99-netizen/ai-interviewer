import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { validateJwtSecret } from '../auth/auth.js';

const developmentKey = crypto.randomBytes(32);
function candidateSigningKey() {
  validateJwtSecret();
  return crypto.createHmac('sha256', process.env.JWT_SECRET || developmentKey)
    .update('roundone.candidate-profile.v1').digest();
}
export function issueCandidateSession(email) {
  return jwt.sign({email}, candidateSigningKey(), {algorithm: 'HS256', audience: 'candidate-profile', expiresIn: '30m'});
}
export function readCandidateSession(token) {
  if (!token) return null;
  try {
    const claims = jwt.verify(token, candidateSigningKey(), {algorithms: ['HS256'], audience: 'candidate-profile'});
    return typeof claims.email === 'string' ? claims.email : null;
  } catch {
    return null;
  }
}
