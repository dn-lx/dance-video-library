# How BailaCue works

This guide explains the code in plain English. It is for someone who will direct
AI coding agents and wants to know what is where. It describes the code on the
`develop` branch.

## 1. The one-minute version

BailaCue is a dance video library. You collect lesson videos, find them again,
and practise with them.

There are **two separate apps** in this one repository. They look similar, but
they do **not** share code or data.

| | The website | The phone app |
|---|---|---|
| Folder | `web/` | `src/` (plus `modules/`) |
| Written in | Plain HTML, CSS and JavaScript | TypeScript with React Native and Expo |
| How people get it | Netlify (a hosting service) | An Android file (APK) from GitHub Releases |
| Where data lives | Neon (online database) and your browser | Only on your phone |
| Sign in | Only the owner (admin) signs in | No BailaCue account at all |
| Loop part of a video | No | Yes |
| Make a random mix | Yes ("Mixes") | Yes ("Practice") |

When you ask an agent for a change, **say which one you mean**: "the website" or
"the phone app".

## 2. The whole system

```mermaid
flowchart TB
  subgraph people["People"]
    V["Visitor in a browser"]
    O["Owner (admin) in a browser"]
    P["Dancer with the phone app"]
  end
  subgraph netlify["Netlify (hosting)"]
    S["Website files from 'web/'"]
    F1["Function '/neon/*': database and sign-in go-between"]
    F2["Function '/api/drive-video': sends video pieces"]
    F3["Function '/api/photos-picker': Google Photos go-between"]
    F4["Function '/api/r2': R2 playback and upload links"]
  end
  subgraph neon["Neon"]
    NA["Neon Auth: checks passwords"]
    ND["Neon database, reached by the Data API"]
  end
  subgraph outside["Other services"]
    GD["Google Drive: video files"]
    YT["YouTube"]
    GP["Google Photos"]
    R2["Cloudflare R2: smaller video copies"]
    DB["Dropbox"]
    GS["Google Sheets"]
  end
  subgraph phone["Inside the phone"]
    APP["BailaCue app"]
    LDB["Local database (SQLite)"]
    FILES["Video files on the phone"]
  end

  V --> S
  O --> S
  S --> F1
  S --> F2
  S --> F3
  F1 --> NA
  F1 --> ND
  F4 --> ND
  F4 --> R2
  F2 --> GD
  F3 --> GP
  S --> YT
  P --> APP
  APP --> LDB
  APP --> FILES
  APP -. "optional" .-> GD
  APP -. "optional" .-> DB
  APP -. "optional" .-> YT
  APP -. "optional" .-> GS
```

Words used above:

- **Hosting**: a computer on the internet that gives your website to visitors.
- **Netlify function**: a small program that runs on Netlify's computer, not in the browser.
- **Database**: organised storage for information.
- **Data API**: a way to read and write the database with web requests.
- **Auth**: short for authentication, which means checking who you are.
- **Backend**: the parts that run on servers, out of the user's sight.

## 3. Folder map

```mermaid
flowchart LR
  R["bailacue (repository)"]
  R --> W["web/ : the website. DEPLOYED"]
  R --> S["src/ : the phone app screens and logic"]
  R --> M["modules/ : native code that reads and trims video"]
  R --> A["assets/ : logos and icons"]
  R --> T["tests/ : automatic checks for the phone app"]
  R --> N["neon/ : database rules for Neon"]
  R --> I["ipad-processor/ : separate iPad prototype"]
  R --> D["docs/ : documents like this one"]
  R --> SC["scripts/ : helper scripts for builds"]
  R --> G[".github/ : checks that run on GitHub"]

  W --> WN["web/netlify/functions/ : server programs"]
  W --> WT["web/tests/ : automatic checks for the website"]
  W --> WS["web/scripts/ : builds the finished website"]
  W --> WTO["web/tools/ : Python video converters for your computer"]

  S --> SA["src/app/ : one file per screen address"]
  S --> SF["src/features/ : big screens, split into small files"]
  S --> SCO["src/components/ : reusable pieces of screen"]
  S --> SCR["src/core/ : rules and calculations, no screen code"]
  S --> SSV["src/services/ : saving, files, outside services"]
```

