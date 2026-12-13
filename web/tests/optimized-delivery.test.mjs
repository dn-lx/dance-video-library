import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  OPTIMIZED_ROOT, OPTIMIZED_FOLDERS, COMPRESSED_FOLDERS, OPTIMIZED_PRESET, LEGACY_PRESET, chooseRendition, renditions,
  parseOptimizedManifest, optimizedForSource, asOptimizedFile,
} from '../optimized-delivery.mjs';
import { createMediaHandler } from '../drive-stream.mjs';

const source = { id: 'drive:publicDriveVideo123', providerId: 'publicDriveVideo123', provider: 'drive', dance: 'Salsa', folderId: '1lVR5Pc-6SupJOfLIhcRE-oo69FUDM5Sm', size: 10000, filename: '0001.mp4' };
test('security policy permits R2 playback and uploads', () => {
  const config = readFileSync(new URL('../../netlify.toml', import.meta.url), 'utf8');
  const storage = 'https://7d7dc8bd5da2737d187763562266ae37.r2.cloudflarestorage.com';
  const connect = config.match(/connect-src ([^;]+);/)?.[1].split(' ');
  const media = config.match(/media-src ([^;]+);/)?.[1].split(' ');
  assert.ok(connect?.includes(storage));
  assert.ok(media?.includes(storage));
});
const copy = { sourceId: source.id, driveId: 'derivedDriveVideo123', dance: 'Salsa', folderId: OPTIMIZED_FOLDERS.Salsa, filename: '0001-publicDriv.mp4', size: 2048 };
const manifest = { version: 1, rootFolderId: OPTIMIZED_ROOT, preset: LEGACY_PRESET, entries: [copy] };

test('validated free Drive manifest preserves stable original IDs', () => {
  const value = parseOptimizedManifest(manifest);
  assert.deepEqual(value?.entries, [copy]);
  assert.equal(optimizedForSource(value, source.id)?.driveId, copy.driveId);
  assert.deepEqual(asOptimizedFile(copy), {
    id: 'drive:derivedDriveVideo123',
    provider: 'drive', providerId: 'derivedDriveVideo123', dance: 'Salsa',
    folderId: copy.folderId, filename: copy.filename, size: copy.size,
    sourceId: source.id, optimizedPreset: LEGACY_PRESET,
  });
});

test('manifest rejects unapproved derived folders, duplicate mappings and malformed IDs', () => {
  const bad = [
    { ...manifest, rootFolderId: 'untrustedFolder' },
    { ...manifest, preset: 'arbitrary' },
    { ...manifest, entries: [copy, copy] },
    { ...manifest, entries: [{ ...copy, driveId: 'https://evil.test/video' }] },
    { ...manifest, entries: [{ ...copy, folderId: 'someOtherFolder' }] },
    { ...manifest, entries: [{ ...copy, dance: 'Bachata' }] },
    { ...manifest, entries: [{ ...copy, size: 0 }] },
    { ...manifest, entries: [{ ...copy, filename: '0001.mkv' }] },
  ];
  for (const candidate of bad) assert.equal(parseOptimizedManifest(candidate), null);
});

test('verified derived MP4 is playable through bounded Drive ranges', async () => {
  const calls = [];
  const catalogue = { rootFolderId: '1elTpDpgefwwlnrSEFc8vyREt3HUpDS8P', videos: [source] };
  const handler = createMediaHandler(catalogue, async (url, options) => {
    calls.push({ url: new URL(url), options });
    return new Response(new Uint8Array(8), {
      status: 206,
      headers: { 'Content-Type': 'video/mp4', 'Content-Range': 'bytes 0-7/2048' },
    });
  }, async () => null, async id => id === copy.driveId ? asOptimizedFile(copy) : null);
  const response = await handler(new Request('https://baila.test/api/drive-video/' + copy.driveId, { headers: { Range: 'bytes=0-7' } }));
  assert.equal(response.status, 206);
  assert.equal((await response.arrayBuffer()).byteLength, 8);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url.searchParams.get('id'), copy.driveId);
  assert.equal(calls[0].options.headers.Range, 'bytes=0-7');
});

