// BailaCue's own API at /neon/*: sign-in (/auth/v1/*) and database reads and writes (/rest/v1/*).
// Sign-in is Neon Auth and the data is in Neon; Row Level Security owns authorization.
const AUTH = process.env.NEON_AUTH_URL; // Netlify variable, per branch
const DATA = process.env.NEXT_PUBLIC_NEON_DATA_API_URL; // Netlify variable, per branch

const json = (value, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } });
const fail = (status, message) => json({ message }, status);
const claims = token => {
  try { return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()); } catch { return {}; }
};
// The browser keeps the Neon session cookie as its "refresh token".
const cookieFrom = token => Buffer.from(String(token || ''), 'base64url').toString()
  .split('; ').filter(part => /^__Secure-neon-auth\.[\w.-]+=[^;,\s]+$/.test(part)).join('; ');

export function createNeonApi({ fetcher = fetch } = {}) {
  let anonymous = { token: '', expires: 0 };

  // Neon needs a token even for visitors. Fetch one and reuse it while it is valid.
  async function anonymousToken() {
    if (Date.now() < anonymous.expires) return anonymous.token;
    const response = await fetcher(`${AUTH}/token/anonymous`, { cache: 'no-store' });
    const token = response.ok ? (await response.json())?.token : null;
    if (!token) throw new Error('No anonymous token.');
    anonymous = { token, expires: (Number(claims(token).exp) || 0) * 1000 - 60000 };
    return token;
  }

  // Builds the session the app stores. The Neon cookie is carried inside "refresh_token".
  async function session(cookie) {
    const response = await fetcher(`${AUTH}/token`, { headers: { cookie }, cache: 'no-store' });
    const token = response.ok ? (await response.json())?.token : null;
    if (!token) return fail(401, 'Please sign in again.');
    return json({
      access_token: token,
      refresh_token: Buffer.from(cookie).toString('base64url'),
      expires_in: Math.max(60, (Number(claims(token).exp) || 0) - Math.floor(Date.now() / 1000)),
    });
  }

  // Sign in, renew, "who am I" and sign out, on Neon Auth.
  async function auth(request, url, path) {
    const body = request.method === 'POST' ? await request.json().catch(() => ({})) : {};
    const origin = request.headers.get('origin') || url.origin;
    if (path === '/auth/v1/token' && url.searchParams.get('grant_type') === 'password') {
      const response = await fetcher(`${AUTH}/sign-in/email`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', origin },
        body: JSON.stringify({ email: body.email, password: body.password }),
      });
      if (!response.ok) return fail(400, (await response.json().catch(() => ({}))).message || 'Sign-in failed.');
      const cookie = response.headers.getSetCookie().map(value => value.split(';')[0]).join('; ');
      return session(cookie);
    }
    if (path === '/auth/v1/token' && url.searchParams.get('grant_type') === 'refresh_token') {
      const cookie = cookieFrom(body.refresh_token);
      return cookie ? session(cookie) : fail(401, 'Please sign in again.');
    }
    if (path === '/auth/v1/user') {
      const bearer = request.headers.get('authorization') || '';
      // The Data API checks the token signature; only then is its subject trusted.
      const check = await fetcher(`${DATA}/bailacue_web_admins?select=user_id`, { headers: { Authorization: bearer }, cache: 'no-store' });
      const claim = claims(bearer.slice(7));
      return check.ok && claim.sub && claim.role === 'authenticated' ? json({ id: claim.sub }) : fail(401, 'Please sign in again.');
    }
    if (path === '/auth/v1/logout') {
      const cookie = cookieFrom(body.refresh_token);
      if (cookie) await fetcher(`${AUTH}/sign-out`, { method: 'POST', headers: { cookie, origin, 'Content-Type': 'application/json' }, body: '{}' });
      return new Response(null, { status: 204 });
    }
    return fail(404, 'Unknown sign-in action.');
  }

  // Database reads and writes. Only BailaCue tables and functions may pass through.
  async function rest(request, url, path) {
    const headers = new Headers({ Authorization: request.headers.get('authorization') || `Bearer ${await anonymousToken()}` });
    for (const name of ['content-type', 'prefer', 'accept']) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }
    const response = await fetcher(DATA + path.slice('/rest/v1'.length) + url.search, {
      method: request.method, headers, cache: 'no-store',
      body: ['GET', 'HEAD'].includes(request.method) ? undefined : await request.text(),
    });
    const out = new Headers({ 'Cache-Control': 'no-store' });
    const type = response.headers.get('content-type');
    if (type) out.set('Content-Type', type);
    const empty = [204, 205, 304].includes(response.status);
    return new Response(empty ? null : await response.arrayBuffer(), { status: response.status, headers: out });
  }

  return async request => {
    const url = new URL(request.url);
    const path = url.pathname.replace(/^\/neon(?=\/)/, '');
    try {
      if (path.startsWith('/auth/v1/')) return await auth(request, url, path);
      if (/^\/rest\/v1\/(?:rpc\/)?bailacue_\w+$/.test(path)) return await rest(request, url, path);
    } catch {
      return fail(503, 'The BailaCue database is temporarily unavailable.');
    }
    return fail(404, 'Not found.');
  };
}
