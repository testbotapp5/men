'use strict';

const http = require('http');
const url = require('url');
const fs = require('fs');
const path = require('path');
const moviesRepo = require('../database/moviesRepo');
const statsService = require('../services/statsService');
const { logger } = require('../services/logger');
const posterProxyService = require('../services/posterProxyService');
const usersRepo = require('../database/usersRepo');
const { verifyInitData } = require('../services/webAppAuthService');
const { getBotUsername } = require('../services/botIdentity');
const subscriptionService = require('../services/subscriptionService');
const { resolveChannelUrl } = require('../keyboards/subscriptionKeyboard');

const MINIAPP_DIR = path.join(__dirname, '..', '..', 'miniapp');

const STATIC_MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8'
});

function serveStaticFile(req, res, pathname) {
  const relativePath = pathname === '/' ? 'index.html' : pathname.replace(/^\//, '');
  const resolvedPath = path.normalize(path.join(MINIAPP_DIR, relativePath));

  if (!resolvedPath.startsWith(MINIAPP_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.readFile(resolvedPath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      return res.end('Not found');
    }
    const ext = path.extname(resolvedPath);
    const mimeType = STATIC_MIME_TYPES[ext] || 'application/octet-stream';

    if (relativePath === 'index.html') {
      const injected = content.toString('utf8').replace(
        '<script src="app.js"></script>',
        `<script>window.KINO_BOT_USERNAME = ${JSON.stringify(getBotUsername())};</script>\n<script src="app.js"></script>`
      );
      res.writeHead(200, { 'Content-Type': mimeType });
      return res.end(injected);
    }

    res.writeHead(200, { 'Content-Type': mimeType });
    res.end(content);
  });
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization'
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS });
  res.end(body);
}

function publicMovieView(movie) {
  const { uploaded_by, ...publicFields } = movie;
  if (movie.poster_id && !publicFields.poster_url) {
    publicFields.poster_url = `/api/poster/${encodeURIComponent(movie.code)}`;
  }
  return publicFields;
}

async function handleListMovies(req, res, query) {
  const userId = verifyRequestUser(req);
  if (!(await enforceSubscription(req, res, userId))) return;

  const all = await moviesRepo.getAll();
  let movies = Object.values(all).filter((m) => m.is_active !== false);

  if (query.sort === 'popular') {
    movies = movies.sort((a, b) => (b.views || 0) - (a.views || 0));
  } else if (query.sort === 'newest') {
    const cutoff = Date.now() - moviesRepo.NEW_MOVIE_WINDOW_MS;
    movies = movies
      .filter((m) => new Date(m.uploaded_at).getTime() >= cutoff)
      .sort((a, b) => new Date(b.uploaded_at) - new Date(a.uploaded_at));
  }

  const limit = Math.min(parseInt(query.limit, 10) || 60, 200);
  movies = movies.slice(0, limit);

  sendJson(res, 200, { movies: movies.map(publicMovieView) });
}

async function handleSearchMovies(req, res, query) {
  const userId = verifyRequestUser(req);
  if (!(await enforceSubscription(req, res, userId))) return;

  const q = (query.q || '').trim();
  if (!q) {
    return sendJson(res, 200, { movies: [] });
  }
  const results = await moviesRepo.search(q, 50);
  sendJson(res, 200, { movies: results.map(publicMovieView) });
}

async function handleGetMovie(req, res, code) {
  const userId = verifyRequestUser(req);
  if (!(await enforceSubscription(req, res, userId))) return;

  const movie = await moviesRepo.getByCode(code);
  if (!movie) {
    return sendJson(res, 404, { error: 'Kino topilmadi' });
  }
  sendJson(res, 200, { movie: publicMovieView(movie) });
}

async function handlePoster(req, res, code) {
  const userId = verifyRequestUser(req);
  if (!(await enforceSubscription(req, res, userId))) return;

  const movie = await moviesRepo.getByCode(code);
  if (!movie || !movie.poster_id) {
    res.writeHead(404, { 'Content-Type': 'text/plain', ...CORS_HEADERS });
    return res.end('Poster topilmadi');
  }
  await posterProxyService.streamPoster(movie.poster_id, res);
}

async function handleSubscriptionStatus(req, res) {
  const userId = verifyRequestUser(req);
  if (!userId) {
    return sendJson(res, 401, { error: 'Avtorizatsiya talab qilinadi' });
  }

  const admins = await require('../database/adminsRepo').getAll();
  const { SUPER_ADMIN_ID } = require('../config/botConfig').getConfig();
  const isAdmin = String(userId) === String(SUPER_ADMIN_ID) || Object.prototype.hasOwnProperty.call(admins, String(userId));
  if (isAdmin) {
    return sendJson(res, 200, { subscribed: true, channels: [] });
  }

  const result = await checkMiniAppSubscription(userId);
  sendJson(res, 200, {
    subscribed: result.subscribed,
    channels: result.missing.map(publicChannelView)
  });
}

