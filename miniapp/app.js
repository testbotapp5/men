'use strict';

const tg = window.Telegram ? window.Telegram.WebApp : null;
if (tg) {
  tg.ready();
  tg.expand();
  try { tg.setHeaderColor('#08080d'); } catch (_) {}
  try { tg.setBackgroundColor('#08080d'); } catch (_) {}
  try { if (typeof tg.setBottomBarColor === 'function') tg.setBottomBarColor('#08080d'); } catch (_) {}
  try { if (typeof tg.requestFullscreen === 'function') tg.requestFullscreen(); } catch (_) {}
  try {
    const applySafeArea = () => {
      const inset = tg.contentSafeAreaInset || tg.safeAreaInset;
      if (inset) {
        document.documentElement.style.setProperty('--safe-top', Math.max(inset.top || 0, 0) + 'px');
        document.documentElement.style.setProperty('--safe-bottom', Math.max(inset.bottom || 0, 0) + 'px');
      }
    };
    applySafeArea();
    if (typeof tg.onEvent === 'function') tg.onEvent('safeAreaChanged', applySafeArea);
  } catch (_) {}
}

function maybePromptHomeScreen() {
  if (!tg || typeof tg.addToHomeScreen !== 'function') return;
  try {
    if (localStorage.getItem('kino_home_screen_prompted') === '1') return;
  } catch (_) { /* localStorage unavailable — still safe to prompt once per session */ }

  const doPrompt = () => {
    try {
      tg.addToHomeScreen();
      localStorage.setItem('kino_home_screen_prompted', '1');
    } catch (_) {}
  };

  if (typeof tg.checkHomeScreenStatus === 'function') {
    try {
      tg.checkHomeScreenStatus((status) => {
        if (status === 'missed' || status === 'unknown') doPrompt();
        else if (status === 'added') {
          try { localStorage.setItem('kino_home_screen_prompted', '1'); } catch (_) {}
        }
      });
    } catch (_) { /* older client signature — fall through without prompting blind */ }
  }
}

const gyro = {
  active: false,
  x: 0,
  y: 0
};

function startGyroscope() {
  if (!tg || !tg.Gyroscope || gyro.active) return;
  try {
    tg.Gyroscope.start({ refresh_rate: 60 }, (started) => {
      if (!started) return;
      gyro.active = true;
      if (typeof tg.onEvent === 'function') {
        tg.onEvent('gyroscopeChanged', () => {
          gyro.x = Math.max(-1, Math.min(1, tg.Gyroscope.y || 0));
          gyro.y = Math.max(-1, Math.min(1, tg.Gyroscope.x || 0));
          applyParallax();
        });
      }
    });
  } catch (_) { /* Gyroscope unsupported on this client/device — no-op */ }
}

function stopGyroscope() {
  if (!tg || !tg.Gyroscope || !gyro.active) return;
  try { tg.Gyroscope.stop(); } catch (_) {}
  gyro.active = false;
  gyro.x = 0;
  gyro.y = 0;
}

function applyParallax() {
  const targets = document.querySelectorAll('.parallax-target');
  if (!targets.length) return;
  const rotateY = gyro.x * 4;
  const rotateX = -gyro.y * 4;
  targets.forEach((el) => {
    el.style.transform = `perspective(600px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg)`;
  });
}

const haptic = {
  light: () => { try { tg && tg.HapticFeedback && tg.HapticFeedback.impactOccurred('light'); } catch (_) {} },
  medium: () => { try { tg && tg.HapticFeedback && tg.HapticFeedback.impactOccurred('medium'); } catch (_) {} },
  heavy: () => { try { tg && tg.HapticFeedback && tg.HapticFeedback.impactOccurred('heavy'); } catch (_) {} },
  rigid: () => { try { tg && tg.HapticFeedback && tg.HapticFeedback.impactOccurred('rigid'); } catch (_) {} },
  soft: () => { try { tg && tg.HapticFeedback && tg.HapticFeedback.impactOccurred('soft'); } catch (_) {} },
  select: () => { try { tg && tg.HapticFeedback && tg.HapticFeedback.selectionChanged(); } catch (_) {} },
  success: () => { try { tg && tg.HapticFeedback && tg.HapticFeedback.notificationOccurred('success'); } catch (_) {} },
  warning: () => { try { tg && tg.HapticFeedback && tg.HapticFeedback.notificationOccurred('warning'); } catch (_) {} },
  error: () => { try { tg && tg.HapticFeedback && tg.HapticFeedback.notificationOccurred('error'); } catch (_) {} }
};

let audioCtx = null;
function getAudioCtx() {
  if (audioCtx) return audioCtx;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
    return audioCtx;
  } catch (_) {
    return null;
  }
}

function playTone(freq, durationMs = 70, volume = 0.05) {
  const ctx = getAudioCtx();
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') ctx.resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + durationMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationMs / 1000);
  } catch (_) { /* audio not available — silently skip, haptic still fires */ }
}

const NAV_TAB_TONES = Object.freeze({
  home: 523.25,
  search: 587.33,
  favorites: 659.25,
  genres: 698.46,
  profile: 783.99    // G5
});

function playNavSound(tab) {
  playTone(NAV_TAB_TONES[tab] || 600, 65, 0.045);
}

function deviceStorageSet(key, value) {
  return new Promise((resolve) => {
    if (tg && tg.DeviceStorage && typeof tg.DeviceStorage.setItem === 'function') {
      try {
        tg.DeviceStorage.setItem(key, value, () => resolve(true));
        return;
      } catch (_) { /* fall through to localStorage */ }
    }
    try { localStorage.setItem(key, value); } catch (_) {}
    resolve(true);
  });
}

function deviceStorageGet(key) {
  return new Promise((resolve) => {
    if (tg && tg.DeviceStorage && typeof tg.DeviceStorage.getItem === 'function') {
      try {
        tg.DeviceStorage.getItem(key, (_err, value) => resolve(value || null));
        return;
      } catch (_) { /* fall through to localStorage */ }
    }
    try { resolve(localStorage.getItem(key)); } catch (_) { resolve(null); }
  });
}

const API_BASE = window.KINO_API_BASE || '';

const state = {
  allMovies: [],
  newMovies: [],
  popularMovies: [],
  favorites: loadFavoritesLocal(),
  favoritesSynced: false,
  recentlyViewed: loadRecentlyViewed(),
  recentSearches: loadRecentSearches(),
  activeTab: 'home',
  activeGenre: null,
  searchQuery: '',
  searchResults: null,
  favView: loadFavView(),
  favSort: 'added',
  loading: true,
  error: null
};

const els = {
  mainContent: document.getElementById('mainContent'),
  movieCountPill: document.getElementById('movieCountPill'),
  searchInput: document.getElementById('searchInput'),
  searchClear: document.getElementById('searchClear'),
  searchResultsCount: document.getElementById('searchResultsCount'),
  searchSuggest: document.getElementById('searchSuggest'),
  detailOverlay: document.getElementById('detailOverlay'),
  toast: document.getElementById('toast'),
  splashScreen: document.getElementById('splashScreen'),
  navItems: document.querySelectorAll('.nav-item')
};

