// Draws the Library, Mixes and Settings pages and the video cards inside them.
// Used by app.js, which passes in the shared "app" context (state, filters and helpers).
import { SOURCES, displayTitle, localDay, dailyPicks, filterVideos, clampMixCount, recentOpenings } from './core.mjs';
import { streamThumbnailUrl } from './stream-delivery.mjs';
import { labelPicker } from './label-ui.mjs';
import { $, icon, esc, readableDate, dateLabel, badge, heading } from './app-markup.mjs';
import { LEGACY_BACKUP_KEY } from './app-content.mjs';

const pageSize = 20;

export function createPages(app) {
  const { page, admin, streamMap, meta, save, videos, driveVideos, videoById } = app;

  function cardDetails(v) { const { state } = app; const m = meta(v.id); const artists = state.labels.filter(l => m.artistIds?.includes(l.id));
    const tags = [...state.labels.filter(item => m.moveIds?.includes(item.id) || m.styleTimingIds?.includes(item.id) || m.labelIds?.includes(item.id)).map(item => item.name), ...(m.moves || []), ...(m.danceStyles || [])];
    return `<div class="card-artists">${artists.length ? esc(artists.map(l => l.name).join(' · ')) : ''}</div><div class="card-tags">${tags.slice(0, 2).map(name => `<span class="tag">${esc(name)}</span>`).join('')}${tags.length > 2 ? `<span class="empty-tag">+${tags.length - 2}</span>` : ''}</div><div class="card-date">Added ${esc(readableDate(v.addedAt))}</div>`;
  }
  function levelPill(id) { const value = meta(id).level; return value ? `<span class="level-pill">${esc(value)}</span>` : ''; }
  function thumb(v) { const converted = streamMap.get(v.id); if (converted) return streamThumbnailUrl(converted); return v.provider === 'drive' ? `https://lh3.googleusercontent.com/d/${v.providerId}=w600` : (v.kind === 'video' ? `https://i.ytimg.com/vi/${v.providerId}/hqdefault.jpg` : null); }
  function artwork(v, eager = false) { const { state } = app; const url = thumb(v); return `${url ? `<img src="${esc(url)}" alt="" loading="${eager ? 'eager' : 'lazy'}" referrerpolicy="no-referrer">` : ''}<span class="visual-fallback">${esc(v.provider === 'drive' ? displayTitle(v, state.meta, state.labels) : '▶')}</span>`; }
  function handleImages(root = page) { root.querySelectorAll('.pick-visual,.card-visual').forEach(el => { const img = el.querySelector('img'); if (!img) el.classList.add('image-failed'); else { img.addEventListener('error', () => el.classList.add('image-failed')); if (img.complete && !img.naturalWidth) el.classList.add('image-failed'); } }); }
  function card(v) {
    const { state } = app;
    const m = meta(v.id), queued = state.queue.includes(v.id), title = displayTitle(v, state.meta, state.labels);
    return `<article class="video-card"><div class="card-visual ${v.dance.toLowerCase()}">${artwork(v)}<button class="full-play" data-action="open" data-autoplay="true" data-id="${esc(v.id)}" aria-label="Play ${esc(title)}"><span>${icon('play')}</span></button>${v.provider === 'youtube' ? `<span class="provider-badge">${icon('youtube')}${v.kind === 'playlist' ? 'YOUTUBE PLAYLIST' : 'YOUTUBE'}</span>` : ''}</div><div class="card-content"><div class="card-labels">${badge(v.dance)}${levelPill(v.id)}</div><button class="title-button" data-action="open" data-id="${esc(v.id)}">${esc(title)}</button>${cardDetails(v)}<div class="card-bottom"><button class="queue-button ${queued ? 'selected' : ''}" data-action="queue" data-id="${esc(v.id)}" aria-label="${queued ? 'Remove from' : 'Add to'} mix: ${esc(title)}" aria-pressed="${queued}">${icon(queued ? 'check' : 'plus')} ${queued ? 'In mix' : 'Add to mix'}</button></div></div></article>`;
  }
  function pick(v) {
    const { state } = app;
    return `<article class="pick-card"><div class="pick-visual ${v.dance.toLowerCase()}">${artwork(v, true)}${badge(v.dance)}<span class="pick-type">TODAY’S PICK</span><button class="play-round" data-action="open" data-autoplay="true" data-id="${esc(v.id)}" aria-label="Play ${esc(displayTitle(v, state.meta, state.labels))}">${icon('play')}</button><div class="pick-overlay"><h3>${esc(displayTitle(v, state.meta, state.labels))}</h3><span>A ${v.dance.toLowerCase()} cue for today</span></div></div><div class="pick-detail"><div>${levelPill(v.id)}<p>${meta(v.id).level ? `Level: ${esc(meta(v.id).level)}.` : 'A fresh cue from your fixed collection.'}</p></div><button class="text-button" data-action="open" data-id="${esc(v.id)}">Watch video ${icon('arrow')}</button></div></article>`;
  }
  // Leftover: only renderToday() uses this, and no page shows that view any more.
  function ensurePicks(refresh = false) {
    const { state } = app;
    const today = localDay();
    if (refresh || !state.daily || state.daily.day !== today || state.daily.ids.some(id => !videoById(id)) || state.daily.ids.length !== 2) {
      state.daily = { day: today, ids: dailyPicks(videos(), state.meta, today + (refresh ? `:${Date.now()}` : ''), state.daily?.ids || []) }; save();
    }
    return state.daily.ids.map(videoById).filter(Boolean);
  }
  function renderToday() {
    const { state } = app;
    const picks = ensurePicks();
    const recent = recentOpenings(state.history, videos(), 4);
    const preview = filterVideos(videos(), state.meta, { sort: 'recent' }).slice(0, 4);
    page.innerHTML = `${heading('SALSA + BACHATA', 'Find your next dance.', 'Browse the collection, play videos and create Salsa, Bachata or combined mixes.', `<span class="date-chip">${icon('calendar')}${dateLabel()}</span>`)}
    <div class="stats-row"><span><strong>${videos().length}</strong> dance videos</span><span><strong>2</strong> collections</span></div>
    <div class="section-heading"><div><h2>Discover today</h2><span class="count-chip">2 PICKS</span></div><button class="text-button" data-action="refresh-picks">${icon('refresh')} New picks</button></div>
    <div class="picks-grid">${picks.map(pick).join('')}</div>
    <div class="today-banner"><div class="banner-symbol">${icon('play')}</div><div><h3>Make your own mix.</h3><p>Choose Salsa, Bachata or both, and watch videos one after another.</p></div><button class="button primary small" data-action="go-practice">Create a mix ${icon('arrow')}</button></div>
    ${recent.length ? `<div class="section-heading"><div><h2>Recently opened</h2></div><button type="button" class="text-button" data-action="clear-recent">Clear recent</button></div><p class="recent-helper">Your last opened videos, saved only in this browser.</p><div class="video-grid recent-grid">${recent.map(card).join('')}</div>` : ''}
    <div class="section-heading"><div><h2>Explore videos</h2></div><a class="text-button" href="#library">View the library ${icon('arrow')}</a></div>
    <div class="video-grid">${preview.map(card).join('')}</div>`;
  }
  function renderLibrary() {
    const { filters } = app;
    page.innerHTML = `${heading('EXPLORE DANCE', 'Your dance library.', 'Browse Salsa and Bachata, search by level, styles and moves, and make your own mix.')}<div class="library-toolbar"><div class="segmented" role="group" aria-label="Filter dance">${['All', 'Salsa', 'Bachata'].map(d => `<button data-action="filter-dance" data-dance="${d}" class="${filters.dance === d ? 'active' : ''}" aria-pressed="${filters.dance === d}">${d === 'All' ? 'All dances' : d}</button>`).join('')}</div><label class="search-box">${icon('search')}<input id="search" type="search" placeholder="Search videos, moves or styles" aria-label="Search videos, moves or styles" value="${esc(filters.query)}"></label><label class="library-sort">Sort by <select id="sort-filter" aria-label="Sort videos"><option value="random">Random</option><option value="recent">Newest added</option><option value="oldest">Oldest added</option><option value="updated-new">Recently updated</option><option value="title">Title A–Z</option><option value="title-desc">Title Z–A</option><option value="dance-asc">Dance A–Z</option><option value="dance-desc">Dance Z–A</option><option value="level-asc">Level: basic first</option><option value="level-desc">Level: advanced first</option><option value="rating-high">Highest rated</option><option value="rating-low">Lowest rated</option><option value="duration-short">Shortest first</option><option value="duration-long">Longest first</option><option value="size-small">Smallest file</option><option value="size-large">Largest file</option><option value="moves-most">Most moves tagged</option></select></label><button type="button" class="button subtle small shuffle-videos" data-action="shuffle-videos" aria-label="Shuffle library videos">Shuffle</button></div><details id="more-filters" class="filter-panel"><summary class="filter-summary">More filters <span class="filter-summary-count" id="advanced-count" hidden></span></summary><div class="filter-panel-body"><div class="filters"><label>Source <select id="provider-filter"><option value="all">All sources</option><option value="drive">Google Drive</option><option value="youtube">YouTube</option></select></label><label>Level <select id="level-filter"><option value="">Any level</option><option>Basic</option><option>Intermediate</option><option>Advanced</option><option value="__unset__">Not set</option></select></label></div><div class="advanced-filters"><div id="filter-dance-styles"></div><div id="filter-moves"></div><div id="filter-positions"></div><div id="filter-techniques"></div><div id="filter-musicality"></div><div id="filter-artists"></div><button class="text-button" data-action="reset-filters">Clear filters</button></div></div></details><div class="library-feedback"><span class="result-count" id="result-count" role="status" aria-live="polite" aria-atomic="true"></span><button type="button" class="button subtle small add-filtered-to-mix" id="add-all-filtered" data-action="queue-all-filtered" disabled aria-label="Add all matching videos to mix">${icon('plus')} Add all to mix <span id="add-all-count" class="mix-add-count" hidden></span></button><div id="active-filter-chips" class="active-filter-chips" aria-label="Active library filters"></div></div><div id="library-results"></div>`;
    $('#provider-filter').value = filters.provider; $('#level-filter').value = filters.level; $('#sort-filter').value = filters.sort;
    $('#more-filters').open = window.matchMedia('(min-width: 721px)').matches || Boolean(filters.provider !== 'all' || filters.level || filters.moves?.length || filters.danceStyles?.length || filters.artistIds?.length);
    $('#search').addEventListener('input', e => { app.filters.query = e.target.value; app.currentPage = 1; renderResults(); });
    for (const [id, key] of [['provider-filter', 'provider'], ['level-filter', 'level'], ['sort-filter', 'sort']]) $(`#${id}`).addEventListener('change', e => { app.filters[key] = e.target.value; app.currentPage = 1; renderResults(); });
    labelPicker($('#filter-moves'), { title: 'Filter Moves', labels: () => app.state.labels.filter(item => item.type === 'Moves'), selected: filters.moves || [], dance: filters.dance === 'All' ? 'Both' : filters.dance, onChange: ids => { app.filters.moves = ids; app.currentPage = 1; renderResults(); } });
    labelPicker($('#filter-dance-styles'), { title: 'Filter Styles', labels: () => app.state.labels.filter(item => ['Style & timing', 'Style'].includes(item.type)), selected: filters.danceStyles || [], dance: filters.dance === 'All' ? 'Both' : filters.dance, onChange: ids => { app.filters.danceStyles = ids; app.currentPage = 1; renderResults(); } });
    for (const [key, type] of [['positions','Position'],['techniques','Technique'],['musicality','Musicality']]) {
      labelPicker($('#filter-' + key), { title: 'Filter ' + (key === 'musicality' ? 'Musicality' : key[0].toUpperCase() + key.slice(1)), labels: () => app.state.labels.filter(item => item.type === type), selected: filters[key] || [], dance: filters.dance === 'All' ? 'Both' : filters.dance, onChange: ids => { app.filters[key] = ids; app.currentPage = 1; renderResults(); } });
    }
    labelPicker($('#filter-artists'), { title: 'Filter artists', labels: () => app.state.labels, selected: filters.artistIds || [], artists: true, onChange: ids => { app.filters.artistIds = ids; app.currentPage = 1; renderResults(); } });
    renderResults();
  }
  function renderFilterChips() {
    const { state, filters } = app;
    const chips = [];
    if (filters.dance !== 'All') chips.push({ key: 'dance', label: filters.dance });
    if (filters.query.trim()) chips.push({ key: 'query', label: 'Search: ' + filters.query.trim() });
    if (filters.provider !== 'all') chips.push({ key: 'provider', label: filters.provider === 'drive' ? 'Google Drive' : 'YouTube' });
    if (filters.level) chips.push({ key: 'level', label: filters.level === '__unset__' ? 'Level: Not set' : 'Level: ' + filters.level });
    if (filters.sort !== 'random') chips.push({ key: 'sort', label: 'Sort: ' + ($('#sort-filter option:checked')?.textContent || filters.sort) });
    for (const field of ['moves', 'positions', 'techniques', 'musicality', 'danceStyles', 'artistIds']) {
      const ids = filters[field] || [];
      if (!ids.length) continue;
      const title = field === 'moves' ? 'Moves/Technique' : field === 'danceStyles' ? 'Styles' : field === 'positions' ? 'Positions' : field === 'techniques' ? 'Techniques' : field === 'musicality' ? 'Musicality' : 'Artists';
      const names = ids.map(id => state.labels.find(item => item.id === id)?.name).filter(Boolean);
      const shown = names.slice(0, 2).join(', ');
      const more = ids.length > 2 ? ` +${ids.length - 2}` : '';
      chips.push({ key: field, label: names.length ? `${title}: ${shown}${more}` : `${title} (${ids.length})` });
    }
    const target = $('#active-filter-chips');
    target.replaceChildren();
    for (const { key, label } of chips) {
      const chip = document.createElement('button');
      chip.type = 'button'; chip.className = 'active-filter-chip';
      chip.dataset.action = 'clear-filter'; chip.dataset.filter = key;
      chip.textContent = label + ' ×'; chip.title = 'Remove ' + label + ' filter';
      chip.setAttribute('aria-label', 'Remove filter: ' + label);
      target.append(chip);
    }
    if (chips.length > 1) {
      const clear = document.createElement('button');
      clear.type = 'button'; clear.className = 'clear-active-filters';
      clear.dataset.action = 'reset-filters'; clear.textContent = 'Clear all';
      target.append(clear);
    }
    const advanced = ['provider', 'level', 'sort', 'moves', 'positions', 'techniques', 'musicality', 'danceStyles', 'artistIds'].filter(key => {
      if (key === 'provider') return filters.provider !== 'all';
      if (key === 'level') return Boolean(filters.level);
      if (key === 'sort') return false;
      return Boolean(filters[key]?.length);
    }).length;
    $('#advanced-count').hidden = advanced === 0;
    $('#advanced-count').textContent = advanced ? advanced + ' applied' : '';
  }
  // Redraws only the video grid, so the search box keeps focus while you type.
  function renderResults() {
    const { state, filters, randomSeed } = app;
    const matches = filterVideos(videos(), state.meta, { ...filters, randomSeed }, state.labels);
    const displayedPageSize = window.matchMedia('(max-width: 480px)').matches ? 12 : pageSize;
    const totalPages = Math.max(1, Math.ceil(matches.length / displayedPageSize));
    const currentPage = Math.min(app.currentPage, totalPages);
    app.currentPage = currentPage;
    $('#result-count').textContent = matches.length ? `Showing ${(currentPage - 1) * displayedPageSize + 1}–${Math.min(currentPage * displayedPageSize, matches.length)} of ${matches.length} videos` : 'No matching videos';
    const pending = matches.filter(video => !state.queue.includes(video.id)).length;
    const addAllButton = $('#add-all-filtered');
    const addAllCount = $('#add-all-count');
    addAllButton.disabled = pending === 0;
    addAllButton.title = pending
      ? `Add ${pending} matching ${pending === 1 ? 'video' : 'videos'} not yet in your mix`
      : (matches.length ? 'All matching videos are already in your mix' : 'No matching videos to add');
    addAllButton.setAttribute('aria-label', addAllButton.title);
    addAllCount.hidden = pending === 0;
    addAllCount.textContent = pending ? `+${pending}` : '';
    $('#library-results').innerHTML = matches.length ? `<div class="video-grid">${matches.slice((currentPage - 1) * displayedPageSize, currentPage * displayedPageSize).map(card).join('')}</div>${totalPages > 1 ? `<div class="pagination"><button class="button subtle small" data-action="page-prev" ${currentPage === 1 ? 'disabled' : ''}>${icon('back')} Previous</button><span>Page ${currentPage} of ${totalPages}</span><button class="button subtle small" data-action="page-next" ${currentPage === totalPages ? 'disabled' : ''}>Next ${icon('arrow')}</button></div>` : ''}` : `<div class="empty-state">${icon('search')}<h3>No videos match your filters.</h3><p>Try a different dance, artist, label or search term.</p><button class="button primary" data-action="reset-filters">Clear filters</button></div>`;
    renderFilterChips();
    handleImages($('#library-results'));
  }
  function renderPractice() {
    const { state, recentlyClearedQueue } = app;
    const queue = state.queue.map(videoById).filter(Boolean);
    const available = videos().length;
    const requested = clampMixCount(state.mixSize, available);
    page.innerHTML = `${heading('MIXES', 'Create a mix', 'Create a random mix here or choose videos in the Library. Press Play to start.')}<div class="practice-layout"><section class="practice-start" aria-labelledby="mix-heading"><h2 id="mix-heading">Random mix</h2><p class="helper-text">Videos needing details come first.</p><div class="mix-count-setting"><label for="mix-count">Number of videos</label><div class="mix-count-field"><input id="mix-count" type="number" min="1" max="${available}" step="1" inputmode="numeric" value="${requested}" aria-label="Number of videos in the random mix"><span>videos</span></div></div><div class="mix-options" role="group" aria-label="Create a random mix for"><button type="button" class="button primary" data-action="mix" data-dance="Salsa">Salsa</button><button type="button" class="button primary" data-action="mix" data-dance="Bachata">Bachata</button><button type="button" class="button primary" data-action="mix" data-dance="Both">Salsa + Bachata</button></div>${queue.length ? `<button type="button" class="button subtle mix-play-button" data-action="start-queue">${icon('play')} Play this mix</button>` : ''}</section></div><div class="section-heading"><div><h2>Your mix</h2><span class="count-chip">${queue.length} VIDEOS</span></div>${queue.length ? '<button class="text-button" data-action="clear-queue">Clear mix</button>' : recentlyClearedQueue.length ? '<button class="text-button" data-action="undo-clear">Undo clear</button>' : ''}</div>${queue.length ? `<div class="queue-list">${queue.map((v, i) => `<article class="queue-item"><span class="index">${String(i + 1).padStart(2, '0')}</span><div class="queue-info"><h4>${esc(displayTitle(v, state.meta, state.labels))}</h4><div class="muted">${esc(v.dance)} · ${v.provider === 'drive' ? 'Google Drive' : 'YouTube'}</div></div><div class="queue-actions"><button type="button" class="icon-button mix-move" data-action="mix-move-up" data-id="${esc(v.id)}" aria-label="Move ${esc(displayTitle(v, state.meta, state.labels))} earlier" title="Move up" ${i === 0 ? 'disabled' : ''}>${icon('up')}</button><button type="button" class="icon-button mix-move" data-action="mix-move-down" data-id="${esc(v.id)}" aria-label="Move ${esc(displayTitle(v, state.meta, state.labels))} later" title="Move down" ${i === queue.length - 1 ? 'disabled' : ''}>${icon('down')}</button><button class="icon-button" data-action="open-queue" data-id="${esc(v.id)}" aria-label="Play ${esc(displayTitle(v, state.meta, state.labels))}">${icon('play')}</button><button class="icon-button" data-action="queue" data-id="${esc(v.id)}" aria-label="Remove ${esc(displayTitle(v, state.meta, state.labels))} from mix">${icon('close')}</button></div></article>`).join('')}</div>` : `<div class="empty-state">${icon('queue')}<h3>Your mix is empty.</h3><p>Add videos from the Library or create a random mix above.</p><a href="#library" class="button subtle">Open Library ${icon('arrow')}</a></div>`}`;
    $('#mix-count')?.addEventListener('change', event => {
      const count = clampMixCount(event.target.value, videos().length);
      app.state.mixSize = count;
      event.target.value = String(count);
      save();
    });
  }
  function renderSettings() {
    const { state } = app;
    page.innerHTML = `${heading('BAILACUE', 'Open to everyone.', 'Watch Salsa and Bachata from the shared collection. Anyone can edit video details. The administrator manages video sources.')}<div class="settings-grid"><section class="settings-card"><h3>Watch and create mixes.</h3><p>Browse the library without an account. Create Salsa-only, Bachata-only or combined video mixes. Shared Drive originals use BailaCue’s player where available, with a Drive preview fallback.</p><a href="#practice" class="button primary small">Create a mix</a></section><section class="settings-card"><h3>Two fixed dance collections.</h3>${SOURCES.map(source => `<div class="source-row"><i class="dance-dot ${source.id}"></i><span>${source.dance}<small>${driveVideos().filter(v => v.dance === source.dance).length} in library</small></span><a class="icon-button" href="https://drive.google.com/drive/folders/${source.folderId}" target="_blank" rel="noopener noreferrer" aria-label="View ${source.dance} videos">${icon('external')}</a></div>`).join('')}<p class="helper-text">Counts show videos currently loaded in the BailaCue library. Reloading updates the deployed catalogue snapshot; it does not scan Google Drive.</p><button class="text-button" data-action="reload-catalogue">${icon('refresh')} Reload library catalogue</button></section><section class="settings-card"><h3>YouTube videos</h3><p>The administrator can publish YouTube videos to the shared library.</p><div class="source-row"><span>${icon('youtube')}</span><span>YouTube<small>${state.youtube.length} public sources</small></span></div>${admin.isAdmin ? `<button class="button primary small" data-action="add-youtube">${icon('plus')} Add YouTube</button>` : ''}<button class="button subtle small" data-action="show-youtube">View sources</button></section>${admin.isAdmin ? `<section class="settings-card"><h3>Administrator tools</h3><p>You can add Google Drive videos, publish YouTube links and manage shared labels. Everyone can edit video metadata. Your sign-in is preserved until you sign out.</p><a href="#upload" class="button primary small">Manage uploads</a><a href="#labels" class="button subtle small">Manage labels</a><button class="button subtle small" data-action="export">Export backup</button>${localStorage.getItem(LEGACY_BACKUP_KEY) ? '<button class="button subtle small" data-action="export-legacy">Export previous browser collection</button>' : ''}<button class="button subtle small" data-action="import">Import backup</button><input class="local-backup" id="backup-file" type="file" accept="application/json,.json"></section>` : ''}</div>`;
    $('#backup-file')?.addEventListener('change', app.importBackup);
  }
  function updateMixCounter() {
    const { state } = app;
    const mixCounter = $('#nav-mix-count');
    if (mixCounter) {
      const mixSize = state.queue.filter(id => !!videoById(id)).length;
      mixCounter.hidden = mixSize === 0;
      mixCounter.textContent = String(mixSize);
      mixCounter.setAttribute('aria-label', `${mixSize} ${mixSize === 1 ? 'video' : 'videos'} in mix`);
    }
  }

  return { handleImages, ensurePicks, renderToday, renderLibrary, renderResults, renderPractice, renderSettings, updateMixCounter };
}
