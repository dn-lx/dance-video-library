# BailaCue on Neon (branch `develop`, test only)

Neon project `dance-video-library` (`holy-butterfly-01467299`), branch `develop`.
Test site: https://develop--bailacue.netlify.app. On this branch nothing calls Supabase.

## Where each part runs

| Part | Address | Code |
| --- | --- | --- |
| Sign-in and database | `/neon/*` | `web/neon-api.mjs` (Neon Auth, Neon Data API) |
| R2 playback and upload links | `/api/r2/media`, `/api/r2/upload` | `web/r2-api.mjs` |
| Drive playback | `/api/drive-video/*` | `web/drive-stream.mjs` |
| Access rules | - | `access.sql` |
| Table history | - | `migrations/` |

## Needed once

- Create your login in the Neon Console (Auth, branch `develop`), then run `link-admin.sql`
  with your email. New logins are not made admin automatically.
- In Netlify (project `bailacue`, branch `develop`, Functions scope) add
  `BAILACUE_R2_ACCOUNT_ID`, `BAILACUE_R2_BUCKET`, `BAILACUE_R2_ACCESS_KEY_ID` and
  `BAILACUE_R2_SECRET_ACCESS_KEY` (a Cloudflare R2 token with Object Read & Write on that bucket),
  then redeploy. Without them R2 copies do not play (the player falls back to Drive) and
  cannot be uploaded. Never write the values into any file.

## Google Drive connection

The Google access token stays in the browser tab until it expires (about one hour).
It is not saved on a server.
