# BailaCue free multi-video conversion studio

BailaCue supports a **local desktop browser** for uploading several raw videos,
converting them into separate **360p, 720p and 1080p** H.264/AAC MP4 copies.
The BailaCue website stores new playback copies in private Cloudflare R2.
This local conversion helper remains available for batch processing and can
copy the existing Drive derivatives into R2. No originals are moved or changed.

The existing original library currently contains **266 videos (44.69 GiB)**.
No originals are modified or deleted. Local batch processing uses free
FFmpeg/ffprobe programs on your computer. Raw originals stay in the fixed
Google Drive folders; the R2 migration copies the existing derivatives while
leaving their Drive copies available as a rollback.

**Storage note:** the current 360p/720p/1080p derivatives total about 10.96 GB,
slightly above R2's 10 GB monthly free storage allowance. Additional storage
and future uploads can add charges.
The local machine also needs free temporary disk space and a stable Internet
connection.

## One-time computer setup

1. Install **Python 3.10+** and **FFmpeg** (both `ffmpeg` and `ffprobe`
   should work from Terminal, PowerShell, or Command Prompt).
2. Download the BailaCue repo or clone it onto the computer and open a
   terminal in the repository root.
3. Install the Python dependencies:

   ```sh
   python -m pip install -r web/tools/requirements-free-video.txt
   ```

4. In Google Cloud Console, use the Google account with access to the
   Salsa and Bachata source folders and the new optimized folders.
   Enable Google Drive API and create a **Desktop** Google OAuth client.
   Download the OAuth Desktop JSON onto your computer.
   Do not copy its JSON or the generated token into the repository.
   On first run a Google authorization window opens.

## Option A — easiest: upload from your computer browser

Start the private local BailaCue processing studio:

```sh
python web/tools/local_upload_server.py --oauth-client /path/to/desktop-client.json
```

It opens **http://127.0.0.1:38221/** on that computer only.

1. Choose **Salsa** or **Bachata**.
2. Select or drag in **multiple videos at once**. MP4, MOV, WebM, M4V,
   MKV, AVI and 3GP are accepted (maximum 2 GiB each).
3. Select the desired output resolutions (**360p**, **720p**, and/or **1080p**) with the checkboxes. Smaller sources are never upscaled.
4. Click **Upload & optimize selected videos**. The local studio processes
   each source sequentially, saves its untouched original in the fixed
   numbered Drive collection, and creates separate optimized copies.
5. The browser displays the per-video queue and current processing status.
6. Download `bailacue-optimized-manifest.json` from the studio.

The local server listens only on `127.0.0.1`. No credentials or raw video
bytes go through the public Netlify website; originals and processed files
are uploaded to the Google Drive account you authorized locally.

**Import Google Photos and iPhone videos:** You can paste a Google Photos or iCloud link into the local studio and select **Open shared link**. The link opens on your computer; download the actual video there, then select or drag its file into the conversion queue. No shared link is sent to the local server.

Google Photos shared links,
Google Photos albums and iCloud share pages are not raw download URLs.
Open them in the browser and **download** the actual video files first.
An iPhone can also send files to a Mac using AirDrop, or to Windows/Mac
using a supported wired transfer. Add the downloaded/transferred files
with the same multi-select file picker. Do not paste private share links
into unknown third-party downloaders.

## Option B — existing 266 videos in Drive

Open the local studio and click **Convert existing Drive videos**.
Alternatively, for a one-video pilot (recommended), run:

```sh
python web/tools/convert_library_multi.py --oauth-client /path/to/desktop-client.json --run --max-videos 1
```

Then start the remaining one-time migration:

```sh
python web/tools/convert_library_multi.py --oauth-client /path/to/desktop-client.json --run
```

Dry-run (no encoding or file uploads) is the default when `--run` is
omitted. If interrupted, restart: completed copies are discovered via their
original video ID, selected quality, and conversion preset. Partial
quality ladders resume rather than overwriting completed outputs.

## Option C — new videos uploaded through the BailaCue website

The existing BailaCue **Add videos** file picker already accepts multiple
files and uploads originals to their fixed Google Drive folders. A computer
worker can detect and optimize any newly uploaded originals:

```sh
python web/tools/convert_library_multi.py --oauth-client /path/to/desktop-client.json --run --watch --interval-minutes 15
```

