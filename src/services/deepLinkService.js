'use strict';

const moviesRepo = require('../database/moviesRepo');

function getStartPayload(ctx) {
  const payload = ctx.startPayload;
  return payload ? String(payload).trim() : '';
}

async function resolveMovieFromPayload(payload) {
  if (!payload) return null;

  let code = payload;
  if (payload.startsWith('movie_')) {
    code = payload.slice('movie_'.length);
  }
  if (!code) return null;

  const movie = await moviesRepo.getByCode(code);
  return movie || null;
}

module.exports = { getStartPayload, resolveMovieFromPayload };