test('unknown or mismatched source ID does not authorize arbitrary Drive proxy', async () => {
  const catalogue = { rootFolderId: '1elTpDpgefwwlnrSEFc8vyREt3HUpDS8P', videos: [source] };
  let upstreamCalled = false;
  const handler = createMediaHandler(catalogue, async () => { upstreamCalled = true; throw new Error('never'); },
    async () => null,
    async () => ({ ...asOptimizedFile(copy), sourceId: 'drive:notCataloguedOriginal123' }));
  const response = await handler(new Request('https://baila.test/api/drive-video/' + copy.driveId, { headers: { Range: 'bytes=0-7' } }));
  assert.equal(response.status, 404);
  assert.equal(upstreamCalled, false);
});

const modern = {
  version: 2, rootFolderId: OPTIMIZED_ROOT, preset: OPTIMIZED_PRESET,
  entries: [{ sourceId: source.id, dance: 'Salsa', renditions: [
    { ...copy, quality: '360p', driveId: 'derivedDriveLow123', filename: '0001-360p.mp4' },
    { ...copy, quality: '720p', driveId: 'derivedDriveVideo123', filename: '0001-720p.mp4' },
    { ...copy, quality: '1080p', driveId: 'derivedDriveHigh123', filename: '0001-1080p.mp4' },
  ].map(({ quality, driveId, folderId, filename, size }) => ({ quality, driveId, folderId, filename, size })) }],
};
test('modern manifest recognizes all three qualities and selects 720p by default', () => {
  const verified = parseOptimizedManifest(modern);
  const entry = optimizedForSource(verified, source.id);
  assert.equal(renditions(entry).length, 3);
  assert.equal(chooseRendition(entry).quality, '720p');
  assert.equal(chooseRendition(entry, '360p').quality, '360p');
  assert.equal(chooseRendition(entry, '1080p').quality, '1080p');
  assert.equal(asOptimizedFile(entry, chooseRendition(entry, '360p')).providerId, 'derivedDriveLow123');
});
test('migrated renditions retain verified R2 and Drive identities and reject mismatched R2 paths', () => {
  const updated = structuredClone(modern);
  const item = updated.entries[0].renditions[1];
  item.r2Key = `v1/salsa/${source.providerId}/720p/${item.filename}`;
  const parsed = chooseRendition(parseOptimizedManifest(updated).entries[0]);
  assert.equal(parsed.r2Key, item.r2Key);
  assert.equal(parsed.driveId, item.driveId);
  item.r2Key = `v1/bachata/${source.providerId}/720p/${item.filename}`;
  assert.equal(parseOptimizedManifest(updated), null);
});
test('modern manifest rejects repeated qualities and source mapping to another folder', () => {
  const duplicate = structuredClone(modern);
  duplicate.entries[0].renditions.push({ ...duplicate.entries[0].renditions[0], driveId: 'duplicatedMedia0001' });
  assert.equal(parseOptimizedManifest(duplicate), null);
  const invalid = structuredClone(modern);
  invalid.entries[0].renditions[1].folderId = 'wrongPrivateFolder';
  assert.equal(parseOptimizedManifest(invalid), null);
});

test('browser copies can coexist with legacy-folder renditions and play only for their own dance', async () => {
  const updated = structuredClone(modern);
  const low = updated.entries[0].renditions[0];
  low.folderId = COMPRESSED_FOLDERS.Salsa;
  const entry = parseOptimizedManifest(updated).entries[0];
  assert.equal(chooseRendition(entry, '720p').folderId, OPTIMIZED_FOLDERS.Salsa);
  const derived = asOptimizedFile(entry, chooseRendition(entry, '360p'));
  const catalogue = { rootFolderId: '1elTpDpgefwwlnrSEFc8vyREt3HUpDS8P', videos: [source] };
  const handler = createMediaHandler(catalogue, async () => { throw new Error('HEAD should not fetch'); },
    async () => null, async () => derived);
  const response = await handler(new Request('https://baila.test/api/drive-video/' + low.driveId, { method: 'HEAD' }));
  assert.equal(response.status, 200);
  low.folderId = COMPRESSED_FOLDERS.Bachata;
  assert.equal(parseOptimizedManifest(updated), null);
});

test('missing 720p defaults to the original and an available lower resolution remains selectable', () => {
  const entry = { ...modern.entries[0], renditions: [modern.entries[0].renditions[0]] };
  assert.equal(chooseRendition(entry), null);
  assert.equal(chooseRendition(entry, '1080p'), null);
  assert.equal(chooseRendition(entry, 'original'), null);
  assert.equal(chooseRendition(entry, '360p').driveId, 'derivedDriveLow123');
});