This mode requires the computer to stay awake and running. It **does not**
silently execute FFmpeg inside the Android browser or on Netlify.

## Publish quality choices in BailaCue

Open [BailaCue develop](https://develop--bailacue.netlify.app/#upload),
sign in as administrator, and go to **Add videos**. Upload each Original to
Drive as usual; the owner-only compressor creates the missing playback versions
directly in R2 and publishes the playback mappings automatically.

BailaCue validates that every quality version belongs to the corresponding
original, then keeps the original ID, title, ratings, labels, and metadata
unchanged. The video player has a **Quality** control: Auto (prefer 720p),
360p, 720p, 1080p (when available) and Original. Changing resolution
keeps the same video identity and attempts to keep the same playback position.
If an optimized file is unavailable, it tries the original.

The import merges entries into the published manifest and replaces only the
qualities included in the imported file.

## Quality and safeguards

| Output | Maximum landscape raster | Codec | Purpose |
| --- | --- | --- | --- |
| 360p | 640 × 360 | H.264/AAC | Fast mobile playback |
| 720p | 1280 × 720 | H.264/AAC | Default |
| 1080p | 1920 × 1080 | H.264/AAC | High-quality viewing |

Portrait orientation is preserved. The local FFmpeg worker caps output to
the Original; the website compressor may upscale dimensions when creating a
requested quality. All outputs are MP4; this is a selectable set of MP4
versions, not HLS adaptive streaming.

- Original files never move or overwrite.
- The local FFmpeg worker's legacy outputs stay in dedicated Drive folders.
  Migrated copies are copied to private R2, while their Drive files remain as
  rollback. New website compressed copies are written directly to R2.
- Temporary local video bytes are deleted after each completed conversion.
- Downloaded size, output codec, dimensions and uploaded size are validated.
- Existing conversions are discovered via Google Drive `appProperties`.
- Legacy paid Stream integration code remains gated off; this free workflow never calls it and does not activate provider billing.
- Originals continue to use Google Drive. R2 serves only published optimized
  renditions; the site never exposes R2 credentials in browser code.

The local FFmpeg tools need a real computer running FFmpeg and Google Drive
credentials. The R2 migration uses the bucket-scoped token stored in Netlify
and a stable connection; review the dry-run inventory before starting upload.

## Interrupted upload and batch recovery

Every local-browser original is indexed with a SHA-256 checksum in its Google Drive application metadata. If encoding fails after the original has uploaded, selecting the same raw file again safely resumes its missing quality copies instead of publishing a duplicate original. The checksum does not replace the original.

During a large backfill, a broken/unavailable source is reported and skipped so the remaining videos can still finish. The generated manifest is checkpointed after each completed resolution, and rerunning retries only missing versions.

A local browser HTTP connection may drop during a long conversion. Inspect the Drive folder and rerun; the local helper searches completed copies before scheduling work. The computer must remain awake and online.

## Migrate existing Drive copies to R2

Inventory the existing Drive derivatives. This dry run does not need R2
credentials or a site sign-in:

```sh
python web/tools/migrate_r2.py --oauth-client /path/to/desktop-client.json
```

The default is a dry run. To copy the 360p/720p/1080p objects and configure
browser uploads, run:

```sh
python web/tools/migrate_r2.py --oauth-client /path/to/desktop-client.json --upload
```

For `--upload`, the script prompts for the BailaCue administrator sign-in
locally (the password is not saved). The site checks the administrator and
returns short-lived R2 upload and verification URLs from `/api/r2/upload`. R2
credentials remain in Netlify; they are not needed on the computer. The script
verifies object sizes, writes `bailacue-r2-manifest.json`, and leaves all Drive
files unchanged. The website no longer offers a migration manifest import; the
existing library has already been migrated. New website uploads go directly to R2
and publish their playback mappings.

Configure the bucket CORS once in Cloudflare R2 to allow the BailaCue
production, develop, and Netlify deploy-preview origins to use `GET`, `HEAD`,
and `PUT` with the `Content-Type` header.

The Netlify variables are `BAILACUE_R2_ACCOUNT_ID`, `BAILACUE_R2_BUCKET`,
`BAILACUE_R2_ACCESS_KEY_ID` and `BAILACUE_R2_SECRET_ACCESS_KEY`. Use an R2
token scoped to this bucket with Object Read & Write. Do not put credentials
in browser config or source control.