function loadFavoritesLocal() {
  try { return JSON.parse(localStorage.getItem('kino_favorites') || '[]'); } catch (_) { return []; }
}
function saveFavoritesLocal() {
  const json = JSON.stringify(state.favorites);
  try { localStorage.setItem('kino_favorites', json); } catch (_) {}
  deviceStorageSet('kino_favorites', json);
}
function isFavorite(code) { return state.favorites.includes(code); }

function loadRecentlyViewed() {
  try { return JSON.parse(localStorage.getItem('kino_recent') || '[]'); } catch (_) { return []; }
}
function saveRecentlyViewed(code) {
  state.recentlyViewed = [code, ...state.recentlyViewed.filter((c) => c !== code)].slice(0, 12);
  const json = JSON.stringify(state.recentlyViewed);
  try { localStorage.setItem('kino_recent', json); } catch (_) {}
  deviceStorageSet('kino_recent', json);
}
function loadRecentSearches() {
  try { return JSON.parse(localStorage.getItem('kino_recent_searches') || '[]'); } catch (_) { return []; }
}
function saveRecentSearch(q) {
  const trimmed = q.trim();
  if (!trimmed) return;
  state.recentSearches = [trimmed, ...state.recentSearches.filter((s) => s.toLowerCase() !== trimmed.toLowerCase())].slice(0, 8);
  const json = JSON.stringify(state.recentSearches);
  try { localStorage.setItem('kino_recent_searches', json); } catch (_) {}
  deviceStorageSet('kino_recent_searches', json);
}

async function hydratePersistedState() {
  const [favJson, recentJson, searchesJson] = await Promise.all([
    deviceStorageGet('kino_favorites'),
    deviceStorageGet('kino_recent'),
    deviceStorageGet('kino_recent_searches')
  ]);
  try { if (favJson) state.favorites = JSON.parse(favJson); } catch (_) {}
  try { if (recentJson) state.recentlyViewed = JSON.parse(recentJson); } catch (_) {}
  try { if (searchesJson) state.recentSearches = JSON.parse(searchesJson); } catch (_) {}
}
function loadFavView() {
  try { return localStorage.getItem('kino_fav_view') || 'grid'; } catch (_) { return 'grid'; }
}
function saveFavView(v) {
  try { localStorage.setItem('kino_fav_view', v); } catch (_) {}
}

function authHeaders() {
  const initData = tg && tg.initData;
  return initData ? { Authorization: 'tma ' + initData } : null;
}

async function toggleFavorite(code) {
  const wasFav = isFavorite(code);
  if (wasFav) {
    state.favorites = state.favorites.filter((c) => c !== code);
  } else {
    state.favorites.push(code);
  }
  saveFavoritesLocal();

  const headers = authHeaders();
  if (!headers) return;
  try {
    if (wasFav) {
      await fetch(API_BASE + '/api/favorites/' + encodeURIComponent(code), { method: 'DELETE', headers });
    } else {
      await fetch(API_BASE + '/api/favorites', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ code })
      });
    }
  } catch (_) { /* local state already updated; sync will retry next load */ }
}

async function syncFavoritesFromServer() {
  const headers = authHeaders();
  if (!headers) return;
  try {
    const res = await fetch(API_BASE + '/api/favorites', { headers });
    if (!res.ok) return;
    const data = await res.json();
    state.favorites = (data.movies || []).map((m) => m.code);
    state.favoritesSynced = true;
    saveFavoritesLocal();
  } catch (_) { /* keep local mirror as-is */ }
}

async function apiGet(path) {
  const headers = authHeaders() || undefined;
  const res = await fetch(API_BASE + path, { headers });
  if (res.status === 403) {
    const body = await res.json().catch(() => ({}));
    if (body.error === 'subscription_required') {
      renderSubscriptionRequired(body.channels || []);
      throw new Error('subscription_required');
    }
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `So'rov xatosi (${res.status})`);
  }
  return res.json();
}

async function fetchHome() {
  const [allRes, newRes, popularRes] = await Promise.all([
    apiGet('/api/movies?limit=200'),
    apiGet('/api/movies?sort=newest&limit=20'),
    apiGet('/api/movies?sort=popular&limit=20')
  ]);
  state.allMovies = allRes.movies;
  state.newMovies = newRes.movies;
  state.popularMovies = popularRes.movies;
}

async function fetchSearch(query) {
  const res = await apiGet('/api/movies/search?q=' + encodeURIComponent(query));
  return res.movies;
}

