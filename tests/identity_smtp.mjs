// Local STARTTLS mailbox. No external delivery and no TLS verification exceptions.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import tls from 'node:tls';

export async function checkSmtp(send) {
  const dir = mkdtempSync(join(tmpdir(), 'flexhire-smtp-'));
  const previous = tls.getCACertificates();
  const inbox = [],
    recipients = [];
  const env = { ...process.env };
  let server;
  try {
    const keyFile = join(dir, 'key.pem'),
      certFile = join(dir, 'cert.pem');
    execFileSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-days',
        '1',
        '-subj',
        '/CN=localhost',
        '-addext',
        'subjectAltName=IP:127.0.0.1,DNS:localhost',
        '-keyout',
        keyFile,
        '-out',
        certFile,
      ],
      { stdio: 'ignore' },
    );
    const cert = readFileSync(certFile, 'utf8');
    const secureContext = tls.createSecureContext({ key: readFileSync(keyFile), cert });
    tls.setDefaultCACertificates([cert]);
    function commands(socket) {
      let pending = '',
        body = null;
      socket.on('data', function read(data) {
        pending += data.toString();
        while (pending.includes('\r\n')) {
          const end = pending.indexOf('\r\n');
          const line = pending.slice(0, end);
          pending = pending.slice(end + 2);
          if (body !== null) {
            if (line !== '.') {
              body.push(line);
              continue;
            }
            inbox.push(body.join('\r\n'));
            body = null;
            socket.write('250 accepted\r\n');
          } else if (line.startsWith('EHLO '))
            socket.write(
              '250-localhost\r\n250 ' + (socket.encrypted ? 'AUTH PLAIN' : 'STARTTLS') + '\r\n',
            );
          else if (!socket.encrypted && line === 'STARTTLS') {
            socket.off('data', read);
            socket.write('220 ready\r\n');
            commands(new tls.TLSSocket(socket, { isServer: true, secureContext }));
            return;
          } else if (!socket.encrypted) socket.end('530 TLS required\r\n');
          else if (line.startsWith('AUTH PLAIN ')) socket.write('235 authenticated\r\n');
          else if (line.startsWith('MAIL FROM:')) socket.write('250 OK\r\n');
          else if (line.startsWith('RCPT TO:')) {
            recipients.push(line);
            socket.write('250 OK\r\n');
          } else if (line === 'DATA') {
            body = [];
            socket.write('354 Send data\r\n');
          } else socket.end('221 Bye\r\n');
        }
      });
    }
    server = createServer((socket) => {
      commands(socket);
      socket.write('220 localhost\r\n');
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    Object.assign(process.env, {
      EMAIL_PROVIDER: 'smtp',
      SMTP_HOST: '127.0.0.1',
      SMTP_PORT: String(server.address().port),
      SMTP_USER: 'sender@example.org',
      SMTP_PASS: 'fixture-only',
      SMTP_FROM_EMAIL: 'sender@example.org',
      EMAIL_TEST_RECIPIENTS: 'inbox@example.org',
    });
    const results = await Promise.all([
      send('inbox@example.org'),
      send('Inbox@example.org'),
      send('unlisted@example.org'),
    ]);
    for (const response of results) assert.equal(response.status, 200);
    assert.deepEqual(recipients, ['RCPT TO:<inbox@example.org>']);
    assert.equal(inbox.length, 1);
    const body = inbox[0].replace(/=\r\n/g, '').replaceAll('=3D', '=');
    assert.equal(body.split('/auth/callback#sign_in=one-time-test-value').length, 2);
    assert.ok(!body.includes('test-server') && !body.includes('never-return'));
  } finally {
    server?.close();
    tls.setDefaultCACertificates(previous);
    for (const key of Object.keys(process.env)) if (!(key in env)) delete process.env[key];
    Object.assign(process.env, env);
    rmSync(dir, { recursive: true, force: true });
  }
}