How do we know what is deployed? The file `netlify.toml` says Netlify builds only
the `web/` folder. The root `package.json` belongs to the phone app.

- **Deploy**: put a new version online.
- **Repository**: the folder of code that Git keeps track of.
- **Native code**: code written for Android (Kotlin) or iPhone (Swift) directly.

## 4. The website (`web/`)

### 4.1 Which file does what

```mermaid
flowchart TD
  H["index.html : the one page"] --> APP["app.js : main program"]
  H --> IG["install-guide.js : 'add to home screen' help"]
  APP --> CORE["core.mjs : rules (filter, mix, clean data)"]
  APP --> ADM["admin.mjs : sign in, read and save shared data"]
  APP --> PL["player.mjs : video player"]
  APP --> UI["studio-ui.mjs, label-ui.mjs : label manager and upload page"]
  APP --> DR["drive.mjs : talks to Google Drive"]
  APP --> MOD["studio-model.mjs : labels, file numbers"]
  APP --> OPT["optimized-delivery.mjs : list of smaller video copies"]
  UI --> PH["photos-picker.mjs : Google Photos"]
  UI --> BC["browser-compressor.mjs : makes smaller copies"]
  PL --> OPT
  PL --> SW["media-worker.js : adds your Google key to video requests"]
  ADM --> NF["netlify/functions/neon.mjs"]
  NF --> NC["neon-api.mjs : translates to Neon"]
  PL --> DM["netlify/functions/drive-media.mjs"]
  DM --> DS["drive-stream.mjs : safe video sender"]
```

The website has these pages. The part after `#` in the address picks the page.

| Page | Who | What it does |
|---|---|---|
| `#library` | Everyone | Browse, search, filter and play videos |
| `#practice` ("Mixes") | Everyone | Build a list of videos and play them in a row |
| `#settings` | Everyone | Backup, restore and options |
| `#labels` | Admin | Manage labels (moves, styles, artists) |
| `#upload` | Admin | Add videos to Google Drive |
| `#admin` | Owner | Opens the sign-in box |

### 4.2 Where the website keeps data

1. `catalogue.json`: a fixed list of videos that ships with the site.
2. The Neon database: shared changes that everyone sees.
3. Your browser's `localStorage` (a small storage box in the browser): your mix,
   recent videos, and a copy of the data.

When the page opens, it reads the catalogue first, then the database. The
database wins if they disagree.

### 4.3 The site's own database address

The website calls `/neon/*`. `neon-api.mjs` answers it: it signs people in with
Neon Auth and passes database reads and writes to Neon.

## 5. The database (website only)

A **table** is like a spreadsheet. A **row** is one line in it. A **primary key
(PK)** is the column that names each row uniquely. A **foreign key (FK)** is a
column that points to a row in another table.

```mermaid
erDiagram
  AUTH_USER ||--o| bailacue_web_admins : "may be"
  bailacue_web_admins {
    uuid user_id PK "id of an admin login"
  }
  AUTH_USER {
    uuid id PK "managed by Neon Auth"
    text email "login name"
  }
  bailacue_web_content {
    text key PK "what kind of thing and which one"
    jsonb payload "the data itself"
    timestamptz updated_at "last change"
  }
  bailacue_taxonomy_terms ||--o{ bailacue_taxonomy_aliases : "has other names"
  bailacue_taxonomy_terms ||--o{ bailacue_taxonomy_relations : "is source of"
  bailacue_taxonomy_terms ||--o{ bailacue_taxonomy_relations : "is target of"
  bailacue_taxonomy_terms ||--o{ bailacue_video_cues : "is marked in"
  bailacue_taxonomy_terms {
    text id PK
    text name
    text category
    text dance
    text legacy_type
    timestamptz created_at
  }
  bailacue_taxonomy_aliases {
    bigint id PK
    text term_id FK
    text alias
  }
  bailacue_taxonomy_relations {
    text source_id PK, FK
    text target_id PK, FK
    text relation PK "prerequisite, variation or related"
  }
  bailacue_video_cues {
    uuid id PK
    text video_key
    text term_id FK
    numeric start_seconds
    numeric end_seconds
    text notes
    timestamptz created_at
  }
```