async function fetchMovie(code) {
  const res = await apiGet('/api/movies/' + encodeURIComponent(code));
  return res.movie;
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const LEADING_EMOJI_RE = /^(\p{Extended_Pictographic}(?:\u200d\p{Extended_Pictographic}|\uFE0F)*\s*)+/u;
function premiumEmoji(text) {
  const str = String(text || '');
  const match = str.match(LEADING_EMOJI_RE);
  if (!match) return escapeHtml(str);
  const emojiPart = match[0];
  const rest = str.slice(emojiPart.length);
  return `<span class="emoji-premium">${emojiPart}</span>${escapeHtml(rest)}`;
}

function fmtList(value) {
  if (!value) return '';
  return Array.isArray(value) ? value.join(', ') : String(value);
}

function fmtViews(n) {
  const v = n || 0;
  if (v >= 1000000) return (v / 1000000).toFixed(1) + 'M';
  if (v >= 1000) return (v / 1000).toFixed(1) + 'K';
  return String(v);
}

function isRecentlyAdded(movie) {
  if (!movie.uploaded_at) return false;
  const days = (Date.now() - new Date(movie.uploaded_at).getTime()) / 86400000;
  return days >= 0 && days <= 7;
}

function posterOrPlaceholder(movie, size) {
  if (movie.poster_url) {
    return `<img src="${escapeHtml(movie.poster_url)}" alt="" loading="lazy">`;
  }
  return `<div class="${size === 'lg' ? 'no-poster-lg' : 'no-poster'}">🎬</div>`;
}

function cardHtml(movie, staggerIndex) {
  const yearMeta = movie.year ? `<span>${movie.year}</span>` : '';
  const qualityBadge = movie.quality ? `<div class="card-quality">${escapeHtml(movie.quality)}</div>` : '';
  const newBadge = isRecentlyAdded(movie) ? `<div class="card-new-badge">YANGI</div>` : '';
  const favMark = isFavorite(movie.code) ? `<div class="card-fav-mark">★</div>` : '';
  const styleAttr = staggerIndex !== undefined ? ` style="--stagger-index:${staggerIndex}"` : '';
  return `
    <div class="card stagger-item" data-code="${escapeHtml(movie.code)}"${styleAttr}>
      <div class="card-poster">
        ${posterOrPlaceholder(movie)}
        ${qualityBadge}
        ${newBadge}
        ${favMark}
        <div class="card-views">👁 ${fmtViews(movie.views)}</div>
      </div>
      <div class="card-body">
        <div class="card-title">${escapeHtml(movie.name)}</div>
        <div class="card-meta">${yearMeta}<span class="dot">•</span><span>${escapeHtml(movie.code)}</span></div>
      </div>
    </div>`;
}

let marqueeIdCounter = 0;
function marqueeRailHtml(movies, opts = {}) {
  const cardsHtml = movies.map((m, i) => cardHtml(m, i)).join('');
  const trackId = `marquee-${++marqueeIdCounter}`;
  const speedPxPerSec = opts.speed === 'new' ? 34.5 : 30;
  return `
    <div class="rail-marquee-frame">
      <div class="rail rail-marquee">
        <div class="marquee-track" id="${trackId}" data-speed="${speedPxPerSec}">${cardsHtml}${cardsHtml}</div>
      </div>
    </div>`;
}

const marqueeTracks = new Map();

function initMarquees() {
  const tracks = document.querySelectorAll('.marquee-track[data-speed]');
  if (tracks.length === 0) return;

  tracks.forEach((el) => {
    if (marqueeTracks.has(el.id)) return;
    const state = { x: 0, wrapAt: 2000, speed: parseFloat(el.dataset.speed) || 30, lastTs: null };
    marqueeTracks.set(el.id, state);
    measureTrack(el, state);
    requestAnimationFrame((ts) => tickMarquee(el, state, ts));
  });
}

function measureTrack(el, state, attempt = 0) {
  const half = el.scrollWidth / 2;
  if (half > 0 && isFinite(half)) {
    state.wrapAt = half;
    return;
  }
  if (attempt < 10) {
    requestAnimationFrame(() => measureTrack(el, state, attempt + 1));
  }
}

function tickMarquee(el, state, ts) {
  if (!el.isConnected) {
    marqueeTracks.delete(el.id);
    return;
  }

  if (state.lastTs === null) state.lastTs = ts;
  const deltaMs = ts - state.lastTs;
  state.lastTs = ts;

  const deltaPx = state.speed * (deltaMs / 1000);
  state.x -= deltaPx;
  if (state.x <= -state.wrapAt) {
    state.x += state.wrapAt;
  }
  el.style.transform = `translateX(${state.x}px)`;

  requestAnimationFrame((nextTs) => tickMarquee(el, state, nextTs));
}


function skeletonRail(count) {
  return Array.from({ length: count }).map(() => `
    <div class="skel-card">
      <div class="skeleton skel-poster"></div>
      <div class="skeleton skel-line" style="width:90%"></div>
      <div class="skeleton skel-line" style="width:50%"></div>
    </div>`).join('');
}

function extractGenres(movies) {
  const set = new Set();
  for (const m of movies) {
    const list = Array.isArray(m.genres) ? m.genres : (m.genres ? [m.genres] : []);
    list.forEach((g) => set.add(g));
  }
  return Array.from(set).slice(0, 10);
}

const GENRE_ICONS = {
  'Jangari': '🔥', 'Aksiya': '🔥', 'Komediya': '😂', 'Drama': '🎭',
  'Fantastika': '🚀', 'Fantaziya': '🪄', 'Dahshat': '👻', 'Qo\'rqinchli': '👻',
  'Romantik': '❤️', 'Sarguzasht': '🗺️', 'Jinoyat': '🕵️', 'Trller': '😱',
  'Triller': '😱', 'Multfilm': '🎨', 'Animatsiya': '🎨', 'Tarixiy': '📜',
  'Musiqiy': '🎵', 'Hujjatli': '📷', 'Oilaviy': '👨‍👩‍👧'
};
function genreIcon(g) { return GENRE_ICONS[g] || '🎬'; }

function renderLoading() {
  els.mainContent.innerHTML = `
    <div class="hero skeleton" style="min-height:210px;"></div>
    <div class="section">
      <div class="section-header"><div class="section-title"><span class="accent-bar"></span>Yuklanmoqda</div></div>
      <div class="rail">${skeletonRail(4)}</div>
    </div>
    <div class="section">
      <div class="section-header"><div class="section-title"><span class="accent-bar"></span>Yuklanmoqda</div></div>
      <div class="rail">${skeletonRail(4)}</div>
    </div>`;
}

function renderError(message, onRetry) {
  els.mainContent.innerHTML = `
    <div class="state-panel fade-in">
      <div class="state-icon">⚠️</div>
      <div class="state-title">Ulanishda xatolik</div>
      <div class="state-sub">${escapeHtml(message || "Ma'lumotlarni yuklab bo'lmadi. Internetni tekshiring.")}</div>
      <button class="btn-retry" id="retryBtn">↻ Qayta urinish</button>
    </div>`;
  document.getElementById('retryBtn').addEventListener('click', () => { haptic.medium(); onRetry(); });
}

function renderOffline() {
  els.mainContent.innerHTML = `
    <div class="state-panel fade-in">
      <div class="state-icon">📡</div>
      <div class="state-title">Internet aloqasi yo'q</div>
      <div class="state-sub">Ulanish tiklanganda avtomatik yangilanadi.</div>
      <button class="btn-retry" id="retryBtn">↻ Qayta urinish</button>
    </div>`;
  document.getElementById('retryBtn').addEventListener('click', () => { haptic.medium(); boot(); });
}

function renderEmpty(title, sub) {
  return `
    <div class="state-panel fade-in">
      <div class="state-icon">🗂</div>
      <div class="state-title">${escapeHtml(title)}</div>
      <div class="state-sub">${escapeHtml(sub)}</div>
    </div>`;
}

function renderSubscriptionRequired(channels) {
  haptic.warning();
  const TYPE_ICONS = { public: '🌐', private: '🔒', join_request: '🙋', group: '👥' };
  els.mainContent.innerHTML = `
    <div class="state-panel fade-in">
      <div class="state-icon">📢</div>
      <div class="state-title">Majburiy obuna</div>
      <div class="state-sub">Botdan foydalanish uchun quyidagi kanal/guruhlarga a'zo bo'ling, so'ng "Tekshirish" tugmasini bosing.</div>
      <div class="sub-channel-list">
        ${channels.map((c) => `
          <a class="sub-channel-item" href="${escapeHtml(c.url)}" target="_blank" rel="noopener">
            <span class="sub-channel-icon">${TYPE_ICONS[c.type] || '📢'}</span>
            <span class="sub-channel-title">${escapeHtml(c.title)}</span>
            <span class="sub-channel-arrow">→</span>
          </a>`).join('')}
      </div>
      <button class="btn-retry" id="subRecheckBtn" style="margin-top:16px;">✅ Tekshirish</button>
    </div>`;

  const btn = document.getElementById('subRecheckBtn');
  if (btn) {
    btn.addEventListener('click', async () => {
      haptic.medium();
      btn.textContent = 'Tekshirilmoqda...';
      btn.disabled = true;
      try {
        const status = await apiGet('/api/subscription');
        if (status.subscribed) {
          haptic.success();
          await boot();
        } else {
          renderSubscriptionRequired(status.channels || channels);
        }
      } catch (_) {
        btn.textContent = '✅ Tekshirish';
        btn.disabled = false;
      }
    });
  }
}

function heroHtml() {
  const featured = state.popularMovies[0] || state.allMovies[0];
  const total = state.allMovies.length;

  if (!featured) {
    return `
      <div class="hero scanline-wrap fade-in">
        <div class="hero-content">
          <div class="hero-eyebrow">● ONLINE — BAZA FAOL</div>
          <div class="hero-title">Minglab kino,<br>bitta terminal.</div>
          <div class="hero-sub">${total} ta film mavjud. Kod yoki nom bo'yicha qidiring, sevimlilarga qo'shing.</div>
        </div>
      </div>`;
  }

  const fav = isFavorite(featured.code);
  const backdrop = featured.poster_url ? `<img class="hero-backdrop" src="${escapeHtml(featured.poster_url)}" alt="" loading="lazy">` : '';
  return `
    <div class="hero hero-featured fade-in" data-hero-code="${escapeHtml(featured.code)}">
      ${backdrop}
      <div class="hero-content">
        <div class="hero-badge-row">
          ${featured.quality ? `<div class="hero-badge">${escapeHtml(featured.quality)}</div>` : ''}
          ${featured.year ? `<div class="hero-badge">${escapeHtml(featured.year)}</div>` : ''}
          <div class="hero-badge rating">👁 ${fmtViews(featured.views)}</div>
        </div>
        <div class="hero-eyebrow">🔥 BUGUNGI TANLOV</div>
        <div class="hero-title">${escapeHtml(featured.name)}</div>
        <div class="hero-sub">${escapeHtml((featured.description || `${total} ta film mavjud. Kod yoki nom bo'yicha qidiring.`).slice(0, 110))}</div>
        <div class="hero-actions">
          <button class="btn-primary hero-btn-play" id="heroPlayBtn">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
            Tomosha qilish
          </button>
          <button class="hero-btn-fav ${fav ? 'is-fav' : ''}" id="heroFavBtn">${fav ? '★' : '☆'}</button>
        </div>
      </div>
    </div>`;
}

function bindHeroEvents() {
  const heroEl = document.querySelector('[data-hero-code]');
  if (!heroEl) return;
  const code = heroEl.dataset.heroCode;

  const playBtn = document.getElementById('heroPlayBtn');
  if (playBtn) playBtn.addEventListener('click', () => sendMovieAction('open_movie', code));

  const favBtn = document.getElementById('heroFavBtn');
  if (favBtn) favBtn.addEventListener('click', (e) => {
    haptic.medium();
    const btn = e.currentTarget;
    toggleFavorite(code);
    const nowFav = isFavorite(code);
    btn.classList.toggle('is-fav', nowFav);
    btn.textContent = nowFav ? '★' : '☆';
    btn.classList.remove('fav-pop');
    void btn.offsetWidth;
    btn.classList.add('fav-pop');
    showToast(nowFav ? "⭐ Sevimlilarga qo'shildi" : '💔 Sevimlilardan olib tashlandi');
  });
}

let fadeThroughGeneration = 0;
function fadeThroughContent(renderFn) {
  const myGeneration = ++fadeThroughGeneration;
  els.mainContent.classList.add('content-fade-out');
  setTimeout(() => {
    if (myGeneration !== fadeThroughGeneration) return;

    renderFn();
    els.mainContent.classList.remove('content-fade-out');
    els.mainContent.classList.add('content-fade-in');
    setTimeout(() => {
      if (myGeneration === fadeThroughGeneration) {
        els.mainContent.classList.remove('content-fade-in');
      }
    }, 220);
  }, 140);
}

function renderHomeSmooth() {
  fadeThroughContent(renderHome);
}

function renderHome() {
  const genres = extractGenres(state.allMovies);
  const total = state.allMovies.length;

  const chipsHtml = genres.length ? `
    <div class="chip-row">
      <div class="chip ${!state.activeGenre ? 'active' : ''}" data-genre="">Hammasi</div>
      ${genres.map((g) => `<div class="chip ${state.activeGenre === g ? 'active' : ''}" data-genre="${escapeHtml(g)}">${escapeHtml(g)}</div>`).join('')}
    </div>` : '';

  let filteredGrid = state.allMovies;
  if (state.activeGenre) {
    filteredGrid = state.allMovies.filter((m) => {
      const list = Array.isArray(m.genres) ? m.genres : (m.genres ? [m.genres] : []);
      return list.includes(state.activeGenre);
    });
  }

  const recommended = buildRecommendations().slice(0, 10);

  const isFiltering = Boolean(state.activeGenre);

  els.mainContent.innerHTML = `
    ${heroHtml()}

    ${chipsHtml}

    ${(!isFiltering && state.popularMovies.length) ? `
    <div class="section">
      <div class="section-header">
        <div class="section-title"><span class="accent-bar"></span>${premiumEmoji('🔥 Trenddagi kinolar')}</div>
        <div class="section-count">${state.popularMovies.length} FILM</div>
      </div>
      ${marqueeRailHtml(state.popularMovies)}
    </div>` : ''}

    ${(!isFiltering && state.newMovies.length) ? `
    <div class="section">
      <div class="section-header">
        <div class="section-title"><span class="accent-bar"></span>${premiumEmoji("🆕 Yangi qo'shilganlar")}</div>
        <div class="section-count">${state.newMovies.length} FILM</div>
      </div>
      ${marqueeRailHtml(state.newMovies, { speed: 'new' })}
    </div>` : ''}

    ${(!isFiltering && recommended.length) ? `
    <div class="section">
      <div class="section-header">
        <div class="section-title"><span class="accent-bar"></span>${premiumEmoji('❤️ Siz uchun tavsiya')}</div>
        <div class="section-count">${recommended.length} FILM</div>
      </div>
      <div class="rail">${recommended.map((m, i) => cardHtml(m, i)).join('')}</div>
    </div>` : ''}

    <div class="section">
      <div class="section-header">
        <div class="section-title"><span class="accent-bar"></span>${state.activeGenre ? escapeHtml(state.activeGenre) : 'Barcha kinolar'}</div>
        <div class="section-count">${filteredGrid.length} FILM</div>
      </div>
      ${filteredGrid.length
        ? `<div class="grid">${filteredGrid.map((m, i) => cardHtml(m, i % 12)).join('')}</div>`
        : renderEmpty('Kinolar topilmadi', "Bu janrda hozircha kino yo'q.")}
    </div>`;

  bindCardClicks();
  bindHeroEvents();
  document.querySelectorAll('.chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      haptic.select();
      state.activeGenre = chip.dataset.genre || null;
      renderHomeSmooth();
    });
  });

  initMarquees();
}

function buildRecommendations() {
  if (!state.favorites.length) return [];
  const favMovies = state.allMovies.filter((m) => state.favorites.includes(m.code));
  const favGenres = new Set();
  favMovies.forEach((m) => (Array.isArray(m.genres) ? m.genres : (m.genres ? [m.genres] : [])).forEach((g) => favGenres.add(g)));
  if (!favGenres.size) return [];

  const scored = state.allMovies
    .filter((m) => !state.favorites.includes(m.code))
    .map((m) => {
      const list = Array.isArray(m.genres) ? m.genres : (m.genres ? [m.genres] : []);
      const matchCount = list.filter((g) => favGenres.has(g)).length;
      return { movie: m, matchCount };
    })
    .filter((entry) => entry.matchCount > 0)
    .sort((a, b) => b.matchCount - a.matchCount);

  return scored.map((entry) => entry.movie);
}

function renderTabSection(title, movies, emptyTitle, emptySub) {
  els.mainContent.innerHTML = `
    <div class="section" style="margin-top:18px;">
      <div class="section-header">
        <div class="section-title"><span class="accent-bar"></span>${premiumEmoji(title)}</div>
        <div class="section-count">${movies.length} FILM</div>
      </div>
      ${movies.length ? `<div class="grid">${movies.map((m, i) => cardHtml(m, i % 12)).join('')}</div>` : renderEmpty(emptyTitle, emptySub)}
    </div>`;
  bindCardClicks();
}

function renderGenres() {
  const genres = extractGenres(state.allMovies);
  const counts = {};
  state.allMovies.forEach((m) => {
    const list = Array.isArray(m.genres) ? m.genres : (m.genres ? [m.genres] : []);
    list.forEach((g) => { counts[g] = (counts[g] || 0) + 1; });
  });

  els.mainContent.innerHTML = `
    <div class="section" style="margin-top:18px;">
      <div class="section-header">
        <div class="section-title"><span class="accent-bar"></span>${premiumEmoji('🎭 Janrlar')}</div>
        <div class="section-count">${genres.length} TA</div>
      </div>
      ${genres.length ? `
      <div class="genre-grid">
        ${genres.map((g) => `
          <div class="genre-card stagger-item" data-genre="${escapeHtml(g)}">
            <div class="genre-card-icon">${genreIcon(g)}</div>
            <div class="genre-card-name">${escapeHtml(g)}</div>
            <div class="genre-card-count">${counts[g] || 0} ta kino</div>
          </div>`).join('')}
      </div>` : renderEmpty("Janrlar yo'q", 'Hozircha janr ma\'lumoti kiritilmagan.')}
    </div>`;

  document.querySelectorAll('.genre-card').forEach((card) => {
    card.addEventListener('click', () => {
      haptic.medium();
      state.activeGenre = card.dataset.genre;
      state.activeTab = 'home';
      els.navItems.forEach((item) => item.classList.toggle('active', item.dataset.tab === 'home'));
      renderHomeSmooth();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });
}

function renderFavorites() {
  let movies = state.allMovies.filter((m) => state.favorites.includes(m.code));

  if (state.favSort === 'name') {
    movies = [...movies].sort((a, b) => a.name.localeCompare(b.name));
  } else if (state.favSort === 'year') {
    movies = [...movies].sort((a, b) => (b.year || 0) - (a.year || 0));
  }
  if (state.favSort === 'added') {
    const order = state.favorites;
    movies = [...movies].sort((a, b) => order.indexOf(b.code) - order.indexOf(a.code));
  }

  const toolbar = `
    <div class="fav-toolbar">
      <div class="fav-toolbar-group">
        <div class="fav-toggle-btn ${state.favView === 'grid' ? 'active' : ''}" id="favViewGrid" title="Grid">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>
        </div>
        <div class="fav-toggle-btn ${state.favView === 'list' ? 'active' : ''}" id="favViewList" title="List">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
        </div>
      </div>
      <select class="fav-sort-select" id="favSortSelect">
        <option value="added" ${state.favSort === 'added' ? 'selected' : ''}>Qo'shilgan (yangi)</option>
        <option value="name" ${state.favSort === 'name' ? 'selected' : ''}>Nomi bo'yicha</option>
        <option value="year" ${state.favSort === 'year' ? 'selected' : ''}>Yili bo'yicha</option>
      </select>
    </div>`;

  if (!movies.length) {
    els.mainContent.innerHTML = `
      <div class="section" style="margin-top:18px;">
        <div class="section-header"><div class="section-title"><span class="accent-bar"></span>${premiumEmoji('❤️ Sevimlilar')}</div></div>
        ${renderEmpty("Sevimlilar bo'sh", "Kino ustidagi ☆ tugmasini bosib, sevimlilarga qo'shing.")}
      </div>`;
    return;
  }

  const body = state.favView === 'list'
    ? movies.map((m) => listRowHtml(m)).join('')
    : `<div class="grid" style="padding-top:2px;">${movies.map((m, i) => cardHtml(m, i % 12)).join('')}</div>`;

  els.mainContent.innerHTML = `
    <div class="section" style="margin-top:18px;">
      <div class="section-header">
        <div class="section-title"><span class="accent-bar"></span>${premiumEmoji('❤️ Sevimlilar')}</div>
        <div class="section-count">${movies.length} FILM</div>
      </div>
      ${toolbar}
      ${body}
    </div>`;

  document.getElementById('favViewGrid').addEventListener('click', () => { haptic.select(); state.favView = 'grid'; saveFavView('grid'); renderFavorites(); });
  document.getElementById('favViewList').addEventListener('click', () => { haptic.select(); state.favView = 'list'; saveFavView('list'); renderFavorites(); });
  document.getElementById('favSortSelect').addEventListener('change', (e) => { haptic.select(); state.favSort = e.target.value; renderFavorites(); });

  if (state.favView === 'list') {
    document.querySelectorAll('.list-row').forEach((row) => {
      row.addEventListener('click', (e) => {
        if (e.target.closest('.list-row-remove')) return;
        haptic.medium();
        openDetail(row.dataset.code);
      });
    });
    document.querySelectorAll('.list-row-remove').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const row = e.currentTarget.closest('.list-row');
        const code = row.dataset.code;
        row.classList.add('removing');
        haptic.medium();
        await toggleFavorite(code);
        setTimeout(() => renderFavorites(), 300);
      });
    });
  } else {
    bindCardClicks();
  }
}

function listRowHtml(movie) {
  return `
    <div class="list-row" data-code="${escapeHtml(movie.code)}">
      <div class="list-poster">${posterOrPlaceholder(movie)}</div>
      <div class="list-row-body">
        <div class="list-row-title">${escapeHtml(movie.name)}</div>
        <div class="list-row-meta">${movie.year || ''} ${movie.year ? '•' : ''} ${escapeHtml(movie.code)} • 👁 ${fmtViews(movie.views)}</div>
      </div>
      <div class="list-row-remove">✕</div>
    </div>`;
}

state.profile = state.profile || null;

async function fetchProfile() {
  if (state.profile) return state.profile;
  const headers = authHeaders();
  if (!headers) return null;
  try {
    const res = await fetch(API_BASE + '/api/profile', { headers });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data.authenticated) return null;
    state.profile = data;
    return data;
  } catch (_) {
    return null;
  }
}

function renderProfile() {
  renderProfileWith((tg && tg.initDataUnsafe && tg.initDataUnsafe.user) || null);
  fetchProfile().then((verified) => {
    if (verified && state.activeTab === 'profile') {
      renderProfileWith({
        first_name: verified.first_name,
        last_name: verified.last_name,
        photo_url: verified.photo_url,
        is_premium: verified.is_premium
      });
    }
  });
}

function renderProfileWith(user) {
  const name = user ? [user.first_name, user.last_name].filter(Boolean).join(' ').trim() : '';
  const displayName = name || 'Mehmon';
  const initials = name.split(' ').map((p) => p[0]).filter(Boolean).slice(0, 2).join('').toUpperCase() || '🎬';
  const avatarHtml = user && user.photo_url
    ? `<img src="${escapeHtml(user.photo_url)}" alt="">`
    : initials;

  const historyMovies = state.recentlyViewed
    .map((code) => state.allMovies.find((m) => m.code === code))
    .filter(Boolean)
    .slice(0, 10);

  els.mainContent.innerHTML = `
    <div class="profile-header fade-in">
      <div class="profile-avatar">${avatarHtml}</div>
      <div>
        <div class="profile-name">${escapeHtml(displayName)}</div>
        ${user && user.is_premium ? `<div class="profile-premium-badge">⭐ Telegram Premium</div>` : ''}
      </div>
    </div>
    <div class="profile-stats fade-in">
      <div class="profile-stat">
        <div class="profile-stat-value">${state.recentlyViewed.length}</div>
        <div class="profile-stat-label">Ko'rilgan</div>
      </div>
      <div class="profile-stat">
        <div class="profile-stat-value">${state.favorites.length}</div>
        <div class="profile-stat-label">Sevimli</div>
      </div>
      <div class="profile-stat">
        <div class="profile-stat-value">${state.allMovies.length}</div>
        <div class="profile-stat-label">Bazada</div>
      </div>
    </div>
    <div class="section">
      <div class="section-header">
        <div class="section-title"><span class="accent-bar"></span>Oxirgi ko'rilgan kinolar</div>
      </div>
      ${historyMovies.length
        ? `<div class="rail">${historyMovies.map((m, i) => cardHtml(m, i)).join('')}</div>`
        : renderEmpty("Tarix bo'sh", "Siz hali hech qanday kino ko'rmadingiz.")}
    </div>`;

  bindCardClicks();
}

function renderSearchResults() {
  const results = state.searchResults || [];
  els.searchResultsCount.style.display = 'block';
  els.searchResultsCount.textContent = `${results.length} TA NATIJA — "${state.searchQuery}"`;

  els.mainContent.innerHTML = results.length
    ? `<div class="grid" style="margin-top:14px;">${results.map((m, i) => cardHtml(m, i % 12)).join('')}</div>`
    : renderEmpty('Hech narsa topilmadi', `"${state.searchQuery}" bo'yicha kino topilmadi. Boshqa so'z bilan urinib ko'ring.`);

  bindCardClicks();
}

function bindCardClicks() {
  document.querySelectorAll('.card[data-code]').forEach((card) => {
    card.addEventListener('click', () => {
      haptic.medium();
      openDetail(card.dataset.code, card);
    });
  });
}

function withPosterTransition(cardEl, updateFn) {
  const posterImg = cardEl && cardEl.querySelector('.card-poster img');
  const supportsViewTransitions = typeof document.startViewTransition === 'function';

  if (!posterImg || !supportsViewTransitions) {
    updateFn();
    return;
  }

  posterImg.style.viewTransitionName = 'shared-poster';
  const transition = document.startViewTransition(() => {
    updateFn();
  });
  transition.finished.finally(() => {
    posterImg.style.viewTransitionName = '';
  });
}
async function openDetail(code, cardEl) {
  haptic.medium();

  const posterSrc = cardEl && cardEl.querySelector('.card-poster img')
    ? cardEl.querySelector('.card-poster img').src
    : null;

  const paintOpen = () => {
    els.detailOverlay.innerHTML = `
      <div class="detail-hero">
        <div class="parallax-target">
          ${posterSrc ? `<img src="${posterSrc}" alt="">` : '<div class="no-poster-lg">🎬</div>'}
        </div>
        <div class="detail-hero-fade"></div>
      </div>
      <div class="detail-loading">
        <div class="skeleton" style="width:64px;height:64px;border-radius:16px;"></div>
        <div style="font-family:var(--font-mono);color:var(--text-tertiary);font-size:12px;">YUKLANMOQDA...</div>
      </div>`;
    els.detailOverlay.classList.add('open');
  };

  if (cardEl) {
    withPosterTransition(cardEl, paintOpen);
  } else {
    paintOpen();
  }

  if (tg && tg.BackButton) {
    try {
      tg.BackButton.show();
      tg.BackButton.offClick(handleTelegramBack);
      tg.BackButton.onClick(handleTelegramBack);
    } catch (_) {}
  }

  try {
    const movie = await fetchMovie(code);
    saveRecentlyViewed(code);
    renderDetail(movie);
  } catch (err) {
    els.detailOverlay.innerHTML = `
      <div class="detail-error">
        <div class="state-icon">❌</div>
        <div class="state-title">Kino topilmadi</div>
        <div class="state-sub">${escapeHtml(err.message)}</div>
        <button class="btn-retry" id="detailCloseBtn">← Ortga qaytish</button>
      </div>`;
    document.getElementById('detailCloseBtn').addEventListener('click', closeDetail);
  }
}

function handleTelegramBack() { closeDetail(true); }

function closeDetail(viaBack) {
  haptic.medium();
  if (viaBack) {
    els.detailOverlay.classList.add('closing-slide');
    setTimeout(() => {
      els.detailOverlay.classList.remove('open', 'closing-slide');
    }, 260);
  } else {
    els.detailOverlay.classList.remove('open');
  }
  if (tg && tg.BackButton) {
    try { tg.BackButton.hide(); } catch (_) {}
  }
}

async function sendMovieAction(action, code) {
  if (!tg) {
    showToast('Bu tugma faqat Telegram ichida ishlaydi');
    return;
  }
  haptic.medium();
  const headers = Object.assign({ 'Content-Type': 'application/json' }, authHeaders() || {});
  try {
    const res = await fetch(API_BASE + '/api/deliver', {
      method: 'POST',
      headers,
      body: JSON.stringify({ action, code })
    });
    if (res.status === 403) {
      const body = await res.json().catch(() => ({}));
      if (body.error === 'subscription_required') {
        renderSubscriptionRequired(body.channels || []);
        return;
      }
    }
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      haptic.error();
      showToast(body.message || "❌ Yuborilmadi, qayta urinib ko'ring");
      return;
    }
    haptic.success();
    tg.close();
  } catch (_) {
    haptic.error();
    showToast("❌ Tarmoq xatosi, qayta urinib ko'ring");
  }
}

