'use strict';

const https = require('https');
const { Telegraf } = require('telegraf');
const { getConfig } = require('../config/botConfig');
const { logger } = require('./logger');

const CACHE_TTL_MS = 30 * 60 * 1000;
const fileUrlCache = new Map();

let telegramClient = null;
function getTelegramClient() {
  if (!telegramClient) {
    const { BOT_TOKEN } = getConfig();
    telegramClient = new Telegraf(BOT_TOKEN).telegram;
  }
  return telegramClient;
}

async function resolveFileUrl(fileId) {
  const cached = fileUrlCache.get(fileId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.url;
  }

  const telegram = getTelegramClient();
  const link = await telegram.getFileLink(fileId);
  const url = link.href || String(link);

  fileUrlCache.set(fileId, { url, expiresAt: Date.now() + CACHE_TTL_MS });
  return url;
}

async function streamPoster(fileId, res) {
  let fileUrl;
  try {
    fileUrl = await resolveFileUrl(fileId);
  } catch (err) {
    logger.warn('poster_proxy', 'Fayl havolasini olib bo\'lmadi', { error: err.message, fileId });
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Poster topilmadi');
    return;
  }

  https.get(fileUrl, (upstream) => {
    if (upstream.statusCode !== 200) {
      res.writeHead(502, { 'Content-Type': 'text/plain' });
      res.end('Poster olib bo\'lmadi');
      upstream.resume();
      return;
    }
    res.writeHead(200, {
      'Content-Type': upstream.headers['content-type'] || 'image/jpeg',
      'Cache-Control': 'public, max-age=1800'
    });
    upstream.pipe(res);
  }).on('error', (err) => {
    logger.warn('poster_proxy', 'Poster oqimida xato', { error: err.message, fileId });
    if (!res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'text/plain' });
    }
    res.end('Poster olib bo\'lmadi');
  });
}

module.exports = { streamPoster };
