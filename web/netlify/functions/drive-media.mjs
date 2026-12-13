// Netlify server function at /api/drive-video/<id>. player.mjs uses it to play Drive videos.
// It looks up which files are allowed, then lets drive-stream.mjs send them.
import catalogue from '../../catalogue.json' with { type: 'json' };
import publicConfig from '../../public-config.json' with { type: 'json' };
import { createMediaHandler } from '../../drive-stream.mjs';
import { asOptimizedFile, parseOptimizedManifest, renditions } from '../../optimized-delivery.mjs';

async function loadPublishedFile(id) {
  if (!publicConfig.apiUrl) return null;
  const key = encodeURIComponent(`drive:drive:${id}`);
  const response = await fetch(`${publicConfig.apiUrl}/rest/v1/bailacue_web_content?key=eq.${key}&select=payload`, {
    signal: AbortSignal.timeout(6000),
    cache: 'no-store',
  });
  if (!response.ok) return null;
  const data = await response.json();
  return Array.isArray(data) ? data[0]?.payload || null : null;
}

let manifestCache = null;
let manifestExpiresAt = 0;

// Is this id one of the smaller copies listed in the database?
async function loadOptimizedFile(id) {
  if (!publicConfig.apiUrl) return null;
  if (Date.now() > manifestExpiresAt) {
    // A short server-side cache limits database requests when Chrome seeks many
    // adjacent byte ranges. A failed refresh never grants new media access.
    manifestCache = null;
    manifestExpiresAt = Date.now() + 15000;
    const key = encodeURIComponent('optimized:manifest');
    try {
      const response = await fetch(`${publicConfig.apiUrl}/rest/v1/bailacue_web_content?key=eq.${key}&select=payload`, {
        signal: AbortSignal.timeout(6000), cache: 'no-store',
      });
      if (response.ok) {
        const data = await response.json();
        manifestCache = parseOptimizedManifest(data?.[0]?.payload);
        manifestExpiresAt = Date.now() + 45000;
      }
    } catch { /* Fail closed until the next refresh attempt. */ }
  }
  const item = manifestCache?.entries.find(entry => renditions(entry).some(variant => variant.driveId === id));
  const variant = item && renditions(item).find(variant => variant.driveId === id);
  return asOptimizedFile(item, variant);
}

export default createMediaHandler(catalogue, fetch, loadPublishedFile, loadOptimizedFile);
export const config = { path: '/api/drive-video/:fileId' };