function shareMovie(movie) {
  haptic.medium();
  const botUsername = window.KINO_BOT_USERNAME || '';
  const link = botUsername
    ? `https://t.me/${botUsername}?start=movie_${encodeURIComponent(movie.code)}`
    : '';

  if (tg && typeof tg.switchInlineQuery === 'function') {
    try {
      tg.switchInlineQuery(movie.code, ['users', 'groups', 'channels']);
      return;
    } catch (_) { /* fall through */ }
  }
  if (link && navigator.share) {
    navigator.share({ title: movie.name, url: link }).catch(() => {});
    return;
  }
  if (link && navigator.clipboard) {
    navigator.clipboard.writeText(link).then(() => showToast('🔗 Havola nusxalandi')).catch(() => {});
  } else {
    showToast(`Kino kodi: ${movie.code}`);
  }
}

function renderDetail(movie) {
  const fav = isFavorite(movie.code);
  const genreTags = (Array.isArray(movie.genres) ? movie.genres : (movie.genres ? [movie.genres] : []))
    .map((g) => `<div class="detail-tag accent">${escapeHtml(g)}</div>`).join('');

  const specs = [
    ['Yil', movie.year],
    ['Davlat', movie.country],
    ['Til', movie.language],
    ['Sifat', movie.quality],
    ['Resolution', movie.resolution],
    ['Davomiyligi', movie.duration],
    ['Dublyaj', movie.dub_type],
    ['Yosh chegarasi', movie.age_rating]
  ].filter(([, v]) => v);

  const movieGenres = new Set(Array.isArray(movie.genres) ? movie.genres : (movie.genres ? [movie.genres] : []));
  const similar = movieGenres.size
    ? state.allMovies.filter((m) => {
        if (m.code === movie.code) return false;
        const list = Array.isArray(m.genres) ? m.genres : (m.genres ? [m.genres] : []);
        return list.some((g) => movieGenres.has(g));
      }).slice(0, 10)
    : [];
  const recommended = state.popularMovies.filter((m) => m.code !== movie.code && !similar.some((s) => s.code === m.code)).slice(0, 10);

  els.detailOverlay.innerHTML = `
    <div class="detail-hero">
      <div class="parallax-target">${posterOrPlaceholder(movie, 'lg')}</div>
      <div class="detail-hero-fade"></div>
      <div class="detail-back" id="detailBackBtn">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.4"><path d="m15 18-6-6 6-6"/></svg>
      </div>
      <div class="detail-code-badge">Kino kodi: ${escapeHtml(movie.code)}</div>
    </div>
    <div class="detail-body">
      <div class="detail-title">${escapeHtml(movie.name)}</div>
      ${movie.original_name ? `<div class="detail-original">${escapeHtml(movie.original_name)}</div>` : ''}
      <div class="detail-tags">${genreTags}</div>

      <div class="detail-actions">
        <button class="btn-primary" id="openBotBtn">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
          Tomosha qilish
        </button>
        <button class="btn-secondary ${fav ? 'is-fav' : ''}" id="favBtn">
          ${fav ? '★' : '☆'}
        </button>
        <!-- FIX: was a small fixed circle in the top-right corner of the
             hero, which on real devices sat directly under Telegram's own
             close/overflow-menu (⋮) control area — "mini appni yopishga 3
             nuqtani tagiga joylashib qolgan". Moved into the action row
             where it's unambiguously part of the app's own content, not
             overlapping any Telegram chrome. -->
        <button class="btn-secondary" id="detailShareBtn">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><path d="M16 6l-4-4-4 4"/><path d="M12 2v14"/></svg>
        </button>
      </div>

      ${movie.description ? `
      <div class="detail-section-title">Tavsif</div>
      <div class="detail-desc">${escapeHtml(movie.description)}</div>` : ''}

      ${specs.length ? `
      <div class="detail-section-title">Ma'lumotlar</div>
      <div class="spec-grid">
        ${specs.map(([label, value]) => `
          <div class="spec-item">
            <div class="spec-label">${escapeHtml(label)}</div>
            <div class="spec-value">${escapeHtml(value)}</div>
          </div>`).join('')}
      </div>` : ''}

      ${movie.actors ? `
      <div class="detail-section-title">Aktyorlar</div>
      <div class="detail-desc">${escapeHtml(fmtList(movie.actors))}</div>` : ''}

      ${movie.director ? `
      <div class="detail-section-title">Rejissyor</div>
      <div class="detail-desc">${escapeHtml(movie.director)}</div>` : ''}

      <div class="detail-section-title">Statistika</div>
      <div class="spec-grid">
        <div class="spec-item"><div class="spec-label">Ko'rishlar</div><div class="spec-value">👁 ${fmtViews(movie.views)}</div></div>
        ${movie.trailer_url ? `<div class="spec-item"><div class="spec-label">Treyler</div><div class="spec-value"><a href="${escapeHtml(movie.trailer_url)}" target="_blank" style="color:var(--neon-blue);text-decoration:none;">▶ Ko'rish</a></div></div>` : ''}
      </div>

      ${similar.length ? `
      <div class="detail-related">
        <div class="detail-section-title">O'xshash kinolar</div>
        <div class="rail" style="padding-left:0;padding-right:0;">${similar.map((m, i) => cardHtml(m, i)).join('')}</div>
      </div>` : ''}

      ${recommended.length ? `
      <div class="detail-related">
        <div class="detail-section-title">Tavsiya etilgan kinolar</div>
        <div class="rail" style="padding-left:0;padding-right:0;">${recommended.map((m, i) => cardHtml(m, i)).join('')}</div>
      </div>` : ''}
    </div>

    <div class="detail-actions-sticky">
      <button class="btn-download" id="downloadBtn">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
        Yuklab olish
      </button>
    </div>`;

  document.getElementById('detailBackBtn').addEventListener('click', () => closeDetail(true));
  document.getElementById('detailShareBtn').addEventListener('click', () => shareMovie(movie));
  document.getElementById('favBtn').addEventListener('click', (e) => {
    haptic.medium();
    const btn = e.currentTarget;
    toggleFavorite(movie.code);
    const nowFav = isFavorite(movie.code);
    btn.classList.toggle('is-fav', nowFav);
    btn.textContent = nowFav ? '★' : '☆';
    btn.classList.remove('fav-pop');
    void btn.offsetWidth;
    btn.classList.add('fav-pop');
    showToast(nowFav ? "⭐ Sevimlilarga qo'shildi" : '💔 Sevimlilardan olib tashlandi');
  });
  document.getElementById('openBotBtn').addEventListener('click', () => sendMovieAction('open_movie', movie.code));
  document.getElementById('downloadBtn').addEventListener('click', () => sendMovieAction('send_movie', movie.code));

  bindCardClicks();
}

let toastTimer = null;
function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2200);
}

function setActiveTab(tab) {
  state.activeTab = tab;
  els.navItems.forEach((item) => item.classList.toggle('active', item.dataset.tab === tab));

  if (tab === 'home') return fadeThroughContent(renderHome);
  if (tab === 'new') return fadeThroughContent(() => renderTabSection("🆕 Yangi kinolar", state.newMovies, "Hozircha kinolar yo'q", 'Admin hali kino yuklamagan.'));
  if (tab === 'popular') return fadeThroughContent(() => renderTabSection('🔥 Mashhur kinolar', state.popularMovies, "Hozircha statistika yo'q", "Hech kim hali kino ko'rmagan."));
  if (tab === 'favorites') return fadeThroughContent(renderFavorites);
  if (tab === 'genres') return fadeThroughContent(renderGenres);
  if (tab === 'profile') return fadeThroughContent(renderProfile);
  if (tab === 'search') {
    fadeThroughContent(renderHome);
    setTimeout(() => els.searchInput.focus(), 220);
    return;
  }
}

els.navItems.forEach((item, itemIndex) => {
  item.addEventListener('click', () => {
    haptic.select();
    playNavSound(item.dataset.tab);
    clearSearch();

    const prevIndex = Array.from(els.navItems).findIndex((el) => el.classList.contains('active'));
    const dir = prevIndex === -1 || itemIndex === prevIndex ? 0 : (itemIndex > prevIndex ? 1 : -1);
    item.style.setProperty('--nav-slide-dir', dir);
    item.classList.remove('nav-slide-in');
    void item.offsetWidth;
    item.classList.add('nav-slide-in');

    setActiveTab(item.dataset.tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
});

let searchDebounce = null;
els.searchInput.addEventListener('input', (e) => {
  const value = e.target.value;
  els.searchClear.classList.toggle('visible', value.length > 0);
  hideSuggestions();

  clearTimeout(searchDebounce);
  if (!value.trim()) {
    clearSearch();
    return;
  }
  searchDebounce = setTimeout(() => runSearch(value.trim()), 220);
});

els.searchInput.addEventListener('focus', () => {
  if (!els.searchInput.value.trim()) showSuggestions();
});
els.searchInput.addEventListener('blur', () => {
  setTimeout(hideSuggestions, 150);
});

els.searchClear.addEventListener('click', () => {
  haptic.medium();
  els.searchInput.value = '';
  els.searchClear.classList.remove('visible');
  clearSearch();
});

function trendingQueries() {
  return state.popularMovies.slice(0, 5).map((m) => m.name);
}

function showSuggestions() {
  const trending = trendingQueries();
  const recent = state.recentSearches;

  if (!trending.length && !recent.length) {
    els.searchSuggest.innerHTML = `<div class="suggest-empty">Qidiruv tarixi bo'sh</div>`;
  } else {
    els.searchSuggest.innerHTML = `
      ${recent.length ? `
        <div class="suggest-label-row">
          <div class="suggest-label">Oxirgi qidiruvlar</div>
          <div class="suggest-clear" id="clearSearchHistoryBtn">Tozalash</div>
        </div>
        ${recent.map((q) => `
          <div class="suggest-row" data-query="${escapeHtml(q)}">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 15"/></svg>
            <span>${escapeHtml(q)}</span>
          </div>`).join('')}
      ` : ''}
      ${trending.length ? `
        <div class="suggest-label">🔥 Trend qidiruvlar</div>
        ${trending.map((q) => `
          <div class="suggest-row trending" data-query="${escapeHtml(q)}">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M23 6l-9.5 9.5-5-5L1 18"/></svg>
            <span>${escapeHtml(q)}</span>
          </div>`).join('')}
      ` : ''}`;
  }

  els.searchSuggest.style.display = 'block';
  document.querySelectorAll('.suggest-row').forEach((row) => {
    row.addEventListener('mousedown', (e) => e.preventDefault());
    row.addEventListener('click', () => {
      haptic.medium();
      const q = row.dataset.query;
      els.searchInput.value = q;
      els.searchClear.classList.add('visible');
      hideSuggestions();
      runSearch(q);
    });
  });

  const clearBtn = document.getElementById('clearSearchHistoryBtn');
  if (clearBtn) {
    clearBtn.addEventListener('mousedown', (e) => e.preventDefault());
    clearBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      haptic.medium();
      state.recentSearches = [];
      try { localStorage.removeItem('kino_recent_searches'); } catch (_) {}
      deviceStorageSet('kino_recent_searches', JSON.stringify([]));
      showToast("🗑 Qidiruv tarixi tozalandi");
      showSuggestions();
    });
  }
}