async function handleProfile(req, res) {
  const header = req.headers['authorization'] || '';
  const initData = header.startsWith('tma ') ? header.slice(4) : '';
  const user = verifyInitData(initData);

  if (!user) {
    return sendJson(res, 401, { error: 'Avtorizatsiya talab qilinadi', authenticated: false });
  }

  sendJson(res, 200, {
    authenticated: true,
    id: user.id,
    first_name: user.first_name || '',
    last_name: user.last_name || '',
    username: user.username || null,
    photo_url: user.photo_url || null,
    is_premium: Boolean(user.is_premium),
    language_code: user.language_code || null
  });
}

async function handleStats(req, res) {
  const stats = await statsService.collectFullStats();
  sendJson(res, 200, {
    totalMovies: stats.totalMovies,
    totalViews: stats.totalViews,
    totalUsers: stats.totalUsers
  });
}

function readJsonBody(req, maxBytes = 8192) {
  return new Promise((resolve, reject) => {
    let data = '';
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('So\'rov tanasi juda katta'));
        req.destroy();
        return;
      }
      data += chunk;
    });
    req.on('end', () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch (err) {
        reject(new Error('Noto\'g\'ri JSON'));
      }
    });
    req.on('error', reject);
  });
}

function verifyRequestUser(req) {
  const header = req.headers['authorization'] || '';
  const initData = header.startsWith('tma ') ? header.slice(4) : '';
  const user = verifyInitData(initData);
  return user ? user.id : null;
}

let telegramClient = null;
function setTelegramClient(telegram) {
  telegramClient = telegram;
}

async function checkMiniAppSubscription(userId) {
  if (!telegramClient) {
    return { subscribed: false, missing: [] };
  }
  return subscriptionService.checkSubscription(telegramClient, userId, 'miniapp');
}

function publicChannelView(channel) {
  return {
    id: channel.id,
    title: channel.title,
    type: channel.type || 'public',
    url: resolveChannelUrl(channel)
  };
}

async function enforceSubscription(req, res, userId) {
  if (!userId) return true;

  const admins = await require('../database/adminsRepo').getAll();
  const { SUPER_ADMIN_ID } = require('../config/botConfig').getConfig();
  const isAdmin = String(userId) === String(SUPER_ADMIN_ID) || Object.prototype.hasOwnProperty.call(admins, String(userId));
  if (isAdmin) return true;

  const result = await checkMiniAppSubscription(userId);
  if (result.subscribed) return true;

  sendJson(res, 403, {
    error: 'subscription_required',
    message: 'Botdan foydalanish uchun quyidagi kanallarga a\'zo bo\'ling',
    channels: result.missing.map(publicChannelView)
  });
  return false;
}

async function handleGetFavorites(req, res) {
  const userId = verifyRequestUser(req);
  if (!userId) {
    return sendJson(res, 401, { error: 'Avtorizatsiya talab qilinadi' });
  }
  if (!(await enforceSubscription(req, res, userId))) return;
  const favoriteCodes = await usersRepo.getFavorites(userId);
  const all = await moviesRepo.getAll();
  const movies = favoriteCodes.map((code) => all[code]).filter(Boolean).map(publicMovieView);
  sendJson(res, 200, { movies });
}

async function handleAddFavoriteApi(req, res) {
  const userId = verifyRequestUser(req);
  if (!userId) {
    return sendJson(res, 401, { error: 'Avtorizatsiya talab qilinadi' });
  }
  if (!(await enforceSubscription(req, res, userId))) return;
  const body = await readJsonBody(req);
  const code = String(body.code || '').trim();
  if (!code) return sendJson(res, 400, { error: 'code majburiy' });

  const movie = await moviesRepo.getByCode(code);
  if (!movie) return sendJson(res, 404, { error: 'Kino topilmadi' });

  await ensureUserRecord(req, userId);
  await usersRepo.addFavorite(userId, movie.code);
  sendJson(res, 200, { ok: true });
}

async function ensureUserRecord(req, userId) {
  const existing = await usersRepo.getUser(userId);
  if (existing) return;

  const header = req.headers['authorization'] || '';
  const initData = header.startsWith('tma ') ? header.slice(4) : '';
  const user = verifyInitData(initData);
  await usersRepo.upsertUser({
    id: userId,
    first_name: (user && user.first_name) || '',
    last_name: (user && user.last_name) || '',
    username: (user && user.username) || '',
    language_code: (user && user.language_code) || 'uz'
  });
}

