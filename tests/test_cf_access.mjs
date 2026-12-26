import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPair, SignJWT } from 'jose';
import { adminAccessGate } from '../backend/src/middleware/cloudflareAccess.js';

test('Access fails closed when partially configured', () => {
  for (const env of [
    { CF_ACCESS_REQUIRED: '1' },
    { CF_ACCESS_TEAM: 'demo' },
    { CF_ACCESS_AUD: 'abc' },
    { CF_ACCESS_TEAM: 'untrusted.example', CF_ACCESS_AUD: 'abc' },
  ])
    assert.throws(() => adminAccessGate(env));
});
test('Only current signed user tokens for this team and application reach FlexHire authentication', async () => {
  const { privateKey, publicKey } = await generateKeyPair('RS256');
  const issuer = 'https://demo.cloudflareaccess.com';
  const gate = adminAccessGate({ CF_ACCESS_TEAM: 'demo', CF_ACCESS_AUD: 'admin' }, (url) => {
    assert.equal(url.href, issuer + '/cdn-cgi/access/certs');
    return publicKey;
  });
  const sign = (
    aud = 'admin',
    iss = issuer,
    expiry = '5m',
    key = privateKey,
    email = 'admin@example.test',
  ) =>
    new SignJWT({ email })
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuedAt()
      .setSubject('test')
      .setIssuer(iss)
      .setAudience(aud)
      .setExpirationTime(expiry)
      .sign(key);
  const invoke = async (token) => {
    let status;
    const res = {
      set() {
        return this;
      },
      status(s) {
        status = s;
        return this;
      },
      json() {},
    };
    await gate({ get: (name) => (name === 'Cf-Access-Jwt-Assertion' ? token : null) }, res, () => {
      status = 200;
    });
    return status;
  };
  for (const token of [
    undefined,
    'invalid',
    await sign('admin', issuer, '5m', privateKey, '  '),
    await sign('admin', issuer, '5m', privateKey, {}),
    await sign('other'),
    await sign('admin', 'https://other.cloudflareaccess.com'),
    await sign('admin', issuer, 1),
    await sign('admin', issuer, '5m', (await generateKeyPair('RS256')).privateKey),
  ])
    assert.equal(await invoke(token), 403);
  assert.equal(await invoke(await sign()), 200);
});