function hideSuggestions() {
  els.searchSuggest.style.display = 'none';
}

async function runSearch(query) {
  state.searchQuery = query;
  try {
    const results = await fetchSearch(query);
    if (els.searchInput.value.trim() !== query) return;
    state.searchResults = results;
    saveRecentSearch(query);
    renderSearchResults();
  } catch (err) {
    if (els.searchInput.value.trim() !== query) return;
    els.searchResultsCount.style.display = 'none';
    renderError(err.message, () => runSearch(query));
  }
}

function clearSearch() {
  state.searchQuery = '';
  state.searchResults = null;
  els.searchResultsCount.style.display = 'none';
  hideSuggestions();
  setActiveTab(state.activeTab === 'search' ? 'home' : state.activeTab);
}

(function setupPullToRefresh() {
  let startY = null;
  let pulling = false;
  const indicator = document.createElement('div');
  indicator.className = 'pull-indicator';
  indicator.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 1 1-3-6.7"/></svg>';
  document.body.insertBefore(indicator, document.body.firstChild);

  document.addEventListener('touchstart', (e) => {
    if (window.scrollY <= 0) startY = e.touches[0].clientY;
  }, { passive: true });

  document.addEventListener('touchmove', (e) => {
    if (startY === null) return;
    const dy = e.touches[0].clientY - startY;
    pulling = dy > 60 && window.scrollY <= 0;
    indicator.classList.toggle('visible', dy > 20 && window.scrollY <= 0);
  }, { passive: true });

  document.addEventListener('touchend', () => {
    if (pulling) {
      haptic.medium();
      boot();
    }
    indicator.classList.remove('visible');
    startY = null;
    pulling = false;
  });
})();

