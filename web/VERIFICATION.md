# Latest continuation checkpoint · 8 November 2026

> **Update 2026-12-13:** the `develop` branch runs on Netlify and Neon only. Mentions of Supabase below describe the previous setup. Current setup: [`neon/README.md`](../neon/README.md).

Playback loading follow-up: a centered loading wheel and Loading video message appear immediately when a video opens, remain until native playback can start, and return during native/YouTube buffering. Ready, playing, error, timeout and close events clear the indicator; stale callbacks cannot hide the next video’s loader. The overlay also works in video fullscreen and respects reduced motion. Web lint, typecheck, all 83 tests (including native and YouTube loading lifecycle regressions), static build and diff checks pass. Work remains on develop.

UI follow-up: removed the redundant About this video summary and its Done editing/Edit metadata toggle. Video details now stays open, with the same public editing, automatic saves and retry status. Upload timestamps remain in Video information.

**Current requirement: anyone can edit shared video metadata without signing in.** The editor, 1–10 rating, labels/artists, title, recording date, event, location and notes are public, including creating labels and artists. Public saves merge changed fields atomically. The DOM regression verifies guest editing, artist creation, publication failure/retry, and visibility in a second fresh browser with zero authentication requests. The rollback-only SQL test under `supabase/tests/` verifies actual anonymous and non-owner saves, preserving other fields, label creation/deduplication, and rejection of source changes, unknown videos, invalid dates/ratings and label-directory replacement. All six database functions use invoker rights with a fixed search path; RLS remains enabled. Earlier owner-only metadata notes below are superseded.

Metadata editing follow-up: the edit action is now visible to signed-out viewers and opens owner sign-in from the video. Successful sign-in refreshes the open player and reveals editable fields immediately. Signed-in owners see those fields by default on every video; the summary does not repeat static versions of the fields being edited. Playback is preserved through sign-in. A DOM integration regression test covers the guest edit action, rejected and successful sign-in, all editable metadata, publication failure/retry and reopening with saved values. Owner authorization and automatic upload dates are preserved. Web lint, typecheck, all 81 tests, the static build and diff checks pass. Authentication and writes in the integration test use isolated response fixtures, not the live catalogue.

Implemented and deployed on `develop` in commit `b2983ea22241701525da2a1aee458961c0626e26`:

- Fullscreen is part of the playback control bar beside Mirror. Play is centered between equal five-second skip controls. Phone controls use a full-width volume row, with Mirror, centered Speed and Fullscreen below it. Fullscreen retains its persistent bottom bar with the same arrangement and Exit in the last position.
- The signed-in owner can choose **Edit details** directly in **About this video**. The title, labels, artists, recording date, event, location, notes and 1–10 rating are editable in that card. Upload dates remain automatic source facts. Visitors see published details without editing access.
- Publication status now confirms success, offers Retry save on failure, and ignores stale completions from older edits or another video's pending save.

Validation: web lint, typecheck, all 80 tests, static build and diff checks passed. A focused execution harness also exercised debouncing, the latest payload, confirmed saves, failure/retry, stale-save completion and video-switch isolation. Netlify branch deploy `6aef6f1704c19d7aa7d651fc` is ready for the implementation commit.

Live browser checks: the library and details load; guest editing is unavailable; the fullscreen button is inside the control bar. At 1363px and 340px CSS viewport widths, Play is exactly centered. At 340px, the skip distances are both 73px, the Speed group is centered, and player scrollWidth equals clientWidth (337px). The narrow check used browser zoom, not Android emulation.

Remaining verification: this cloud browser reported an unsupported video format for the two Drive originals sampled (Bachata 0001 and 0002), so playing video and entering native fullscreen were not verified end to end here. Owner editing was not exercised against the live authenticated catalogue. Check playback/fullscreen and the owner editor on Android before deciding whether to merge into `main`. Production was not changed.

---

# BailaCue web 0.2 verification · 24 October 2026

Only the separate web app and Netlify configuration change on develop. Native mobile
source and main are preserved. Node 24 with pinned TypeScript 6.0.3. Local syntax
lint, JavaScript/domain type check, 17 tests and static build pass.

## Automated checks

Eight retained tests cover actual catalogue identities, YouTube validation, 1–10
ratings, daily picks, queues, filters, safe backups and embeds. Nine new tests cover
typed-label normalization/deletion, old-state migration, metadata/loop validation,
label/artist filters, numbering/extensions, writable folder checks, resumable upload
requests, acknowledged-byte resume and expired-session recovery without duplicates.

Upload tests exercise real request code against controlled responses. They do not
prove live consent, CORS, account permissions or streaming. Build validates actual
114 Salsa + 152 Bachata identities. Explicit build inputs exclude QA harnesses,
fixtures, documentation and node_modules. No copied original media or secrets.

## Browser checks

- Desktop Today and Library show real thumbnails and text-only branding.
- Dropdown label assignment and a created artist persist after reload. Artist
  filtering returns the one assigned video and its metadata appears on the card.
- Real local chooser selects a generated 8-second MP4. Upload preparation shows
  its original name, size and proposed numbered filename (0115.mp4 for Salsa).
- HTML5 preview genuinely plays: DOM observation showed paused=false,
  playbackRate=0.5 and mirrored=true. Seeking and A–B showed 0:00→0:05.
- Official YouTube API embed shows real title/duration and working custom seek.
  Saved a 0:00→0:05 practice loop and confirmed it in the saved loop list.
