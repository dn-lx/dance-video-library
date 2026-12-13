// DanceVideoLibraryAdmin: the website's only door to the shared database (read, save, sign in).
// Used by app.js. It calls our own API at /neon/* (netlify/functions/neon.mjs).
// No key is used in the browser; Neon Row Level Security owns authorization.
const SESSION_KEY = 'bailacue:web:admin-session:v1';

export class DanceVideoLibraryAdmin {
  constructor() { this.url = ''; this.session = null; this.isAdmin = false; }

  configure(config = {}) {
    if (!/^https:\/\/[a-z0-9.-]+\.netlify\.app\/neon$/.test(config.apiUrl || '')) return false;
    this.url = config.apiUrl;
    return true;
  }

  get ready() { return !!this.url; }

  get isSignedIn() { return !!this.session; }

  /** @param {string} path @param {{method?:string,payload?:any,auth?:boolean,retry?:boolean,headers?:Record<string,string>}} [options] */
  // All requests go through here. If the login has expired, it renews it once and tries again.
  async call(path, { method = 'GET', payload, auth = false, retry = true, headers = {} } = {}) {
    if (!this.ready) throw new Error('BailaCue admin authentication has not been configured.');
    if (auth) await this.ensureSession();
    const response = await fetch(this.url + path, {
      method, cache: 'no-store',
      headers: {
        ...(auth ? { Authorization: `Bearer ${this.session.access_token}` } : {}),
        ...(payload === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...headers,
      },
      ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
    });
    if (response.status === 401 && auth && retry) {
      await this.refresh();
      return this.call(path, { method, payload, auth, headers, retry: false });
    }
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(String(data.msg || data.error_description || data.message || data.error || `Request failed (${response.status}).`).slice(0, 240));
    }
    return response.status === 204 || response.headers.get('content-length') === '0' ? null : response.json().catch(() => null);
  }

  store(session) {
    if (!session?.access_token || !session?.refresh_token) throw new Error('Invalid authentication response.');
    this.session = {
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      expires_at: Math.floor(Date.now() / 1000) + (Number(session.expires_in) || 3600),
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(this.session));
  }

  async refresh() {
    if (!this.session?.refresh_token) throw new Error('Please sign in again.');
    const response = await this.call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', payload: { refresh_token: this.session.refresh_token } });
    this.store(response);
  }

  async ensureSession() {
    if (!this.session) throw new Error('Sign-in is required.');
    if (this.session.expires_at <= Math.floor(Date.now() / 1000) + 60) await this.refresh();
  }

  // Being signed in is not enough: the user must also be listed in the admins table.
  async checkAdmin() {
    const user = await this.call('/auth/v1/user', { auth: true });
    const rows = await this.call(`/rest/v1/bailacue_web_admins?select=user_id&user_id=eq.${encodeURIComponent(user.id)}`, { auth: true });
    this.isAdmin = Array.isArray(rows) && rows.some(row => row.user_id === user.id);
    return this.isAdmin;
  }

  async restore() {
    if (!this.ready) return false;
    try {
      const value = localStorage.getItem(SESSION_KEY);
      if (!value) return false;
      this.session = JSON.parse(value);
      await this.checkAdmin();
    } catch { this.clear(); }
    return this.isAdmin;
  }

  async signIn(email, password) {
    const session = await this.call('/auth/v1/token?grant_type=password', { method: 'POST', payload: { email, password } });
    this.store(session);
    try { await this.checkAdmin(); } catch (error) { this.clear(); throw error; }
    return this.isAdmin;
  }

  clear() { this.session = null; this.isAdmin = false; localStorage.removeItem(SESSION_KEY); }

  async signOut() {
    if (this.session) await this.call('/auth/v1/logout', { method: 'POST', auth: true, payload: { refresh_token: this.session.refresh_token } }).catch(() => {});
    this.clear();
  }

  async readContent(key = '') {
    if (!this.ready) return [];
    const query = new URLSearchParams({ select: 'key,payload', order: 'key.asc' });
    if (key) query.set('key', 'eq.' + key);
    const rows = await this.call('/rest/v1/bailacue_web_content?' + query);
    return Array.isArray(rows) ? rows : [];
  }

  async put(key, payload) {
    if (!this.isAdmin) throw new Error('Only the BailaCue administrator can publish changes.');
    await this.call('/rest/v1/bailacue_web_content?on_conflict=key', {
      method: 'POST', auth: true, payload: [{ key, payload }],
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    });
  }

  async presignR2Upload(video, quality, filename, size, signal) {
    if (!this.isAdmin || !this.session?.access_token) throw new Error('Only the BailaCue administrator can upload videos.');
    await this.ensureSession();
    const response = await fetch(new URL('/api/r2/upload', this.url).href, {
      method: 'POST', cache: 'no-store', signal,
      headers: { Authorization: `Bearer ${this.session.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ videoId: video.id, quality, filename, size }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || typeof data.uploadUrl !== 'string' || typeof data.key !== 'string') {
      throw new Error(String(data.error || 'R2 could not prepare the upload.'));
    }
    return data;
  }

  /** Public, bounded metadata edits. No account or session is needed. */
  // Works without signing in. A database function checks the values and merges only the changed fields.
  async patchMetadata(videoId, patch) {
    return this.call('/rest/v1/rpc/bailacue_patch_web_metadata', {
      method: 'POST', payload: { p_video_id: videoId, p_patch: patch },
    });
  }

  async addSharedLabel(name, type, dance) {
    return this.call('/rest/v1/rpc/bailacue_add_web_label', {
      method: 'POST', payload: { p_name: name, p_type: type, p_dance: dance },
    });
  }

  async remove(key) {
    if (!this.isAdmin) throw new Error('Only the BailaCue administrator can remove content.');
    await this.call(`/rest/v1/bailacue_web_content?key=eq.${encodeURIComponent(key)}`, { method: 'DELETE', auth: true, headers: { Prefer: 'return=minimal' } });
  }
}
