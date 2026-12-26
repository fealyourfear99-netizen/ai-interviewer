# Mumbai preview

Cloudflare builds the preview branch and serves public assets. Express serves
the admin shell and its assets, and checks authorization on admin APIs.
The temporary tunnel URL can change on restart. Never point production at it.

The preview host uses an EC2 Instance Connect endpoint for SSH and no public
inbound rules. Use the endpoint security group as the ConnectEndpointGroup
parameter for a new host. The current firewall was narrowed in place. Inspect
a change set before updating the original stack to avoid replacing the instance.

Run the application with PG_CA_FILE pointing to the read-only Supabase CA
mount and the restricted flexhire_preview login. Keep the preview database
and its credentials separate from production. The container checks
/health?require=postgres every five minutes. The public API check is
`node --test tests/test_mumbai_preview.mjs`.

On the host, preview-backup.sh reads a private preview-dump.env containing
libpq configuration in ~/preview-secrets, including PGSSLMODE=verify-full
and PGSSLROOTCERT=/run/ca.crt. Cron runs it daily at 02:17 UTC. It keeps
one snapshot on the same encrypted disk. Losing the instance can lose
that snapshot. Do not use this as a production recovery plan.

The GitHub ARM build runs on pull requests. Only main can publish to ECR.
Publishing an image does not update the running host. Keep production
routing unchanged until a stable origin, provider callbacks, sign-in, email,
payments, real speech and independent backups are verified.

## Private preview access

The single-instance preview uses a server-side key check before admin HTML,
assets and API requests. Set ADMIN_GATE_REQUIRED=1, PUBLIC_APP_URL to the
exact HTTPS Worker origin and ADMIN_GATE_KEYS to comma-separated
email:sha256hex pairs in the private runtime environment. Generate a separate
32-byte random base64url key per authorized admin. Hash the encoded string
without a trailing newline. Never put the keys or environment files in Git.
The email must match the FlexHire admin session. Normal sign-in, owner approval
and role checks still apply.

Remove the corresponding hash and recreate the container to withdraw gate
access. Revoke the FlexHire role separately. Cookies expire in one hour,
on the next key entry for that email, on logout or on server restart.
Keep this single-instance gate on the preview. It does not provide edge filtering.
Run node --test tests/test_mumbai_preview.mjs for public checks.
Set PREVIEW_GATE_KEY_FILE to a local key file for the optional authenticated
gate test, which replaces and ends that email's gate session.

## Optional Cloudflare Access

For the preview only, create one self-hosted application covering the Worker's
/admin, /admin/, /admin.html, /admin-assets/* and /api/admin/* paths, including
the base API path. Start with an allow policy for the verified owner email.
Keep the existing FlexHire session and role checks enabled. The public job and
candidate routes must remain accessible.

Set CF_ACCESS_REQUIRED=1, CF_ACCESS_TEAM (team slug only) and CF_ACCESS_AUD
(the application audience) in the server's private environment after activating
the application. Missing settings then stop startup. The origin verifies the
signed Cloudflare assertion against the team's current keys, including issuer,
audience and expiry. Test both a signed-out browser challenge and an allowed
owner before changing any production route.

## Preview mail

Set ADMIN_EMAIL to the designated owner. In the private preview, set
PREVIEW_EMAIL_ALLOWLIST to a comma-separated list of exact test mailboxes.
Plus addresses must be listed individually. With ADMIN_GATE_REQUIRED=1,
an absent or empty list blocks all mail. This list only controls delivery,
never membership or admin permissions.

Verify the SMTP sender over TLS before adding EMAIL_PROVIDER=smtp, SMTP_HOST,
SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM_EMAIL and SMTP_FROM_NAME to the
host's private runtime configuration. Recreate the preview container and test
admin login and candidate delivery. Keep the sender credentials out of the
image, browser bundle and Git. A successful mail request alone does not prove
that the recipient signed in.