- Compact size selection, theater expansion and full-window mode were exercised.
  Full-window fills the viewport and exposes Exit full screen. Native fullscreen
  did not reliably expand in this environment; the fallback handles that case.
- 390px and 320px embedded browser layouts fit library/upload and bottom navigation.
  Measured scrollWidth=clientWidth (375/305px with scrollbars).
- Upload without Google authorization reports the requirement and sends nothing.
  Missing client configuration reports setup, never a simulated success.

No real user file was uploaded, no Drive original renamed/deleted, and no Drive
permission changed. Browser checks do not guarantee all devices, codecs, providers
or full-length uninterrupted streaming.

## Setup and deployment

Netlify has no BAILACUE_GOOGLE_CLIENT_ID. Cloud Console was unavailable in the
browser; no OAuth client was created. Live cloud upload and authorized Drive
streaming remain unverified until public client configuration and Google consent.
See GOOGLE-SETUP.md.

GitHub writes use GitHub MCP. Netlify is linked to dn-lx/dance-video-library, production branch
main, develop the only additional branch deployment. This update targets
https://develop--bailacue.netlify.app. Primary 0.1 content is retained. No paid service,
plan upgrade, production Me+ database change or BailaCue account system is introduced.
Metadata remains browser-local with backup/export.

## Release review

Commit c4afc544387d01c566462d2506351b8496b7ed63 passed GitHub Actions
run 40088119438. Netlify deploy 6adc8fb7543454a30a3fc6c5 is ready in
branch-deploy context, branch develop, with that exact commit. Reloaded the live
branch and visually confirmed the new Today interface with real thumbnails.

Post-deploy review caught the round play button's press animation replacing its
centering transform, moving the hit target before pointer-up. Preserving the
centering transform fixes the click; verified directly in the browser. This small
CSS correction follows the initial 0.2 release on develop. Upload destination,
recording date and notes also survived navigating to Labels and back in the same tab.


## Playback copies · 0.3

Syntax lint, frontend/domain type check, 30 tests and the static build pass. The 13
new streaming checks cover provider URL validation, two-folder public-index filtering,
private checkpoint/token exclusion, stable Drive identities, stale-copy rejection,
read-only/setup-required responses, generic provider failures, cumulative storage
limits, real tus request construction, acknowledged-byte resume, lost-response
recovery, owner read access and rejecting ignored Drive ranges. Tests use controlled
responses and never create billable copies.

The actual cloud browser played Cloudflare's public documentation sample inside the
HTML5 video element, with no player iframe. Read-only DOM showed paused=false,
readyState=4, playbackRate=0.5, mirror=true and duration about 30 seconds. The MSE/HLS
path used a blob media source and displayed Auto/240p/360p/480p/720p/1080p; 720p was
selected. Set A/B showed 0:24→0:29. Native HLS also played during the initial test.
The QA sample is excluded from the library, Git and explicit build inputs.

Cloudflare currently shows sign-in. There is no configured Stream account token or
owner Google sync credential in Netlify. No Stream activation, original copy, paid
plan, Worker deployment or live schedule is claimed. Default sync is disabled and
requires owner account/budget activation. Drive fallback stays available. Main and
mobile remain unchanged. Setup and operational limits are in STREAMING-SETUP.md.

The adaptive controls also fit 390px and 320px browser frames: measured document
scroll widths equalled client widths (390/320px); player widths were 376/306px.
Quality controls were visible. This is layout validation, not a physical phone test.

## 0.4 Drive-only replacement

- Removed the Cloudflare provider, HLS dependency, copy worker, sync CLI and workflow.
- Added a catalogue-restricted, same-origin Netlify byte-range proxy with 4 MiB
  windows, strict upstream range/body validation and an 18-second request timeout.
- Guests use native HTML5 video; connected owners retain the authenticated bridge.
  Metadata loading has a 22-second deadline and explicit preview/original fallbacks.
- Lint, TypeScript checks, all 26 automated tests and the static production build pass.
  Function import and route registration were checked locally.
- A real public Salsa original returned HTTP 206, video/mp4, an exact 32-byte
  Content-Range and a valid MP4 ftyp header without Google authorization.
- Local Chromium received real first/tail/middle ranges through the proxy. Full
  browser playback and deployed range handling are checked after the branch build.
- Google OAuth upload setup is still missing, as documented in GOOGLE-SETUP.md.
  No upload, folder-sharing change, paid-service activation or main-branch change
  is part of this replacement.

Live branch verification after the 0.4 deploy:
- GitHub web check completed successfully for d4fa247.
- Public Salsa 0058 loaded 58.44-second metadata, sought by five seconds, looped
  from A=10s to B=15s, and entered/exited fullscreen through the custom controls.
- Media inspection identified that original as HEVC/AAC (1920×1080). The cloud
  browser exposed only its audio track (videoWidth=0). A metadata guard now pauses
  audio-only decoding and explains how to use Drive preview; unsupported originals
  are not reported as working video. Native controls are hidden so mirroring flips
  only the picture rather than reversing a second control strip.
- Salsa 0071 decoded a visible 464×832 picture with a 26.12-second duration and
  played in the live HTML5 player at 0.5× with mirror enabled, without sign-in.
- Four additional originals were inspected: Salsa 0071/0079 and Bachata 0100/0084
  contain H.264/AAC video tracks. These avoid the HEVC browser-decoder limitation.
