# MANUFA marketplace — Neon PostgreSQL backend

## What changed
- The Express API now uses Neon PostgreSQL through `pg` (asynchronous queries).
- Authentication, profiles, products, saved manufacturers, conversations, messages, notifications, quotes, reviews, verification and admin routes use PostgreSQL.
- The existing frontend/API response shapes are retained.
- `server/manfa.db` is included as a local backup/reference and is no longer used by the running API.
- `server/migrate-sqlite-to-neon.js` remains available for reference only. **Do not run the migration again**: your existing records have already been migrated.

## Setup on Windows / VS Code
1. Extract this ZIP into a new folder.
2. Copy your existing private `.env` file into the project root (the same folder as `package.json`). Do not upload or share it.
3. Open a terminal in that project root.
4. Run `npm install` (or use your existing `node_modules` only if it belongs to this exact project and same Node version).
5. Run `npm run check`.
6. Run `node server/test-db.js` to confirm Neon connectivity.
7. Run `npm start` and open `http://localhost:3000`.

## Required `.env` values
```env
DATABASE_URL="your-Neon-connection-string"
JWT_SECRET="your-long-random-secret"
MANUFA_ADMIN_EMAILS="your-registered-admin-email@example.com"
PAYSTACK_SECRET_KEY="your-Paystack-secret-key"
APP_PUBLIC_URL="https://manufaa.pages.dev"
RESEND_API_KEY="your-Resend-server-api-key"
EMAIL_FROM="MANUFA <no-reply@your-verified-sending-domain.example>"
NODE_ENV="development"
```
Use the actual values from your existing private `.env`; do not replace a working Neon connection string with the example text. Keep `.env` private.

## First smoke tests
- Log in with the existing brand account.
- Log in with the existing manufacturer account.
- Confirm each account opens the correct dashboard and profile.
- Test marketplace browsing, saved manufacturers, opening the existing conversation, and sending a message.
- Test manufacturer profile update and product creation.
- Test admin dashboard access with the exact email configured in `MANUFA_ADMIN_EMAILS`.

If any test fails, stop and send the terminal error text (remove passwords, tokens, and connection strings first). Do not rerun `npm run migrate:neon`.

## Important operational notes
- The app now expects a populated Neon schema. It does not create or migrate tables automatically at startup.
- The existing SQLite database is retained; do not delete it until the PostgreSQL version has been tested and separately backed up.
- Uploaded images still live in `server/uploads` on the local machine. A cloud deployment needs persistent object storage or a persistent volume for uploads.
- Password reset email delivery uses Resend. Set `RESEND_API_KEY` and a verified `EMAIL_FROM` sender on the backend (local `.env` and Render). Reset tokens are never returned to the browser or written to logs.
- Email verification still has its existing development-token flow; it is separate from password recovery.
- Before public launch, add HTTPS, database backups, rate limiting, monitoring, audit logs, privacy/terms pages and a tested deployment process.
- This ZIP has been syntax-checked, but it has not been run against your private Neon database or browser-tested in your environment.


## MANUFA update: manufacturer verification status migration

Before deploying this update to an existing Neon database, run `server/migrations/002_manufacturer_verification_revoked.sql` once. It only updates the allowed status constraint on `verification_submissions`; it does not drop tables or delete application records. Fresh database installations use the updated `server/postgres-schema.sql`.

The unified messaging entry point is `public/messages.html` for both brands and manufacturers. The legacy `manufacturer-messages.html` URL redirects to it, preserving existing bookmarks and query parameters. The duplicate legacy backend snapshot previously stored under `public/server/` and unused manufacturer-only chat assets were removed; the active backend remains under the root `server/` directory.

## Manufacturer plans and verification

Before deploying plans and verification to an existing Neon database, run `server/migrations/005_manufacturer_plans_verification_payments.sql` once in the Neon SQL editor. It adds columns and new tables only. Do not rerun the SQLite migration. Fresh databases should use `server/postgres-schema.sql`.

The Neon database configured for this workspace has already received migration 005; do not apply it again to that database.

Set `PAYSTACK_SECRET_KEY` in the backend environment (local `.env` and Render). Keep it private; never put it in Cloudflare Pages variables or browser code. Set `APP_PUBLIC_URL` to the deployed frontend origin. In Paystack's Developers settings, configure the webhook URL as `https://manufa-backend.onrender.com/api/manufacturer-plans/payments/webhook`. For Paystack's current signed webhook format, also set `PAYSTACK_WEBHOOK_SECRET` in Render to the webhook signing secret generated in Paystack API Configuration; the backend supports this and the legacy signature while migrating. Keep test keys and test webhook secrets paired with test mode, and live values paired with live mode. The admin Revenue popup and Plans & Payments screen can recheck stored transaction references against Paystack and show the provider's current status or response. Paystack checkout is initialized and verified by the backend; use test keys and test cards first. No automatic recurring charges are enabled. Verification documents are stored as private PostgreSQL binary data and can only be downloaded by their manufacturer or a configured administrator.

Premium currently activates featured manufacturer ordering and the 25-product limit while the paid Premium period and verification are both active. Profile analytics, product performance insights, featured product promotion, and priority support are explicitly marked as planned; they are not presented as current Premium benefits.