Almost everything is in one table, `bailacue_web_content`. The `key` says what
the row is:

| Key looks like | What the row holds |
|---|---|
| `meta:<videoId>` | Details of one video (title, notes, rating, level) |
| `youtube:<videoId>` | A YouTube video the owner added |
| `drive:<videoId>` | A Google Drive video the owner added |
| `labels` | The shared list of labels |
| `optimized:manifest` | The list of smaller video copies |
| `config:google-drive` | Google Drive settings |
| `stream:drive:<id>` | Leftover from a retired video service |

The four `taxonomy` and `cue` tables exist in the SQL files, but the website code
does not read them. The Neon rules lock them.

**Who may change what** (set in `neon/access.sql`, enforced by the database):

- Anyone can read.
- Anyone, without signing in, can edit the details of a known video.
- Anyone can add a new label, but cannot change or remove one.
- Only an admin can do the rest.

- **SQL**: the language used to create and query database tables.

## 6. Important actions on the website

A **sequence diagram** shows who talks to whom, from top to bottom.

### 6.1 The owner signs in

```mermaid
sequenceDiagram
  actor O as Owner
  participant A as app.js
  participant C as admin.mjs
  participant T as neon-api.mjs on Netlify
  participant N as Neon Auth
  participant D as Neon database
  O->>A: Type email and password
  A->>C: signIn
  C->>T: Please give me a session
  T->>N: Check email and password
  N-->>T: OK, here is a login cookie
  T->>N: Swap the cookie for a token
  N-->>T: Token
  T-->>C: Session (token and refresh token)
  C->>T: Who am I, and am I an admin?
  T->>D: Look in bailacue_web_admins
  D-->>T: Yes
  T-->>C: Yes
  C-->>A: Signed in
  A-->>O: Show Labels and Upload pages
```

- **Token**: a temporary pass that proves you signed in.

A new login is **not** an admin automatically. See `neon/link-admin.sql`.

### 6.2 Someone edits a video's details

```mermaid
sequenceDiagram
  actor U as Visitor
  participant A as app.js
  participant L as Browser storage
  participant C as admin.mjs
  participant T as neon-api.mjs
  participant D as Neon database
  U->>A: Change title or rating
  A->>L: Save at once
  A->>A: Wait about half a second for more typing
  A->>C: patchMetadata
  C->>T: Run bailacue_patch_web_metadata
  T->>D: Same, with a visitor or admin token
  D->>D: Check the video is known and the values are allowed
  D-->>A: Saved, and the page shows the status
```

### 6.3 Someone plays a video

```mermaid
sequenceDiagram
  actor U as Visitor
  participant A as app.js
  participant P as player.mjs
  participant F as drive-media function
  participant G as Google Drive
  U->>A: Click a video
  A->>P: open the video
  alt YouTube video
    P->>P: Load the official YouTube player
  else Drive video
    P->>F: Ask for a small piece of the file
    F->>F: Is this file on the allowed list?
    F->>G: Fetch that piece
    G-->>F: Bytes
    F-->>P: Bytes
    P-->>U: Video plays, then asks for the next piece
  end
```

If a smaller copy exists, the player prefers it. Copies stored in Cloudflare R2
are fetched through `/api/r2/media`, which gives a short download link. If you connected your own Google
account, the browser can fetch from Drive directly (`media-worker.js`).

### 6.4 Someone makes a mix

```mermaid
sequenceDiagram
  actor U as Visitor
  participant A as app.js
  participant C as core.mjs
  participant L as Browser storage
  participant P as player.mjs
  U->>A: Choose how many videos
  A->>C: practiceQueue
  C-->>A: List (videos with few details first, dances alternating)
  A->>L: Save the mix
  U->>A: Press play
  A->>P: Open video 1
  P-->>A: Video ended
  A->>P: Open video 2
```

The mix stays in your browser only. It is not sent to the database.

### 6.5 The owner adds a video

A YouTube link is simple: `app.js` saves a `youtube:<id>` row.

A file upload goes through `studio-ui.mjs` and `drive.mjs` to Google Drive, then
may be made smaller by `browser-compressor.mjs`.

**Things to know:**