async function handleRemoveFavoriteApi(req, res, code) {
  const userId = verifyRequestUser(req);
  if (!userId) {
    return sendJson(res, 401, { error: 'Avtorizatsiya talab qilinadi' });
  }
  if (!(await enforceSubscription(req, res, userId))) return;
  await usersRepo.removeFavorite(userId, code);
  sendJson(res, 200, { ok: true });
}

async function handleDeliverMovie(req, res) {
  const userId = verifyRequestUser(req);
  if (!userId) {
    return sendJson(res, 401, { error: 'Avtorizatsiya talab qilinadi' });
  }
  if (!(await enforceSubscription(req, res, userId))) return;
  if (!telegramClient) {
    return sendJson(res, 503, { error: "Bot hozircha ulanmagan, birozdan so'ng qayta urinib ko'ring" });
  }

  const body = await readJsonBody(req);
  const action = body && body.action;
  const code = body && body.code;
  if (!code || (action !== 'open_movie' && action !== 'send_movie')) {
    return sendJson(res, 400, { error: "Noto'g'ri so'rov: action yoki code yetishmayapti" });
  }

  const movie = await moviesRepo.getByCode(code);
  if (!movie) {
    return sendJson(res, 404, { error: 'Kino topilmadi' });
  }

  await ensureUserRecord(req, userId);

  const { sendMovieCard, deliverMovieFile } = require('../handlers/user/movieView');
  const target = { telegram: telegramClient, userId };

  try {
    if (action === 'open_movie') {
      await sendMovieCard(target, movie);
    } else {
      await deliverMovieFile(target, movie);
    }
  } catch (err) {
    logger.warn('mini_app_deliver', `Kino yetkazib berilmadi: ${err.message}`, { userId, code });
    return sendJson(res, 502, {
      error: 'delivery_failed',
      message: "Kino botga yuborilmadi. Avval botni ochib /start bosing, so'ng qayta urinib ko'ring."
    });
  }

  sendJson(res, 200, { ok: true });
}

function createRequestHandler() {
  return async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, CORS_HEADERS);
      return res.end();
    }

    const parsed = url.parse(req.url, true);
    const pathname = parsed.pathname;
    const query = parsed.query;

    try {
      if (req.method === 'GET' && pathname === '/api/movies') {
        return await handleListMovies(req, res, query);
      }
      if (req.method === 'GET' && pathname === '/api/movies/search') {
        return await handleSearchMovies(req, res, query);
      }
      if (req.method === 'GET' && pathname === '/api/stats') {
        return await handleStats(req, res);
      }
      if (req.method === 'GET' && pathname === '/api/subscription') {
        return await handleSubscriptionStatus(req, res);
      }
      if (req.method === 'GET' && pathname === '/api/profile') {
        return await handleProfile(req, res);
      }
      const movieMatch = pathname.match(/^\/api\/movies\/([a-zA-Z0-9_-]+)$/);
      if (req.method === 'GET' && movieMatch) {
        return await handleGetMovie(req, res, movieMatch[1]);
      }

      const posterMatch = pathname.match(/^\/api\/poster\/([a-zA-Z0-9_-]+)$/);
      if (req.method === 'GET' && posterMatch) {
        return await handlePoster(req, res, posterMatch[1]);
      }

      if (req.method === 'GET' && pathname === '/api/favorites') {
        return await handleGetFavorites(req, res);
      }
      if (req.method === 'POST' && pathname === '/api/favorites') {
        return await handleAddFavoriteApi(req, res);
      }
      const favMatch = pathname.match(/^\/api\/favorites\/([a-zA-Z0-9_-]+)$/);
      if (req.method === 'DELETE' && favMatch) {
        return await handleRemoveFavoriteApi(req, res, favMatch[1]);
      }
      if (req.method === 'POST' && pathname === '/api/deliver') {
        return await handleDeliverMovie(req, res);
      }

      if (req.method === 'GET' && !pathname.startsWith('/api/')) {
        return serveStaticFile(req, res, pathname);
      }

      sendJson(res, 404, { error: 'Endpoint topilmadi' });
    } catch (err) {
      logger.error('api', 'API so\'rovida xato', { error: err, path: pathname });
      sendJson(res, 500, { error: 'Server xatosi' });
    }
  };
}

function startApiServer(port) {
  const server = http.createServer(createRequestHandler());
  server.listen(port);
  return server;
}

module.exports = { startApiServer, setTelegramClient };
