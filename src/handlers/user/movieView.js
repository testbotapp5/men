'use strict';

const moviesRepo = require('../../database/moviesRepo');
const usersRepo = require('../../database/usersRepo');
const { sanitizeUserHtml } = require('../../messages/templateEngine');
const { getMovieCardKeyboard } = require('../../keyboards/movieKeyboards');
const movieService = require('../../services/movieService');
const { safeHandler } = require('../../utils/asyncWrapper');
const { replyT } = require('../../utils/replyHelpers');

function fieldLine(icon, label, value) {
  if (value === null || value === undefined) return '';
  const str = Array.isArray(value) ? value.join(', ') : String(value);
  if (str.trim() === '') return '';
  return `${icon} ${label}: ${sanitizeUserHtml(str)}\n`;
}

function buildMovieCardText(movie) {
  const lines = [];

  lines.push(`🎬 <b>${sanitizeUserHtml(movie.name)}</b>\n`);
  if (movie.original_name) {
    lines.push(`🎞 Original nomi: ${sanitizeUserHtml(movie.original_name)}\n`);
  }
  lines.push('\n');

  lines.push(fieldLine('🗓', 'Yil', movie.year));
  lines.push(fieldLine('🌍', 'Davlat', movie.country));
  lines.push(fieldLine('🗣', 'Til', movie.language));
  lines.push(fieldLine('🎭', 'Janr', movie.genres));
  lines.push(fieldLine('⏱', 'Davomiyligi', movie.duration));

  const qualityParts = [movie.quality, movie.resolution].filter((v) => v !== null && v !== undefined && String(v).trim() !== '');
  if (qualityParts.length > 0) {
    lines.push(`📀 Sifat: ${qualityParts.map((v) => sanitizeUserHtml(v)).join(' ')}\n`);
  }

  if (movie.dub_type) {
    lines.push(`🎙 ${sanitizeUserHtml(movie.dub_type)}\n`);
  }

  if (movie.description) {
    lines.push(`\n📝 ${sanitizeUserHtml(movie.description)}\n`);
  }

  const actorsDirectorLines = [
    fieldLine('👥', 'Aktyorlar', movie.actors),
    fieldLine('🎬', 'Rejissyor', movie.director)
  ].filter(Boolean);
  if (actorsDirectorLines.length > 0) {
    lines.push('\n' + actorsDirectorLines.join(''));
  }

  lines.push(`\n👁 Ko'rishlar: ${movie.views || 0}\n`);
  lines.push(`🔑 Kod: <code>${movie.code}</code>`);

  return lines.join('');
}

async function sendMovieCard(ctxOrTarget, movie) {
  const { telegram, userId } = normalizeTarget(ctxOrTarget);

  const favorites = await usersRepo.getFavorites(userId);
  const isFavorite = favorites.includes(movie.code);

  const text = buildMovieCardText(movie);
  const keyboard = getMovieCardKeyboard(movie, isFavorite);

  if (movie.poster_id) {
    await telegram.sendPhoto(userId, movie.poster_id, {
      caption: text,
      parse_mode: 'HTML',
      protect_content: true,
      ...keyboard
    });
  } else {
    await telegram.sendMessage(userId, text, { parse_mode: 'HTML', protect_content: true, ...keyboard });
  }
}

async function deliverMovieFile(ctxOrTarget, movie) {
  const { telegram, userId } = normalizeTarget(ctxOrTarget);
  const yearSuffix = movie.year ? ` (${movie.year})` : '';
  await telegram.sendVideo(userId, movie.file_id, {
    caption: `🎬 ${sanitizeUserHtml(movie.name)}${yearSuffix} — <code>${movie.code}</code>`,
    parse_mode: 'HTML',
    protect_content: true
  });
  await movieService.registerView(movie.code);
}

function normalizeTarget(ctxOrTarget) {
  if (ctxOrTarget && ctxOrTarget.telegram && ctxOrTarget.userId) {
    return ctxOrTarget;
  }
  return { telegram: ctxOrTarget.telegram, userId: ctxOrTarget.from.id };
}

async function handleSendMovie(ctx) {
  const code = ctx.callbackQuery.data.split(':')[2];
  const movie = await moviesRepo.getByCode(code);

  await ctx.answerCbQuery();

  if (!movie) {
    return replyT(ctx, 'movie_not_found', { code });
  }

  await deliverMovieFile(ctx, movie);
}

async function handleViewMovie(ctx) {
  const code = ctx.callbackQuery.data.split(':')[2];
  const movie = await moviesRepo.getByCode(code);

  await ctx.answerCbQuery();

  if (!movie) {
    return replyT(ctx, 'movie_not_found', { code });
  }

  await sendMovieCard(ctx, movie);
}

module.exports = {
  sendMovieCard,
  deliverMovieFile,
  handleSendMovie: safeHandler('movie_view', handleSendMovie),
  handleViewMovie: safeHandler('movie_view', handleViewMovie)
};
