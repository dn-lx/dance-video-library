// Cloudflare R2 copies of the videos, at /api/r2/*.
// media: redirects to a 60-second download link for a copy listed in the published manifest.
// upload: gives a signed-in administrator 5-minute links to add a copy of a published original.
// The R2 keys stay on the server (BAILACUE_R2_* Netlify variables).
import { AwsClient } from 'aws4fetch';

const QUALITIES = new Set(['360p', '720p', '1080p']);
const json = (body, status) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const claims = token => {
  try { return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()); } catch { return {}; }
};
const encode = value => encodeURIComponent(value).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());

function storageFrom(env) {
  const account = env.BAILACUE_R2_ACCOUNT_ID || '';
  const bucket = env.BAILACUE_R2_BUCKET || '';
  const accessKeyId = env.BAILACUE_R2_ACCESS_KEY_ID || '';
  const secretAccessKey = env.BAILACUE_R2_SECRET_ACCESS_KEY || '';
  if (!/^[0-9a-f]{32}$/i.test(account) || !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket) || !accessKeyId || !secretAccessKey) return null;
  return { account, bucket, accessKeyId, secretAccessKey };
}

async function presign(storage, method, key, expires, contentType = '') {
  const url = new URL(`https://${storage.account}.r2.cloudflarestorage.com/${encode(storage.bucket)}/${key.split('/').map(encode).join('/')}`);
  url.searchParams.set('X-Amz-Expires', String(expires));
  const request = new Request(url, { method, ...(contentType ? { headers: { 'Content-Type': contentType } } : {}) });
  const signer = new AwsClient({ accessKeyId: storage.accessKeyId, secretAccessKey: storage.secretAccessKey, service: 's3', region: 'auto' });
  const signed = await signer.sign(request, { aws: { signQuery: true, allHeaders: Boolean(contentType) } });
  return signed.url.toString();
}

/** @param {{ api: (request: Request) => Promise<Response>, env?: Record<string, string|undefined> }} options
 *  api is BailaCue's own database API (neon-api.mjs), called in-process. */
export function createR2Handler({ api, env = process.env }) {
  async function rows(origin, query, bearer = '') {
    const response = await api(new Request(`${origin}/neon/rest/v1/${query}`, { headers: bearer ? { Authorization: bearer } : {} }));
    if (!response.ok) throw new Error('Database lookup failed.');
    return response.json();
  }
  const content = async (origin, key) =>
    (await rows(origin, `bailacue_web_content?select=payload&key=eq.${encodeURIComponent(key)}`))?.[0]?.payload || null;

  // The database checks the token signature; an admin can only be found with a valid one.
  async function isAdmin(origin, bearer) {
    if (!/^Bearer [A-Za-z0-9._~-]+$/.test(bearer)) return false;
    const { sub, role } = claims(bearer.slice(7));
    if (!sub || role !== 'authenticated') return false;
    const found = await rows(origin, `bailacue_web_admins?select=user_id&user_id=eq.${encodeURIComponent(sub)}`, bearer);
    return Array.isArray(found) && found.some(row => row.user_id === sub);
  }

  async function media(request, url, storage) {
    if (!['GET', 'HEAD'].includes(request.method) || url.searchParams.size !== 1) return json({ error: 'Not found.' }, 404);
    const key = url.searchParams.get('key') || '';
    if (!key || key.length > 1024) return json({ error: 'Not found.' }, 404);
    try {
      const manifest = await content(url.origin, 'optimized:manifest');
      const entry = manifest?.entries?.find(item => item?.renditions?.some(copy => copy?.r2Key === key));
      if (!entry || !/^drive:[A-Za-z0-9_-]{10,100}$/.test(entry.sourceId || '')) return json({ error: 'Not found.' }, 404);
      const location = await presign(storage, request.method, key, 60);
      return new Response(null, { status: 307, headers: { Location: location, 'Cache-Control': 'private, no-store' } });
    } catch { return json({ error: 'Could not prepare R2 playback.' }, 503); }
  }

  async function upload(request, url, storage) {
    if (request.method !== 'POST' || request.headers.get('content-type')?.split(';')[0] !== 'application/json') return json({ error: 'Method not allowed.' }, 405);
    const origin = request.headers.get('origin');
    if (origin && origin !== url.origin) return json({ error: 'Origin not allowed.' }, 403);
    try {
      if (!await isAdmin(url.origin, request.headers.get('authorization') || '')) return json({ error: 'An authorized BailaCue administrator is required.' }, 403);
    } catch { return json({ error: 'Administrator verification is unavailable.' }, 503); }
    const text = await request.text();
    if (text.length > 4096) return json({ error: 'Request is too large.' }, 413);
    let body;
    try { body = JSON.parse(text); } catch { return json({ error: 'Invalid request.' }, 400); }
    const videoId = body?.videoId;
    if (!/^drive:[A-Za-z0-9_-]{10,100}$/.test(videoId || '') || !QUALITIES.has(body?.quality) ||
        !Number.isSafeInteger(body?.size) || body.size < 1024 || body.size > 2 * 1024 * 1024 * 1024 ||
        typeof body?.filename !== 'string' || !/^[A-Za-z0-9_.()-]{1,190}\.mp4$/i.test(body.filename)) {
      return json({ error: 'Invalid video, quality, size, or MP4 filename.' }, 400);
    }
    try {
      const id = videoId.slice(6);
      const source = await content(url.origin, `drive:drive:${id}`);
      if (!source || source.provider !== 'drive' || source.id !== videoId || source.providerId !== id ||
          !['Salsa', 'Bachata'].includes(source.dance)) return json({ error: 'Select a published BailaCue original.' }, 404);
      const key = `v1/${source.dance.toLowerCase()}/${source.providerId}/${body.quality}/${body.filename}`;
      return json({ key, uploadUrl: await presign(storage, 'PUT', key, 300, 'video/mp4'), headUrl: await presign(storage, 'HEAD', key, 300) }, 201);
    } catch { return json({ error: 'Could not confirm the original video or prepare its R2 upload.' }, 503); }
  }

  return async request => {
    const url = new URL(request.url);
    const action = { '/api/r2/upload': upload, '/api/r2/media': media }[url.pathname];
    if (!action) return json({ error: 'Not found.' }, 404);
    const storage = storageFrom(env);
    return storage ? action(request, url, storage) : json({ error: 'R2 credentials are not configured.' }, 503);
  };
}
