# BailaCue web · Public collection and private administration

BailaCue is a public Salsa and Bachata video website. Viewers do not need accounts.
The browser app is under `web/` and deploys as a Netlify branch build. The Expo
mobile app is separate and has not been changed in this version.

Administrators sign in at `/admin` and are redirected to the library with the
sign-in dialog. All other visitors see the public library directly.

## Experience
- Public video library, search, artist/style labels and the fixed Salsa/Bachata collections.
- The video popup fills the browser viewport, prioritizes portrait and landscape playback, and supports touch/keyboard video-height dragging. The video-only fullscreen mode has its own permanently visible BailaCue controls at the bottom (seek, centered playback, volume, speed, mirror and exit). Frames remain uncropped. Chrome's native fullscreen control bar is not used.
- Choose the number of videos (from 1 up to the available catalogue size), then create a Salsa mix, Bachata mix or combined Salsa + Bachata mix. Mix size is saved locally, and is limited to the number of videos available for the selected dance. Native HTML5 and individual YouTube videos advance automatically to the next mix item when a video ends, where autoplay is permitted; iframe fallback and adaptive Stream copies retain manual Next/Previous controls.
- No favourites tab, learning status, BPM entry or saved A–B practice loops.
- The footer has only BailaCue branding, without a promotional or external WhatsApp button.
- Video uses the existing native HTML5 player (Drive originals), or YouTube's
  official iframe player. HTML5 video now requests early buffering
  (`preload="auto"`) and waits until it is playable to enable controls.

## Video metadata and automatic dates
Anyone can edit the title, rating (out of 10), labels, artists/teachers, recorded date, event, location and notes without signing in. These fields are always visible in **Video details**. New labels and artists can also be created there without an account. Changes save to the shared catalogue and are available to every viewer, including in a fresh browser. The status confirms publication or offers **Retry save** after a failure. There is no editing mode or Done button. Automatic upload dates and original file facts remain available under **Video information**.

Public metadata saves atomically merge changed fields through `bailacue_patch_web_metadata`. `bailacue_add_web_label` adds or reuses a shared label. Both RPCs use invoker rights, scoped row-level security and the public publishable key. The database validates field names, sizes, types, recording dates, ratings and known video identities. Existing shared label definitions cannot be overwritten or removed by public editors; video label assignments remain editable.

Fullscreen is in the playback control bar beside Mirror. Play stays centered between matching five-second skip buttons. Speed uses equal outside columns; on phones, volume has its own row above Mirror, centered Speed and Fullscreen. Fullscreen uses the same arrangement, with Exit in the final position, and keeps its bottom controls visible throughout playback.

For uploaded Drive files, **Uploaded to Drive** uses Drive's `createdTime` value, captured automatically when the upload is confirmed. YouTube sources record the date they are added to BailaCue. The **Recorded on** date is separate and optional, not inferred from upload time. This prevents inaccurate recording dates.

## Public navigation and accessibility
The header shows **Sign out** (hidden until signed in), with password visibility and remembered owner access. Mobile viewers have a dedicated Settings shortcut, large touch targets, and accessible video result counts. See [UI-UX-AUDIT.md](UI-UX-AUDIT.md) for the latest refinements.

## Administration and authentication
Accounts sign in with email and password (Neon Auth) and stay signed in across
reloads. Only accounts listed in `bailacue_web_admins` get editing tools. No signup
flow is exposed. The browser uses no key: it calls the site's own `/neon/*` address,
and Neon Row Level Security decides what each visitor may do.

The tables `public.bailacue_web_admins` and `public.bailacue_web_content` live in the
Neon project `dance-video-library`. Guests and signed-in users may read published
content, edit annotations on known videos and add shared labels. An admin manages
video sources and existing label definitions. Source records, automatic upload
dates, content keys and shared-content deletion are outside public editing.

Public content contains keys `labels`, `meta:<video-id>`,
`drive:<video-id>`, and `youtube:<video-id>`. Browser legacy state is
not copied to the shared library automatically. If an older browser had private
labels, YouTube entries or notes, a one-time backup is retained locally; once
signed in, the administrator can export that original from Settings and decide
whether to import it into the new shared public collection. The editor still
requires separate Google Drive OAuth to upload original video files into the
fixed Salsa/Bachata folders.

Access rules are in `neon/access.sql`, table history in `neon/migrations/`. Do not
grant edit access based on user-controlled metadata, and never put a server key in
browser code.

## Adaptive delivery pilot (disabled until a paid provider is explicitly enabled)

A Cloudflare Stream integration is available on `develop` for **one-video-at-a-time** pilot conversion. It adds owner-authorized resumable TUS uploads (up to 2 GiB), provider processing checks and automatic public playback mapping only after the provider marks a copy ready. Drive originals remain unchanged and serve as fallback. A 15-minute per-upload reservation cap and a disabled-by-default configuration help prevent accidental charges.

**No Cloudflare account credentials or paid processing have been configured.** Read [STREAM-DELIVERY.md](STREAM-DELIVERY.md) for setup, costs, permission boundaries and operation.

## Large originals and smooth playback
The original Google Drive files are typically much larger than a normal
web-app asset (the current library's median is about 160 MiB; some exceed
700 MiB). The existing Netlify media proxy returns validated 4 MiB byte-range
responses with no video copies. The HTML5 player now asks to preload promptly
and prepares a playable buffer before enabling Play. **It does not download
100–700 MiB originals in full before playback**: browsers may continue fetching
while playback progresses. YouTube also uses streaming/adaptive delivery rather
than downloading the entire file before play. True upload-once, CDN-delivered
video requires an ingestion/transcoding/storage pipeline, plus bandwidth and
cost planning. This was not enabled or charged for.

The fixed catalogue is bundled in `web/catalogue.json` and existing functions
serve those entries without viewer authentication. The media handler also checks
the public content table for newly owner-published Drive files,
validates their IDs, fixed-folder association and size, then serves them through
the existing bounded range proxy without requiring a catalogue redeploy.
Playback still depends on Drive's public sharing permissions, quotas and codecs. The public video popup no longer presents **Try Google Drive player** or **Open original** buttons. An automatic embedded preview may still appear when the direct video format cannot play, but that provider iframe cannot use BailaCue's custom fullscreen controls.

## Build and deployment
```sh
cd web
npm ci
npm run lint
npm run typecheck
npm test
npm run build
```

`netlify.toml` runs all checks before publishing `web/dist`. Changes are
committed on `develop` and deployed to `https://develop--bailacue.netlify.app`.
`main` and production `https://bailacue.netlify.app` remain untouched.
