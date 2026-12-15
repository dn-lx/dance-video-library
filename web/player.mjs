// The website's video player (StudioPlayer): Drive files and YouTube, with speed, mirror,
// volume, quality choice and full screen. Used by app.js.
import { embedUrl } from './core.mjs';
import { PlayerControls, mediaIcon } from './player-controls.mjs';
import { loadYoutube, preferredPlaybackRendition, renditionUrl } from './player-sources.mjs';
export { renditionUrl, renditionIdentity, preferredPlaybackRendition } from './player-sources.mjs';
export class StudioPlayer extends PlayerControls {
  constructor({ token, allowedFile, optimizedFor = _video => null, onEnded = _video => {}, toast }) {
    super();
    this.token = token; this.allowedFile = allowedFile; this.optimizedFor = optimizedFor; this.onEnded = onEnded; this.toast = toast;
    this.frame = /** @type {HTMLElement} */ (document.querySelector('#video-frame')); this.videoShell = /** @type {HTMLElement} */ (document.querySelector('#video-only-shell')); this.controls = document.querySelector('#media-controls'); this.stage = document.querySelector('#full-stage');
    this.media = null; this.video = null; this.youtube = null; this.generation = 0; this.timer = null; this.kind = 'preview';
    this.lastLocalUrl = ''; this.lastAutoPlay = false; this.slowTimer = null;
    this.retryButton = /** @type {HTMLButtonElement} */ (document.querySelector('#retry-playback'));
    this.retryButton.onclick = () => { if (this.video) this.open(this.video, this.lastLocalUrl || '', this.lastAutoPlay || false); };
    this.fullscreenControls = /** @type {HTMLElement} */ (document.querySelector('#fullscreen-controls'));
    this.fsPlay = /** @type {HTMLButtonElement} */ (document.querySelector('#fs-play'));
    this.fsBack = /** @type {HTMLButtonElement} */ (document.querySelector('#fs-back'));
    this.fsForward = /** @type {HTMLButtonElement} */ (document.querySelector('#fs-forward'));
    this.fsSeek = /** @type {HTMLInputElement} */ (document.querySelector('#fs-seek'));
    this.fsTime = document.querySelector('#fs-time');
    this.fsMute = /** @type {HTMLButtonElement} */ (document.querySelector('#fs-mute'));
    this.fsVolume = /** @type {HTMLInputElement} */ (document.querySelector('#fs-volume'));
    this.fsSpeed = /** @type {HTMLSelectElement} */ (document.querySelector('#fs-speed'));
    this.fsQuality = /** @type {HTMLSelectElement} */ (document.querySelector('#fs-quality'));
    this.playbackQuality = '';
    this.fsVolumeDown = /** @type {HTMLButtonElement} */ (document.querySelector('#fs-volume-down'));
    this.fsVolumeUp = /** @type {HTMLButtonElement} */ (document.querySelector('#fs-volume-up'));
    this.fsMirror = /** @type {HTMLButtonElement} */ (document.querySelector('#fs-mirror'));
    this.fsExit = /** @type {HTMLButtonElement} */ (document.querySelector('#fs-exit'));
    this.fsScrubbing = false;
    this.controls.innerHTML = `
      <div class="timeline"><input type="range" id="media-seek" aria-label="Video position" min="0" max="1000" step="1" value="0" aria-valuetext="0:00 of 0:00"><span id="media-time">0:00 / 0:00</span></div>
      <div class="transport" role="group" aria-label="Playback controls">
        <button type="button" id="media-back" class="media-icon media-skip" aria-label="Back 5 seconds" title="Back 5 seconds">${mediaIcon('back')}</button>
        <button type="button" id="media-play" class="media-icon media-play" aria-label="Play video" title="Play video">${mediaIcon('play')}</button>
        <button type="button" id="media-forward" class="media-icon media-skip" aria-label="Forward 5 seconds" title="Forward 5 seconds">${mediaIcon('forward')}</button>
      </div>
      <div class="player-utilities">
        <div class="volume-control" role="group" aria-label="Volume controls">
          <button type="button" id="media-mute" class="media-icon" aria-label="Mute" title="Mute">${mediaIcon('volume')}</button>
          <button type="button" id="media-volume-down" class="volume-step" aria-label="Decrease volume" title="Volume down">−</button>
          <input type="range" id="media-volume" aria-label="Adjust volume" min="0" max="100" step="1" value="100">
          <button type="button" id="media-volume-up" class="volume-step" aria-label="Increase volume" title="Volume up">+</button>
          <output id="media-volume-value" class="volume-value" aria-live="off">100%</output>
        </div>
        <label class="speed-label" for="media-quality"><span class="speed-caption">Quality</span><select id="media-quality" aria-label="Video quality"><option value="360p">360p</option><option value="720p">720p</option><option value="1080p">1080p</option><option value="original">Original</option></select></label><label class="speed-label" for="media-speed"><span class="speed-caption">Speed</span><select id="media-speed" aria-label="Playback speed"><option value="0.25">0.25×</option><option value="0.5">0.5×</option><option value="0.75">0.75×</option><option value="1" selected>1×</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="2">2×</option></select></label>
        <div class="media-display-actions"><button type="button" class="media-icon" id="media-mirror" aria-label="Mirror video" aria-pressed="false" title="Mirror video">${mediaIcon('mirror')}</button><button type="button" id="fullscreen-button" class="media-icon" aria-label="Fullscreen video" title="Fullscreen video" hidden>${mediaIcon('expand')}</button></div>
      </div>`;
    this.fullscreenButton = /** @type {HTMLButtonElement} */ (document.querySelector('#fullscreen-button'));
    this.fullscreenButton.innerHTML = mediaIcon('expand');
    this.updateFullscreen();
    document.addEventListener('fullscreenchange', () => this.updateFullscreen());
    this.fsPlay.innerHTML = mediaIcon('play');
    this.fsBack.innerHTML = mediaIcon('back');
    this.fsForward.innerHTML = mediaIcon('forward');
    this.fsMute.innerHTML = mediaIcon('volume');
    this.fsMirror.innerHTML = mediaIcon('mirror');
    this.fsExit.innerHTML = mediaIcon('shrink');
    this.fsPlay.onclick = () => { this.playPause(); this.updateFullscreenControls(); };
    this.fsBack.onclick = () => { this.seek(this.current() - 5); this.tick(); };
    this.fsForward.onclick = () => { this.seek(this.current() + 5); this.tick(); };
    this.fsSeek.addEventListener('pointerdown', () => { this.fsScrubbing = true; });
    this.fsSeek.oninput = () => { this.seek(Number(this.fsSeek.value) / 1000 * this.duration()); this.tick(); };
    this.fsSeek.onchange = () => { this.fsScrubbing = false; this.tick(); };
    this.fsSeek.addEventListener('pointerup', () => { this.fsScrubbing = false; this.tick(); });
    this.fsSeek.addEventListener('pointercancel', () => { this.fsScrubbing = false; });
    this.fsMute.onclick = () => this.toggleMute();
    this.fsVolume.oninput = () => this.setVolume(Number(this.fsVolume.value));
    this.fsVolumeDown.onclick = () => this.setVolume(Number(this.fsVolume.value) - 10);
    this.fsVolumeUp.onclick = () => this.setVolume(Number(this.fsVolume.value) + 10);
    this.fsSpeed.onchange = () => this.setSpeed(Number(this.fsSpeed.value));
    this.fsQuality.onchange = () => this.changeQuality(this.fsQuality.value);
    this.fsMirror.onclick = () => this.toggleMirror();
    this.fsExit.onclick = () => this.fullscreen();
    this.$('#media-play').onclick = () => this.playPause();
    this.$('#media-back').onclick = () => this.seek(this.current() - 5);
    this.$('#media-forward').onclick = () => this.seek(this.current() + 5);
    this.$('#media-seek').oninput = e => this.seek(Number(e.target.value) / 1000 * this.duration());
    this.$('#media-speed').onchange = e => this.setSpeed(Number(e.target.value));
    this.$('#media-quality').onchange = e => this.changeQuality(e.target.value);
    this.$('#media-volume').oninput = e => this.setVolume(Number(e.target.value));
    this.$('#media-volume-down').onclick = () => this.setVolume(Number(this.$('#media-volume').value) - 10);
    this.$('#media-volume-up').onclick = () => this.setVolume(Number(this.$('#media-volume').value) + 10);
    this.$('#media-mute').onclick = () => this.toggleMute();
    this.$('#media-mirror').onclick = () => this.toggleMirror();
    this.fullscreenButton.addEventListener('click', () => this.fullscreen());
    /* The player fills the browser viewport, not the device screen, so Close and Escape remain available. */
    document.addEventListener('keydown', event => {
      const target = event.target instanceof Element ? event.target : null;
      const editing = target?.closest('input,select,textarea,[contenteditable=true]');
      const activatingButton = target?.closest('button') && [' ', 'Enter'].includes(event.key);
      if (!document.querySelector('#player')?.matches('[open]') || event.ctrlKey || event.metaKey || event.altKey || editing || activatingButton) return;
      if ([' ', 'k', 'ArrowLeft', 'ArrowRight', 'f'].includes(event.key)) event.preventDefault();
      if (event.key === ' ' || event.key === 'k') this.playPause();
      if (event.key === 'ArrowLeft') this.seek(this.current() - 5);
      if (event.key === 'ArrowRight') this.seek(this.current() + 5);
      if (event.key === 'f') this.fullscreen();
    });
    navigator.serviceWorker?.addEventListener('message', event => {
      if (event.data?.type !== 'BAILACUE_MEDIA_TOKEN' || !event.ports?.[0]) return;
      event.ports[0].postMessage({ token: this.allowedFile(event.data.fileId) ? this.token() : '' });
    });
  }
  posterFor(video) {
    if (video.provider === 'drive' && /^[A-Za-z0-9_-]{10,100}$/.test(video.providerId || '')) {
      return `https://drive.google.com/thumbnail?id=${encodeURIComponent(video.providerId)}&sz=w1280`;
    }
    if (video.provider === 'youtube' && /^[A-Za-z0-9_-]{11}$/.test(video.providerId || '')) {
      return `https://i.ytimg.com/vi/${video.providerId}/hqdefault.jpg`;
    }
    return null;
  }
  dismissLoading() {
    clearTimeout(this.slowTimer);
    this.frame.dataset.starting = 'false';
    this.retryButton.hidden = true;
  }
  scheduleSlowNotice(generation) {
    clearTimeout(this.slowTimer);
    this.slowTimer = setTimeout(() => {
      if (generation !== this.generation || this.frame.getAttribute('aria-busy') !== 'true') return;
      this.retryButton.hidden = false;
      this.status('This video is taking longer than expected. You can retry without leaving the page.');
    }, 6000);
  }
  // Picks where to play from: a smaller copy, your own Google connection, or our server.
  // "generation" lets late events from a previously opened video be ignored.
  async open(video, localUrl = '', autoPlay = false) {
    this.stop(); const generation = this.generation; this.video = video; this.autoStartPending = autoPlay;
    this.lastLocalUrl = localUrl; this.lastAutoPlay = autoPlay; this.failedOptimizedIds = [];
    const poster = this.posterFor(video);
    this.frame.style.backgroundImage = poster ? `url(${JSON.stringify(poster)})` : '';
    this.frame.dataset.starting = 'true';
    this.retryButton.hidden = true;
    this.$('#media-volume').value = '100'; this.$('#media-time').textContent = '0:00 / 0:00'; this.updatePlay(false); this.updateVolume(); this.$('#media-seek').value = '0';
    this.$('#media-speed').value = '1'; this.$('#media-mirror').setAttribute('aria-pressed', 'false'); this.fsMirror.setAttribute('aria-pressed','false');
    this.controls.classList.remove('preview-mode');
    const optimizedCopy = !localUrl && video.provider === 'drive'
      ? preferredPlaybackRendition(this.optimizedFor(video)) : null;
    this.playbackQuality = optimizedCopy?.quality || '';
    this.updateQualityControls(video);
    this.hideFullscreenControls();
    this.frame.classList.remove('portrait-video');
    this.frame.setAttribute('aria-busy', 'true'); this.setAvailable(false);
    this.controls.setAttribute('data-preview-label', 'Loading playback…');
    this.status('Loading playback…');
    this.scheduleSlowNotice(generation);
    if (localUrl || video.provider === 'drive') {
      try {
        if (!localUrl && !optimizedCopy && this.token()) {
          if (!('serviceWorker' in navigator)) throw new Error('This browser does not support connected streaming. Use Drive preview.');
          await navigator.serviceWorker.register('/media-worker.js', { scope: '/' }); await navigator.serviceWorker.ready;
          if (!navigator.serviceWorker.controller) await new Promise((resolve, reject) => { const timeout = setTimeout(() => reject(new Error('Reload once to enable connected streaming.')), 5000); navigator.serviceWorker.addEventListener('controllerchange', () => { clearTimeout(timeout); resolve(undefined); }, { once: true }); });
        }
        if (generation !== this.generation) return;
        const media = document.createElement('video'); media.controls = false; media.playsInline = true; media.preload = 'auto';
        media.src = localUrl || (optimizedCopy
          ? renditionUrl(optimizedCopy)
          : (this.token() ? `/drive-media/${video.providerId}` : `/api/drive-video/${video.providerId}`));
        media.setAttribute('aria-label', `${video.title} video`);
        this.media = media; this.kind = 'native'; this.frame.replaceChildren(media); this.updateFullscreen();
        const loading = setTimeout(() => {
          if (generation !== this.generation || media !== this.media || media.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) return;
          this.frame.setAttribute('aria-busy', 'false');
          this.retryButton.hidden = false;
          this.status('This video has not become playable. Try Retry video or select another video.');
        }, 18000); this.loadingTimer = loading;
        media.addEventListener('loadedmetadata', () => {
          if (generation !== this.generation || media !== this.media) return;
          if (!media.videoWidth || !media.videoHeight) {
            clearTimeout(loading);
            clearTimeout(this.slowTimer);
            this.frame.dataset.starting = 'false';
            media.pause(); this.frame.setAttribute('aria-busy', 'false'); this.setAvailable(false);
            this.status('This original video format is not supported by your browser. A compatible optimized copy is needed.');
            return;
          }
          this.frame.classList.toggle('portrait-video', media.videoHeight > media.videoWidth);
          this.frame.dispatchEvent(new Event('videoaspectchange'));
          if (media.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) this.readyToPlay(media, localUrl);
          else this.status('Video opened · preparing playback buffer…');
        });
        media.addEventListener('canplay', () => { if (generation === this.generation && media === this.media && media.videoWidth) this.readyToPlay(media, localUrl); });
        media.addEventListener('waiting', () => { if (generation === this.generation && media === this.media) { this.frame.setAttribute('aria-busy', 'true'); this.status('Buffering video…'); this.scheduleSlowNotice(generation); } });
        media.addEventListener('playing', () => { if (generation === this.generation && media === this.media) { this.frame.setAttribute('aria-busy', 'false'); this.dismissLoading(); this.status('Playing · BailaCue player'); } });
        media.addEventListener('error', () => {
          if (generation !== this.generation || media !== this.media) return;
          const mediaUrl = new URL(media.getAttribute('src') || '', location.href);
          const sourceSegments = mediaUrl.pathname.split('/');
          const currentFileId = sourceSegments.length === 4 && sourceSegments[1] === 'api' && sourceSegments[2] === 'drive-video'
            ? sourceSegments[3] : mediaUrl.pathname === '/api/r2/media' ? mediaUrl.searchParams.get('key') : null;
          if (video.provider === 'drive' && currentFileId && currentFileId !== video.providerId) {
            // This also covers errors after a manual quality change, not just
            // failures of the first optimized file selected on open().
            const previousPosition = Number.isFinite(media.currentTime) ? media.currentTime : 0;
            const resumePlaying = !media.paused || this.autoStartPending;
            const alternative = preferredPlaybackRendition(this.optimizedFor(video), [currentFileId, ...(this.failedOptimizedIds || [])]);
            this.failedOptimizedIds = [...(this.failedOptimizedIds || []), currentFileId];
            if (alternative) {
              this.playbackQuality = alternative.quality;
              this.updateQualityControls(video);
              this.status('Trying another available playback quality…');
              media.src = renditionUrl(alternative);
              media.load();
              if (previousPosition > 0) media.addEventListener('loadedmetadata', () => {
                try { media.currentTime = Math.min(previousPosition, Number.isFinite(media.duration) ? media.duration : previousPosition); } catch {}
              }, { once: true });
              if (resumePlaying) media.play().catch(() => {});
              return;
            }
            // Every converted copy failed (for example R2 is not configured): play the original Drive file.
            this.playbackQuality = '';
            this.updateQualityControls(video);
            this.status('Converted versions are unavailable. Playing the original video…');
            media.src = `/api/drive-video/${video.providerId}`;
            media.load();
            if (previousPosition > 0) media.addEventListener('loadedmetadata', () => {
              try { media.currentTime = Math.min(previousPosition, Number.isFinite(media.duration) ? media.duration : previousPosition); } catch {}
            }, { once: true });
            if (resumePlaying) media.play().catch(() => {});
            return;
          }
          clearTimeout(loading); clearTimeout(this.slowTimer); this.frame.setAttribute('aria-busy', 'false'); this.setAvailable(false);
          this.frame.dataset.starting = 'false'; this.retryButton.hidden = false;
          this.status('Direct playback failed. You can retry this video.');
        });
        for (const type of ['play', 'pause', 'ended', 'timeupdate', 'durationchange', 'volumechange']) media.addEventListener(type, () => this.tick());
        media.addEventListener('ended', () => { if (generation === this.generation && media === this.media) this.onEnded(video); });
      } catch (error) { if (generation === this.generation) { this.preview(video); this.status(error.message); } }
    } else if (video.provider === 'youtube') {
      try {
        await loadYoutube(); if (generation !== this.generation) return;
        const mount = document.createElement('div'); this.frame.replaceChildren(mount); this.kind = 'youtube';
        const YT = (/** @type {any} */ (window)).YT;
        this.youtube = new YT.Player(mount, { videoId: video.kind === 'playlist' ? undefined : video.providerId, playerVars: { origin: location.origin, playsinline: 1, controls: 0, rel: 0, ...(video.kind === 'playlist' ? { listType: 'playlist', list: video.providerId } : {}) }, host: 'https://www.youtube-nocookie.com', events: {
          onReady: () => { if (generation !== this.generation) return; this.frame.setAttribute('aria-busy', 'false'); this.dismissLoading(); this.setAvailable(true); this.status('YouTube · playback controls ready'); this.timer = setInterval(() => this.tick(), 300); if (this.autoStartPending) { this.autoStartPending = false; this.youtube?.playVideo(); } },
          onStateChange: event => {
            if (generation !== this.generation) return;
            if (event.data === 3) { this.frame.setAttribute('aria-busy', 'true'); this.status('Buffering video…'); this.scheduleSlowNotice(generation); }
            else if ([0, 1, 2, 5].includes(event.data)) { this.frame.setAttribute('aria-busy', 'false'); this.dismissLoading(); if (event.data === 1) this.status('Playing · YouTube player'); }
            if (video.kind !== 'playlist' && event.data === 0) this.onEnded(video);
          },
          onError: () => { if (generation !== this.generation) return; this.frame.setAttribute('aria-busy', 'false'); this.setAvailable(false); clearTimeout(this.slowTimer); this.frame.dataset.starting = 'false'; this.retryButton.hidden = false; this.status('YouTube playback failed. Try Retry video.'); },
        } });
      } catch (error) { if (generation === this.generation) { this.preview(video); this.status(error.message); } }
    } else this.preview(video);
  }
  preview(video) {
    if (document.fullscreenElement === this.videoShell) document.exitFullscreen().catch(() => {});
    const generation = this.generation;
    this.frame.setAttribute('aria-busy', 'true');
    const isDrive = video.provider === 'drive';
    const frame = document.createElement('iframe'); frame.src = embedUrl(video); frame.title = `${video.title} preview`; frame.allow = 'autoplay; encrypted-media; picture-in-picture'; frame.allowFullscreen = false; frame.referrerPolicy = 'strict-origin-when-cross-origin'; frame.onload = () => { if (generation === this.generation && frame.parentElement === this.frame) { this.frame.setAttribute('aria-busy', 'false'); this.dismissLoading(); } }; this.frame.replaceChildren(frame); this.kind = 'preview'; this.setAvailable(false); this.controls.classList.add('preview-mode'); this.controls.setAttribute('data-preview-label', isDrive ? 'Google Drive preview' : 'Provider preview');
    this.status(isDrive ? 'Drive preview · playback managed by Google; BailaCue fullscreen unavailable for this source.' : 'Embedded preview · fullscreen controls unavailable for this source.');
  }
  status(text) { const el = document.querySelector('#playback-status'); if (el) el.textContent = text; }
  readyToPlay(media, localUrl) { clearTimeout(this.loadingTimer); this.frame.setAttribute('aria-busy', 'false'); this.dismissLoading(); this.setAvailable(true); this.status(localUrl ? 'Local video ready' : 'Video buffered and ready · press Play'); if (this.autoStartPending) { this.autoStartPending = false; media.play().catch(() => this.status('Next video is ready. Tap Play to continue the mix.')); } }
  stop() { this.generation++; this.autoStartPending = false; clearTimeout(this.loadingTimer); clearTimeout(this.slowTimer); this.retryButton.hidden = true; this.frame.dataset.starting = 'false'; this.frame.style.backgroundImage = ''; clearInterval(this.timer); this.timer = null; this.hideFullscreenControls(); this.media?.pause(); this.media?.removeAttribute('src'); this.media?.load(); this.youtube?.destroy(); this.youtube = null; this.media = null; this.kind = 'preview'; this.frame.replaceChildren(); this.frame.setAttribute('aria-busy', 'false'); this.frame.classList.remove('portrait-video'); if (document.fullscreenElement === this.videoShell) document.exitFullscreen().catch(() => {}); document.querySelector('#player').classList.remove('fullscreen-mode', 'browser-wide'); this.updateFullscreen(); }
}
