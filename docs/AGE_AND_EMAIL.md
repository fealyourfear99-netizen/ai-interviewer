# FlexHire age and email setup

## Activate parent verification

1. Open the [Didit console](https://business.didit.me/) and create a dedicated user verification workflow. Follow the [Didit quick start](https://docs.didit.me/getting-started/quick-start). Require ID verification with date of birth, minimum age 18, liveness and face match. Require approval of all three checks. Disable automatic approval on failed or missing checks.
2. Use the live workflow ID and a live API key for production. Configure the [Vercel project](https://vercel.com/fealyourfear99-2639s-projects/ai-interviewer/settings/environment-variables) with server-only DIDIT_API_KEY and DIDIT_WORKFLOW_ID. Set PUBLIC_APP_URL to https://www.flexhire.live. Never put keys in a VITE variable, source code or chat.
3. The return URL is https://www.flexhire.live/api/privacy/return. Allow this URL if you restrict redirects. The return page never authorizes a user. When the applicant clicks **Check approval**, the server retrieves the [current decision from Didit](https://docs.didit.me/sessions-api/retrieve-session) and matches the session, workflow, request, environment and identity checks. No webhook secret is required for this flow.
4. [Redeploy after changing Vercel variables](https://vercel.com/docs/environment-variables/managing-environment-variables). Use a separate local test database and sandbox account for testing. Production rejects sandbox decisions. Configure SMTP or Resend with a working sender. Set up a verification retention policy in Didit before collecting real IDs.
5. Test with a consenting adult and a controlled test account. Confirm the request reference, approve and complete identity checks, then check approval in the original tab. Test decline, expiration, a repeated link, and a different session. Do not send real requests to unrelated people.

## Access rules

At 18 and older the user self-declares eligibility. A younger user must have an adult parent or guardian confirm their relationship and grant permission. Didit verifies adult identity. The relationship is self-attested. No independent parent-child record check is performed.

An existing recruiter ID or candidate ID retains an approved decision. A new public application starts separately, with a one-time registration claim bound to the job, application email and a random browser nonce. Keep the same tab during verification. A fresh application or separate candidate record can prompt again. Previously active or completed interviews without a record can finish or view their results. New applicants remain blocked while the provider is unavailable. A declined request does not grant access.

Use the database migration in backend/src/db/migrations/age-and-email-preferences.sql for new Supabase environments. The server requires a database role permitted to use these tables. No browser grants are needed. The app stores eligibility, consent version, timestamps, hashed identifiers and verification references. No ID images, biometric data or date of birth are written to these tables. The verification provider processes the underlying documents. Review age record retention, revocation and any local requirements before onboarding minors.

## Email preferences

The FlexHire SMTP and Resend dispatcher adds an Unsubscribe button. Optional invitations, completion notices, feedback and waitlist emails respect opt-out. Sign-in, security, guardian consent, user-requested support and operational alerts continue. Opening a link does not change a preference. A confirmation POST or a mail client's one-click POST does.

Use a stable server-only EMAIL_PREFERENCE_SECRET for a new installation. Existing installations fall back to JWT_SECRET, then ENCRYPTION_MASTER_KEY or SUPABASE_SERVICE_ROLE_KEY. Changing the effective key invalidates existing unsubscribe links and suppression identifiers. Preserve the effective key across rotations.

[Supabase Auth templates](https://supabase.com/docs/guides/auth/auth-email-templates) are managed separately. For any hosted login, confirmation or recovery templates in use, keep the existing verification link and append this footer in Supabase Authentication → Email Templates.

```html
<p><a href="https://www.flexhire.live/api/privacy/preferences"
  style="display:inline-block;background:#1455c5;color:white;padding:10px 18px;border-radius:8px;text-decoration:none">Unsubscribe</a></p>
<p>Manage optional FlexHire email. Account security messages will still arrive.</p>
```

This page sends a private confirmation link to the requested mailbox. It requires a custom sender. Never embed raw recipient addresses in unsubscribe URLs.

Run `node tests/test_age_preferences.mjs` for isolated local coverage. Mail and identity calls are simulated.

## Testing sign-in on a Vercel preview

Use sensitive, branch-specific Preview settings for a trusted build. Keep production settings unchanged. Leave all three variables unset to keep normal delivery.

- `PREVIEW_LOGIN_RECIPIENTS` contains the exact comma-separated test inboxes, including any plus aliases.
- `PREVIEW_LOGIN_GMAIL_USER` is the Gmail sender.
- `PREVIEW_LOGIN_GMAIL_PASS` is its app password. Keep it out of Git, browser code, test reports and chat.

The preview sender handles sign-in links only. Unlisted recipients get the same generic response without sending mail. Partial configuration blocks delivery. Recruiter links require a confirmed Supabase identity, PostgreSQL and the server's `SUPABASE_SERVICE_ROLE_KEY` for the same project. Prefer an isolated test project. A service role has broad privileges. Never give untrusted branches access. If Supabase requires native CAPTCHA, keep hosted delivery and fix its SMTP settings there.

Redeploy after changing settings. Verify each link in its own browser session on the exact deployment. Candidate links open `/portal/profile`. Recruiter links open `/auth/callback` and require confirmation. Record real delivery and the completed interview separately from simulated tests. Remove temporary credentials and revoke the test app password when finished.
