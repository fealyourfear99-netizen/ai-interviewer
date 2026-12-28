# D6 · Sign-in links and mail

## Local checks

Run `npm ci`, `npm run vercel-build`, then `npm run test:identity -- --smtp --browser`. The optional checks need Node 22.19+ or newer with the TLS CA API, OpenSSL and Playwright with Chromium. The default `npm test` includes the HTTP checks.

- The test uses synthetic users, a stubbed PostgreSQL lookup and simulated Supabase Auth and Resend responses. No remote mail, production sessions or real credentials are needed.
- The STARTTLS inbox listens only on loopback, uses a temporary certificate and expects one recipient and one link after simultaneous requests. The unlisted recipient must receive nothing.
- At 1280 and 390 pixels, the built confirmation page uses the Supabase SDK against simulated verification responses. An expired or reused link must stay signed out. A valid click continues to the workspace or the admin access check. A passive page load never redeems a custom link. The test checks browser request URLs, console messages and server diagnostics for fixture secrets.
- Rate limits cover four requests per address and twelve per IP in fifteen minutes per server process. In-flight requests for one mailbox and destination share a delivery within that process. The custom path also checks the provider's recent send timestamp. This is not a distributed exactly-once guarantee.

## Before a hosted test

1. Use an isolated Supabase project and a controlled, confirmed test identity. Never put SMTP credentials, Resend secrets or the service key in a browser variable. Set `SUPABASE_ANON_KEY` to a publishable or legacy anon key.
2. Set `EMAIL_TEST_RECIPIENTS` on the preview server to comma-separated test addresses. Without a list, Vercel Preview suppresses FlexHire mail and disables server sign-in links. The list applies on any environment where set. It does not govern signup messages sent directly by Supabase. Configure the test provider separately.
3. Use the exact HTTPS preview host from `VERCEL_URL`. In the [Supabase redirect allowlist](https://supabase.com/docs/guides/auth/redirect-urls), add the exact `/auth/callback` and `/admin` URLs for the intended origin. If testing a branch alias, add both paths for that origin too. PKCE must finish on the origin where it started. Production uses `PUBLIC_APP_URL` or `APP_URL`, defaulting to `https://www.flexhire.live`.
4. Check the selected sender in admin settings. Only `auto` selects an available mail provider automatically. Supabase handles native CAPTCHA and hosted login templates. Custom links require SMTP or Resend, direct PostgreSQL access and the server service key. Keep disabled providers off.
5. Request one link. Check the mailbox and destination without copying the URL into logs. Confirm a fresh link, then check an attempted reuse and an expired link in fresh sessions. An admin must still complete access approval. Record live provider evidence separately from local checks.
