// Where the player gets its media: optimized copies (R2 or Drive) and YouTube's player script.
// Used by player.mjs and player-controls.mjs.
import { renditions } from './optimized-delivery.mjs';
// A smaller copy lives either in Cloudflare R2 (served through /api/r2/media) or in Google Drive.
export function renditionUrl(copy) {
  return copy?.r2Key
    ? `/api/r2/media?key=${encodeURIComponent(copy.r2Key)}`
    : `/api/drive-video/${copy?.driveId || ''}`;
}
export function renditionIdentity(copy) { return copy?.r2Key || copy?.driveId || ''; }
export function preferredPlaybackRendition(entry, excluded = []) {
  const copies = renditions(entry);
  return ['720p', '1080p', '360p'].map(quality => copies.find(copy => copy.quality === quality && !excluded.includes(renditionIdentity(copy)))).find(Boolean) || null;
}
let youtubePromise;
// YouTube's player script is loaded only when a YouTube video is first opened.
export function loadYoutube() {
  if ((/** @type {any} */ (window)).YT?.Player) return Promise.resolve();
  if (!youtubePromise) youtubePromise = new Promise((resolve, reject) => {
    const fail = () => { clearTimeout(timeout); youtubePromise = null; reject(new Error('YouTube controls could not load. Open the original video.')); };
    const timeout = setTimeout(fail, 15000);
    const w = /** @type {any} */ (window); w.onYouTubeIframeAPIReady = () => { clearTimeout(timeout); resolve(undefined); };
    const script = document.createElement('script'); script.src = 'https://www.youtube.com/iframe_api'; script.async = true; script.onerror = fail; document.head.append(script);
  });
  return youtubePromise;
}
