---
name: ui-login
description: >
  Change the login screen at /login. Use for the passphrase form, GitHub
  OAuth button, and callback errors. The page sits outside the dashboard
  shell. It does not choose paper or live execution.
---

# Login UI

Route `/login`. Page `web/src/app/login/page.tsx`. It is not under `(dashboard)`, so it has no sidebar and no mode badge. `LoginContent` is inside `Suspense` because it reads `useSearchParams`.

## Procedure

1. Passphrase submit posts JSON `{ passphrase }` to the login API. Disable the button while `passphraseLoading` or when the field is empty. Show `data.error` when it is a string. Otherwise show "Invalid passphrase". Do not echo the passphrase in the error, the DOM, or a toast.
2. GitHub uses `handleGitHubLogin`. If OAuth is not configured, set the error to the existing sentence: GitHub OAuth is not configured, use the passphrase, or set `AUTH_GITHUB_ID` and `AUTH_GITHUB_SECRET`. Disable the GitHub button while `oauthLoading`.
3. `searchParams.get("error")` is a callback error. Surface it in the same error region as form errors. Do not redirect a callback error into the dashboard.
4. After a successful passphrase login, follow the existing navigation. Do not send the user to a mode picker. Execution mode is the server environment.
5. Keep the page on the same tokens as the rest of the app so light and dark still apply from the root layout. Do not add the trading sidebar here.

## Files

`app/login/page.tsx`, `providers/AuthProvider.tsx`. Logout in the header is `web-ui-shell`. OAuth sessions currently store `useAuth().mode` as `PAPER` even when the server is live. Do not "fix" that inside the login form. It is the provider.
