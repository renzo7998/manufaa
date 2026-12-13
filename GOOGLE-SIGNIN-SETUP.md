# Enable Google sign-in

The login and sign-up pages now use Google's server-side authorization-code flow. The backend verifies Google's signed identity token and only accepts verified email addresses.

## 1. Create a Google OAuth web client

In Google Cloud Console, configure the OAuth consent screen and create an OAuth client ID with application type **Web application**. Add the following authorized redirect URI:

```text
https://manufa-backend.onrender.com/api/auth/google/callback
```

For local backend development, also authorize:

```text
http://localhost:3000/api/auth/google/callback
```

Google requires the `redirect_uri` to exactly match one of the OAuth client's authorized redirect URIs. See [Google's web server OAuth guide](https://developers.google.com/identity/protocols/oauth2/web-server).

## 2. Configure the backend environment

Set these on the Render API service (and in the local project `.env` when developing):

```text
GOOGLE_CLIENT_ID=<web-client-id>
GOOGLE_CLIENT_SECRET=<web-client-secret>
GOOGLE_CALLBACK_URL=https://manufa-backend.onrender.com/api/auth/google/callback
APP_ORIGINS=https://renzo7998.github.io,https://manufaa.pages.dev,http://localhost:5500,http://127.0.0.1:5500
```

Keep `GOOGLE_CLIENT_SECRET` only in the backend environment. If MANUFA uses another frontend origin, add its exact origin to `APP_ORIGINS`.

## 3. Apply the database migration

Run [`server/migrations/003_google_sign_in.sql`](server/migrations/003_google_sign_in.sql) once against the production database. It adds a unique Google identity field to existing users; it does not change existing accounts.

After deploying the backend and setting the environment values, test both an existing MANUFA account with a verified matching Google email and a new account with each account type.
