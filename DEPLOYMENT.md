# HAZTAP deployment

The web client supports Firebase Authentication for email/password registration, sign-in and password recovery. The Node service owns the marketplace database. Points, vouchers, conversations, moderation and bookings are stored in SQLite on a persistent volume. The local preview uses separate databases for real local accounts and fictional demo accounts.

## Firebase Authentication

1. Create a Firebase Spark project and register a Web app. Enable **Authentication → Sign-in method → Email/Password**. Keep the default Firebase email action handler for password recovery. Sign-up and login do not send email. Only an explicit password reset request sends a one-time link. Treat email addresses as unverified and use the project and UID for identity.
2. Copy the Web app's `projectId` and `apiKey` into `HAZTAP_FIREBASE_PROJECT_ID` and `HAZTAP_FIREBASE_API_KEY`. Set `HAZTAP_FIREBASE_AUTH_DOMAIN` if the Web app uses an auth domain other than `<projectId>.firebaseapp.com`.
3. Create the owner account, verify its email and set `HAZTAP_FIREBASE_ADMIN_UID` to its Firebase UID. The owner can sign in without a student or teacher registration. A new Firebase identity cannot take over an existing SQLite login with the same email. Use a different owner email or explicitly migrate that login before cutover.
4. Set `HAZTAP_ACCOUNTS_DB` to the persistent SQLite file and restart. A complete Firebase configuration selects Firebase in preference to the legacy Supabase configuration. Back up the database before switching providers.
5. Test student and teacher registration, check immediate access and reload the page to check session persistence. Test password reset and owner access at `/admin`. For localhost testing, add `localhost` and `127.0.0.1` to Firebase Authentication's authorized domains as needed.

## Legacy Supabase configuration

1. Create a free Supabase project in your own organization. Enable Email sign-in and email confirmations.
2. Set the Auth Site URL to the public HTTPS origin. Allow the exact callback URLs `https://YOUR-DOMAIN/kabinet` and `https://YOUR-DOMAIN/sifre-yenile`. Add the corresponding localhost URLs if testing locally. Use the normal email confirmation and reset templates with the Supabase confirmation URL. Open the email in the browser that initiated the request, which holds the PKCE verifier.
3. Configure a verified sender with a free-tier SMTP provider under Supabase Auth SMTP settings. The built-in sender is restricted to project team addresses. Test delivery to a separate mailbox.
4. Create and confirm the owner's email user in Supabase and copy its **user UUID**. Administrator privilege is assigned by that UUID. Public signup accepts student and teacher roles. Set the following process environment:
   
   | Variable | Value |
   | --- | --- |
   | HAZTAP_SUPABASE_URL | HTTPS project URL |
   | HAZTAP_SUPABASE_KEY | Publishable key or legacy anon key |
   | HAZTAP_ADMIN_UID | Owner's confirmed Supabase user UUID |
   | HAZTAP_ACCOUNTS_DB | Absolute path on persistent storage |
   | NODE_ENV | production |
   | HAZTAP_HOST | 0.0.0.0 behind a TLS reverse proxy |
   | PORT | Service port, default 4173 |

   Keep SMTP credentials in Supabase. The app requires no Supabase service-role key. Legacy local identities with the same email require an explicit migration before switching providers. Supabase verifies each authenticated API request. If the owner UID changes, the previous owner loses access.

## Run and verify

Build the supplied Dockerfile and start a single instance with the settings above and a durable volume mounted at `/data`. Alternatively use Node 26, run `npm ci`, `npm run build`, then `npm start` with the production environment. Terminate HTTPS at your host or reverse proxy, preserve the public `Host` header, and keep the backend port private. The application uses the TCP peer for its anonymous limits. Apply per-client rate limits at the proxy using the actual connection address. Mounting a persistent disk and arranging backups are required for the SQLite deployment. The separate local database editor is a desktop development tool.

On Railway, mount a service volume at `/data` and set `RAILWAY_RUN_UID=0`. The container entrypoint sets ownership of the mount directory, then launches HAZTAP as the unprivileged `node` user. If restoring an existing database, make sure the `node` user owns the restored SQLite file before starting the service.

Visit `/admin` with the owner account. Add an exam product and unused, authorized voucher codes. Only available inventory can be redeemed. Configure point packs with a price in AZN and a hosted merchant checkout URL. Match each receipt, amount, and currency against the merchant statement before approving. The admin controls all prices and the referral credit rate. A paid provider account or subscription is never created by the app.

Before opening registration publicly, test direct sign-up and password reset using different mailboxes, receipt reconciliation, an actual exam voucher, and a database backup restore. Confirm that guest search works, another user cannot read a private thread, and only the configured owner can access administration. Production starts with the personal data store and disables demo sign-in, simulated attendance and demo payments. Registration and referral points no longer require mailbox ownership. Consider this when reviewing referrals.

[Supabase email delivery](https://supabase.com/docs/guides/auth/auth-smtp) · [Password recovery](https://supabase.com/docs/reference/javascript/auth-resetpasswordforemail)