- The Google Drive connection lasts for the browser tab, about one hour. Then click Connect again.
- R2 playback and uploads need the `BAILACUE_R2_*` settings in Netlify.
- The Google Photos button calls `connection.authorize`, which `drive.mjs` does
  not have, so it appears to fail.

These come from reading the code. They were not tried on the live site.

## 7. The phone app (`src/`)

- **React Native**: a way to build phone apps with JavaScript.
- **Expo**: a toolkit that makes React Native easier.
- **Component**: a reusable piece of screen, like a button or a video card.
- **TypeScript**: JavaScript that also checks types (what kind of value something is).

### 7.1 Screens

Each file in `src/app/` is one screen. The file name is the screen's address.
This is called **routing** and Expo Router does it.

Three big screens keep only a one-line file in `src/app/`. Their real code is in
`src/features/`, one folder per screen:

| Folder | Screen | Where to start |
|---|---|---|
| `src/features/practice/` | Practice tab | `practice-screen.tsx` (layout), `use-practice-session.ts` (timer and queue) |
| `src/features/storage/` | Cloud storage | `storage-screen.tsx` (layout), `use-storage.ts` (connect, rename, disconnect) |
| `src/features/youtube/` | YouTube import | `youtube-screen.tsx` (layout), `use-youtube-import.ts` (read and save) |

Each other file in these folders is one card or section of that screen.

```mermaid
flowchart TD
  ROOT["_layout.tsx : starts the app, opens the library, optional lock"]
  ROOT --> TABS["(tabs)/_layout.tsx : bottom tab bar"]
  TABS --> T1["Today : index.tsx"]
  TABS --> T2["Library : library.tsx"]
  TABS --> T3["Add video : upload.tsx"]
  TABS --> T4["Practice : practice.tsx"]
  TABS --> T5["Settings : settings.tsx"]
  T1 --> VID["One video : video/[id].tsx"]
  T2 --> VID
  T2 --> PLS["Collection : playlist/[id].tsx"]
  T3 --> VID
  T3 --> TR["Upload progress : transfer/[id].tsx"]
  T3 --> YTS["YouTube import : youtube.tsx"]
  VID --> CMP["Compare two videos : compare.tsx"]
  T5 --> ST["Cloud storage : storage.tsx"]
  T5 --> BK["Backups : backups.tsx"]
  T5 --> LB["Labels : labels.tsx"]
  T5 --> SH["Sharing help : sharing.tsx"]
  T5 --> YTS
  BK --> SHE["Google Sheets sync : sheets.tsx"]
```

`account.tsx` only redirects to Backups. It is a leftover from when the app had
accounts. `oauth/dropbox.tsx` is where Dropbox sign-in returns to.

### 7.2 The layers

```mermaid
flowchart TD
  SCR["Screens : src/app and src/features"] --> COMP["Components : src/components"]
  SCR --> STORE["The store : src/services/store.tsx"]
  COMP --> STORE
  SCR --> CORE["Rules : src/core"]
  STORE --> WRITER["library-writer.ts : saves changes one at a time"]
  WRITER --> CORE
  WRITER --> REPO["Local database : src/services/local"]
  SCR --> SERV["Services : media, cloud, sheets, youtube"]
  SERV --> NAT["modules/baila-media : read video info, trim clips"]
  SERV --> EXT["Google Drive, Dropbox, YouTube, Sheets"]
```

The most important idea: **all data is one big object called the `Library`**
(see `src/core/types.ts`). Screens read it from the store. To change something
they call `update`, and the writer saves it to the phone.

Files ending in `.native.ts` run on phones. Files ending in `.web.ts` run in a
browser. The file with the plain `.ts` name just points to the native one.

### 7.3 How the phone stores data

```mermaid
erDiagram
  local_profiles ||--|| library_documents : "has settings"
  local_profiles ||--o{ library_records : "has"
  local_profiles ||--o{ library_checkpoints : "has restore points"
  local_profiles {
    TEXT id PK
    TEXT name
    TEXT origin
    TEXT created_at
  }
  library_documents {
    TEXT profile_id PK, FK
    TEXT body "settings and list order, as JSON"
    INTEGER revision
  }
  library_records {
    TEXT profile_id PK, FK
    TEXT kind PK "videos, playlists or sessions"
    TEXT id PK
    TEXT body "one item, as JSON"
    TEXT title
    TEXT dance
    INTEGER rating
  }
  library_checkpoints {
    TEXT id PK
    TEXT profile_id FK
    TEXT name
    TEXT created_at
    TEXT body
  }
  local_state {
    TEXT key PK
    TEXT body
  }
```