async function boot() {
  const splashShownAt = Date.now();

  if (!navigator.onLine) {
    renderOffline();
    hideSplash(splashShownAt);
    return;
  }

  state.loading = true;
  renderLoading();

  try {
    await hydratePersistedState();
    await Promise.all([fetchHome(), syncFavoritesFromServer()]);
    els.movieCountPill.textContent = `${state.allMovies.length} FILM`;
    state.loading = false;
    setActiveTab(state.activeTab === 'search' ? 'home' : state.activeTab);
    startGyroscope();
    setTimeout(maybePromptHomeScreen, 4000);
    hideSplash(splashShownAt);
  } catch (err) {
    state.loading = false;
    if (err.message === 'subscription_required') { hideSplash(splashShownAt); return; }
    renderError(err.message, boot);
    hideSplash(splashShownAt);
  }
}

const SPLASH_MIN_MS = 2000;
function hideSplash(shownAt) {
  if (!els.splashScreen) return;
  const elapsed = Date.now() - (shownAt || 0);
  const remaining = Math.max(0, SPLASH_MIN_MS - elapsed);
  setTimeout(() => {
    if (!els.splashScreen) return;
    els.splashScreen.classList.add('splash-hidden');
    setTimeout(() => { if (els.splashScreen) els.splashScreen.remove(); }, 550);
  }, remaining);
}

window.addEventListener('online', () => { if (state.error) boot(); });
window.addEventListener('offline', renderOffline);

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && !state.loading) {
    syncFavoritesFromServer().then(() => {
      if (state.activeTab === 'favorites') renderFavorites();
    });
  }
});

boot();
