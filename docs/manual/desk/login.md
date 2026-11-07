# Login

Status: **As built.** Route: `/login`.

Login sits outside the desk. You sign in with the passphrase, or with GitHub when `AUTH_GITHUB_ID` and `AUTH_GITHUB_SECRET` are set. An optional allowlist limits which GitHub usernames are accepted.

## Local development

If `AUTH_PASSPHRASE_HASH` is empty, the development passphrase is `altoguarda`. Set a hash before this app is reachable by anyone other than you. The cluster passphrase is not that default, and it is not written in this manual.

## What it will not do

Signing in does not choose paper or live. The server mode is the environment of the process you signed in to.