- **SQLite**: a small database that lives in a single file on the phone.
- **JSON**: a text format for data.

### 7.4 Add a video on the phone

```mermaid
sequenceDiagram
  actor U as Dancer
  participant S as upload.tsx
  participant M as media service
  participant N as baila-media (native)
  participant W as Store and writer
  participant D as Phone database
  participant C as transfer screen
  U->>S: Choose or record a video
  S->>M: importMedia or recordMedia
  M->>M: Copy the file into the app's own folder
  M->>N: How long is it? Make a thumbnail
  N-->>S: Details
  U->>S: Add title, dance, labels, rating
  S->>W: update the library
  W->>D: Save
  opt Cloud folder chosen
    S->>C: Open upload progress
    C->>C: Upload to Drive or Dropbox, can resume
  end
```

### 7.5 Loop a section while practising

```mermaid
sequenceDiagram
  actor U as Dancer
  participant S as video screen
  participant P as video player
  participant W as Store
  U->>S: Tap "Set start here" and "Set end here"
  U->>S: Tap "Loop section"
  S->>S: Check the section is at least a quarter second
  S->>P: Jump to start
  loop About ten times a second
    P-->>S: Current time
    S->>P: If past the end, jump to start
  end
  U->>S: Name it and tap "Save practice section"
  S->>W: Save the section with the video
```

### 7.6 A practice session

The Practice screen builds a queue with `src/core/practice-queue.ts`. Videos with
more stars are picked earlier more often, and dances take turns. A timer counts
only while the video is really playing, then offers a break.

The Today screen shows **Daily Picks**, chosen by `src/core/recommendations.ts`.

## 8. "I want to change X, open file Y"

### Website

| I want to change... | Open |
|---|---|
| Text or layout of the page frame | `web/index.html` |
| Library page, filters, mixes, settings | `web/app.js` (routing, clicks), `web/app-pages.mjs` (pages), `web/app-player-view.mjs` (player dialog), `web/app-content.mjs` (saving, loading), `web/app-markup.mjs` (HTML helpers) |
| Filtering, sorting, mix picking rules | `web/core.mjs` |
| Colours and spacing | `web/styles.css`, `web/studio.css`, `web/interface-*.css` (eight parts, loaded in the order in `web/index.html`), `web/polish.css` |
| The video player | `web/player.mjs`, `web/player-controls.mjs` (buttons, fullscreen), `web/player-sources.mjs` (renditions, YouTube) |
| Sign-in, saving to the database | `web/admin.mjs` |
| How requests reach Neon | `web/neon-api.mjs` |
| Who may read or write the database | `neon/access.sql` (must also be run on Neon) |
| Label manager, upload page | `web/studio-ui.mjs`, `web/label-ui.mjs` |
| Google Drive upload | `web/drive.mjs` |
| Which videos the server may send | `web/drive-stream.mjs` |
| Making smaller video copies | `web/browser-compressor.mjs` |
| Security headers, build settings | `netlify.toml` |
| Add a new website file | also add it to `web/scripts/build.mjs` and `web/package.json` (lint) |

### Phone app

