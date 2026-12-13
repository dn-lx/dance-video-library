import { cp, mkdir, readFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { installLogoAssets } from './logo-assets.mjs';
import { resolve, dirname } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const catalogue = JSON.parse(await readFile(resolve(root, 'catalogue.json'), 'utf8'));
const counts = { Salsa: 0, Bachata: 0 };
const ids = new Set();
if (catalogue.version !== 1 || catalogue.rootFolderId !== '1elTpDpgefwwlnrSEFc8vyREt3HUpDS8P') throw new Error('Unexpected catalogue or source.');
for (const v of catalogue.videos) {
  if (!(v.dance in counts) || v.provider !== 'drive' || !/^[A-Za-z0-9_-]{10,100}$/.test(v.providerId) || v.id !== `drive:${v.providerId}` || ids.has(v.id)) throw new Error('Invalid or duplicate video.');
  ids.add(v.id); counts[v.dance]++;
}
if (!counts.Salsa || !counts.Bachata) throw new Error('Both fixed collections must be present.');
const dist = resolve(root, 'dist');
await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
for (const name of ['index.html', 'app.js', 'app-markup.mjs', 'app-content.mjs', 'app-pages.mjs', 'app-player-view.mjs', 'install-guide.js', 'install-guide.css', 'admin.mjs', 'stream-admin.mjs', 'stream-delivery.mjs', 'optimized-delivery.mjs', 'core.mjs', 'studio-model.mjs', 'studio-ui.mjs', 'label-ui.mjs', 'html.mjs', 'browser-compressor.mjs', 'photos-picker.mjs', 'drive.mjs', 'player.mjs', 'player-controls.mjs', 'player-sources.mjs', 'media-worker.js', 'styles.css', 'studio.css', 'interface-library.css', 'interface-controls.css', 'interface-player.css', 'interface-player-wide.css', 'interface-player-details.css', 'interface-fullscreen.css', 'interface-fullscreen-controls.css', 'interface-studio.css', 'polish.css', 'manifest.webmanifest', 'catalogue.json', 'assets']) await cp(resolve(root, name), resolve(dist, name), { recursive: true });
await installLogoAssets(resolve(root, 'assets/bailacue-approved-icon-bundle.base64'), resolve(dist, 'assets'));
await mkdir(resolve(dist, 'vendor'), { recursive: true });
await cp(resolve(root, 'node_modules/mediabunny/dist/bundles/mediabunny.min.mjs'), resolve(dist, 'vendor/mediabunny.min.mjs'));
await cp(resolve(root, 'node_modules/mediabunny/LICENSE'), resolve(dist, 'vendor/mediabunny-LICENSE.txt'));
const { writeFile } = await import('node:fs/promises');
const configuredId = process.env.BAILACUE_GOOGLE_CLIENT_ID || '';
const publicDefaults = JSON.parse(await readFile(resolve(root, 'public-config.json'), 'utf8'));
if (configuredId && !/^[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(configuredId)) throw new Error('BAILACUE_GOOGLE_CLIENT_ID must be a public web client ID.');
// Each Netlify build talks to its own /neon; BAILACUE_API_URL overrides that.
const site = process.env.NETLIFY === 'true' && (process.env.CONTEXT === 'production' ? process.env.URL : process.env.DEPLOY_PRIME_URL);
const connection = { apiUrl: process.env.BAILACUE_API_URL || (site ? `${site}/neon` : publicDefaults.apiUrl) || '' };
await writeFile(resolve(dist, 'public-config.json'), JSON.stringify({ googleClientId: configuredId, ...connection }));
// Netlify functions import the source file and are bundled after this build, so they need this branch's address too.
if (process.env.NETLIFY === 'true') await writeFile(resolve(root, 'public-config.json'), `${JSON.stringify(connection, null, 2)}\n`);
console.log(`BailaCue web built: ${counts.Salsa} Salsa + ${counts.Bachata} Bachata videos. No credentials bundled.`);
