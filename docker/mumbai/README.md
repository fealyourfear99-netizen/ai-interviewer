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
