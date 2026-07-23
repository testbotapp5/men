'use strict';

const moviesRepo = require('../../database/moviesRepo');
const { sendMovieCard, deliverMovieFile } = require('./movieView');
const { safeHandler } = require('../../utils/asyncWrapper');
const { replyT } = require('../../utils/replyHelpers');

async function handleWebAppData(ctx) {
  const raw = ctx.webAppData && typeof ctx.webAppData.data === 'function'
    ? ctx.webAppData.data()
    : (ctx.message && ctx.message.web_app_data && ctx.message.web_app_data.data);

  if (!raw) return;

  let payload;
  try {
    payload = JSON.parse(raw);
  } catch (_) {
    return;
  }

  if (!payload || typeof payload !== 'object') return;

  if (payload.action === 'open_movie' && payload.code) {
    const movie = await moviesRepo.getByCode(payload.code);
    if (!movie) {
      return replyT(ctx, 'movie_not_found', { code: payload.code });
    }
    return sendMovieCard(ctx, movie);
  }

  if (payload.action === 'send_movie' && payload.code) {
    const movie = await moviesRepo.getByCode(payload.code);
    if (!movie) {
      return replyT(ctx, 'movie_not_found', { code: payload.code });
    }
    return deliverMovieFile(ctx, movie);
  }
}

module.exports = { handleWebAppData: safeHandler('mini_app_bridge', handleWebAppData) };