| I want to change... | Open |
|---|---|
| The bottom tabs | `src/app/(tabs)/_layout.tsx` |
| Today screen | `src/app/(tabs)/index.tsx` |
| Library screen | `src/app/(tabs)/library.tsx` |
| Add video screen | `src/app/(tabs)/upload.tsx` |
| Practice screen | `src/features/practice/` |
| Cloud storage screen | `src/features/storage/` |
| YouTube import screen | `src/features/youtube/` |
| The video screen, loop, speed, mirror, trim | `src/app/video/[id].tsx` (loads the video), `src/components/video-player/` (the player and its parts) |
| The player inside a practice session | `src/components/practice-video.tsx` |
| How Daily Picks are chosen | `src/core/recommendations.ts` |
| How a practice queue is built | `src/core/practice-queue.ts` |
| What a video "is" (its fields) | `src/core/types.ts` |
| Buttons, cards, text styles | `src/components/ui.tsx` (icons in `icon.tsx`, buttons in `buttons.tsx`, text in `txt.tsx`), `src/components/theme.ts` |
| How data is saved | `src/services/store.tsx`, `src/services/local/` |
| Google Drive and Dropbox | `src/services/cloud/`, `src/services/providers/` |
| Backup files | `src/core/backups.ts`, `src/core/backup-validation.ts`, `src/app/backups.tsx` |
| Google Sheets sync | `src/services/sheets/` |
| Trimming video on the phone itself | `modules/baila-media/` |

## 9. How to run and test it

You need **Node.js 24** (a program that runs JavaScript on your computer).
`npm` comes with it and installs the helper packages. A **terminal** is the
window where you type these commands.

### Website

```sh
cd web
npm ci              # install packages (first time)
npm run lint        # check the code can be read
npm run typecheck   # check types
npm test            # run the automatic tests
npm run build       # make the finished site in web/dist
python -m http.server 4174 --directory dist   # look at it on your computer
```

The simple server in the last line does not run the Netlify functions, so
sign-in and some video playback may not work there. To try everything, push to
`develop` and use the test site Netlify builds. Netlify runs the first four
checks again and stops if one fails.

### Phone app

From the main folder:

```sh
npm ci
npm run typecheck
npm run lint
npm test
npm run web        # try it in a browser (no Google Drive there)
npm run android    # needs Android Studio set up
```

Video trimming needs a real build. It does not work in "Expo Go".

## 10. Leftovers (old code that is still here)

| What | Status |
|---|---|
| `ipad-processor/` | Separate iPad prototype. Not built or tested here. |
| `web/stream-api.mjs`, most of `web/stream-admin.mjs` | Retired Cloudflare Stream feature. |
| `web/netlify/functions/stream.mjs` | Only answers "this is switched off". |
| "Today" and daily picks code in `web/app.js` | No page shows it any more. |
| `src/app/account.tsx`, `src/app/sharing.tsx` | Kept so old links still lead somewhere useful. |

## 11. Glossary

| Word | Meaning |
|---|---|
| **Admin** | A signed-in person with extra rights |
| **API** | A set of requests one program can send to another |
| **APK** | The file that installs an Android app |
| **Branch** | A separate line of changes in Git. `develop` is for testing |
| **Build** | Turn source code into the finished app or site |
| **Commit** | A saved snapshot of changes in Git |
| **Cookie** | A small piece of data a server gives your browser to remember you |
| **Environment variable** | A setting given to a program from outside the code, often secret |
| **Function** | A named block of code that does one job |
| **localStorage / IndexedDB** | Storage inside your web browser |
| **Push** | Send your commits to GitHub |
| **Service worker** | A small browser helper that can change requests before they are sent |
| **Session** | The period during which you stay signed in |
| **Test** | Code that checks other code still works |

## 12. Five example prompts for a coding agent

Good prompts say **which app**, **what you want to see**, and **how to check it**.

1. "In the BailaCue **website**, add a 'Surprise me' button on the library page
   that plays one random video from the current filter. Look at `web/app.js`.
   Run `npm run lint`, `npm run typecheck` and `npm test` in `web/`."
2. "In the **phone app**, add a 0.25x speed button to the video screen
   (`src/app/video/[id].tsx`) and the practice player. Run `npm run typecheck`
   and `npm test`. Explain what you changed in simple words."
3. "The Google Photos button on the **website** seems broken: `photos-picker.mjs`
   calls `connection.authorize`, which does not exist in `drive.mjs`. First
   confirm this, then fix it and add a test using the real class."
4. "Remove the unused daily picks code from the **website**. First show me proof
   that nothing uses it. Change nothing else. All tests must pass."
5. "Explain, without changing any code, what happens from the moment I press
   'Add to my library' in the **phone app** until the video is saved. Draw it as
   a diagram."

Tip: ask the agent to work on `develop`, to run the tests, and to tell you what
it could **not** check.
