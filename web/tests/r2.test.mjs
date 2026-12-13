import test from 'node:test';
import assert from 'node:assert/strict';
import { createR2Handler } from '../r2-api.mjs';

const env = { BAILACUE_R2_ACCOUNT_ID: 'a'.repeat(32), BAILACUE_R2_BUCKET: 'videos', BAILACUE_R2_ACCESS_KEY_ID: 'test-id', BAILACUE_R2_SECRET_ACCESS_KEY: 'test-secret' };
const videoId = 'drive:' + 'A'.repeat(20);
const key = `v1/salsa/${'A'.repeat(20)}/720p/clip.mp4`;
const token = claims => `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s`;
const admin = token({ sub: 'owner', role: 'authenticated' });

const api = async request => {
  const url = decodeURIComponent(request.url);
  if (url.includes('bailacue_web_admins')) return Response.json(request.headers.get('authorization') === `Bearer ${admin}` ? [{ user_id: 'owner' }] : []);
  if (url.includes('optimized:manifest')) return Response.json([{ payload: { entries: [{ sourceId: videoId, renditions: [{ r2Key: key }] }] } }]);
  return Response.json([{ payload: { id: videoId, provider: 'drive', providerId: videoId.slice(6), dance: 'Salsa' } }]);
};
const handler = createR2Handler({ api, env });
const media = value => handler(new Request(`https://site.test/api/r2/media?key=${encodeURIComponent(value)}`));
const upload = (bearer, headers = {}) => handler(new Request('https://site.test/api/r2/upload', {
  method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bearer}`, ...headers },
  body: JSON.stringify({ videoId, quality: '720p', filename: 'clip.mp4', size: 5000 }),
}));

test('plays only copies listed in the manifest, through a short signed link', async () => {
  const found = await media(key);
  assert.equal(found.status, 307);
  const location = new URL(found.headers.get('location'));
  assert.equal(location.hostname, `${'a'.repeat(32)}.r2.cloudflarestorage.com`);
  assert.equal(location.searchParams.get('X-Amz-Expires'), '60');
  assert.equal((await media('v1/salsa/other.mp4')).status, 404);
});

test('only an administrator on this site gets upload links', async () => {
  const made = await upload(admin);
  assert.equal(made.status, 201);
  assert.equal((await made.json()).key, key);
  assert.equal((await upload(token({ sub: 'someone', role: 'authenticated' }))).status, 403);
  assert.equal((await upload(token({ sub: 'owner', role: 'anonymous' }))).status, 403);
  assert.equal((await upload(admin, { Origin: 'https://elsewhere.test' })).status, 403);
});

test('says so when the R2 keys are missing', async () => {
  const off = createR2Handler({ api, env: {} });
  assert.equal((await off(new Request('https://site.test/api/r2/media?key=x'))).status, 503);
});
