# FlexHire admin team

Open **Admin → Team** as the configured owner. Enter a teammate’s email, choose Developer or Administrator, and select **Send invitation**. The recipient chooses **Join with a code** on the admin sign-in page and verifies the invited email. Invitations expire after 48 hours. Sending a replacement invalidates the previous code.

Developers manage CMS pages and resources. Administrators also have read access to users, orders and coupons. Only the owner can invite people, grant access, change roles or revoke membership. Existing team members without a saved role keep per-session approval until the owner selects **Assign role**.

For each sign-in, compare the request ID with the teammate’s ID before issuing the one-time code. Share it privately. The request expires ten minutes after sign-in. A verified session lasts one hour. Only one verified session per admin email can be active. A successful access code check replaces older sessions in the same transaction. Pending requests and failed codes do not sign anyone out. The server checks access on every protected request. An open console also checks every 20 seconds while visible and when the tab becomes visible again.

- **End session** closes one session.
- **Change role** signs the member out everywhere and cancels outstanding codes.
- **Revoke access** also blocks future requests until the owner restores a role.
- **Cancel invitation** invalidates a pending invitation.

## Owner API

- `GET /api/admin/team` returns registered members, the owner and pending invitations.
- `POST /api/admin/invites` accepts email, permission (developer or administrator) and delivery (email for the dashboard).
- `DELETE /api/admin/invites/:id` cancels a pending invitation.
- `PATCH /api/admin/team/:id` accepts permission (developer, administrator or revoked).
- `POST /api/admin/access/:id` accepts only the assigned role when a role is saved.

The server stores roles in admin_team, keyed by normalized email. Production uses PostgreSQL with row-level security enabled. The owner is configured separately through ADMIN_EMAIL. No team endpoint can grant or revoke owner privileges.

## Sign-in

Verify your email or sign in through a verified provider. Owners receive their access code by email. Team members request a code from the owner. POST /api/admin/auth/verify-code consumes the correct code and returns a one-hour session. Five failed attempts require a fresh sign-in. No authenticator app is required. Sessions issued before this change must sign in again.

## Security history and storage

The owner can open Team → Security history or GET /api/admin/security-events for the latest 100 entries. Invitation creation, delivery, acceptance and cancellation, role changes, revocations, restores, session approvals and access code verification use platform_activities. The owner can also use the paginated audit feed for older events. Access mutations and their history entries commit together. No invitation code, QR code, OTP or token belongs in an audit entry.

Apply backend/src/db/migrations/admin-security.sql once before deployment. Keep ENCRYPTION_MASTER_KEY stable and backed up. Existing encrypted authenticator records are unused. Admin email challenges expire after ten minutes and store a keyed digest only. Production requires PostgreSQL. SQLite remains available for offline development. Never import a serverless scratch database or live OTPs into production.

Run NODE_ENV=test TEST_SQLITE_IN_MEMORY=1 node tests/test_admin_system.js. To test the PostgreSQL paths use the same environment with a test DATABASE_URL and node tests/test_admin_postgres.js. The latter uses temporary tables and rolls back its transaction.
