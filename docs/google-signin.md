# Google sign-in (FRA-90 / FRA-43)

The Direction B button checks `/api/auth/google/status`, then navigates to
`/api/auth/google` on the configured API origin. The server uses the established
Google OAuth SDK for authorization-code exchange and ID-token verification.
State is single-use and expires in ten minutes, bound to a secure Host-prefixed HTTP-only
SameSite=Lax cookie. PKCE and the ID-token nonce protect the redirect flow.
Google identities resolve by Google subject only, in a separate silo from
password accounts. Email collisions do not merge identities. Sign-in issues
the same kind of opaque session as password login.

```mermaid
sequenceDiagram
  Browser->>API: Start Google sign-in
  API->>Browser: State cookie + Google redirect (PKCE)
  Browser->>Google: Sign in
  Google->>API: Authorization code + state
  API->>Google: Exchange code and verify ID token
  API->>Database: Find/create Google account; store single-use handoff code
  API->>Browser: Redirect to /app/login with 60-second single-use exchange code
  Browser->>Browser: Check tab-bound state and immediately remove fragment
  Browser->>API: POST /api/auth/google/exchange
  API->>Browser: Opaque session token
  Browser->>Browser: Save session and replace route with /app
```

Configure all four server variables from `.env.example`: `GOOGLE_CLIENT_ID`,
`GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, and `GOOGLE_FRONTEND_URL`. Register
the exact local/deployed callback URI in Google Cloud. HTTPS is required outside
localhost. The Google button reports unavailability if configuration is missing.
No client secret is exposed to the browser.

Password reset uses `/app/forgot-password` and emailed `/app/reset-password`
links; verification uses `/app/verify-email`. Google-aware reset emails point
to `/app/login` without minting password-reset tokens for Google accounts.
See [the migration note](fra-218-public-landing.md) for deployment checks.

The frontend starts each handoff with its own random, single-use return state.
A callback exchange code is accepted only when that state matches this browser tab; a
crafted handoff fragment cannot silently switch an unsuspecting learner account.
