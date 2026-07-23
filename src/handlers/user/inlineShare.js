'use strict';

const moviesRepo = require('../../database/moviesRepo');
const { orDash, truncate } = require('../../utils/formatters');
const { logger } = require('../../services/logger');

async function handleInlineQuery(ctx) {
  const query = (ctx.inlineQuery.query || '').trim();

  try {
    if (!query) {
      return ctx.answerInlineQuery([], { cache_time: 5 });
    }

    const movie = await moviesRepo.getByCode(query);
    if (!movie || movie.is_active === false) {
      return ctx.answerInlineQuery([], { cache_time: 5 });
    }

    const botInfo = ctx.botInfo;
    const deepLink = botInfo && botInfo.username
      ? `https://t.me/${botInfo.username}?start=movie_${encodeURIComponent(movie.code)}`
      : undefined;

    const description = [
      orDash(movie.year),
      Array.isArray(movie.genres) ? movie.genres.join(', ') : orDash(movie.genres)
    ].filter(Boolean).join(' • ');

    const caption = `🎬 <b>${escapeHtml(movie.name)}</b>\n` +
      `🗓 ${orDash(movie.year)}   📀 ${orDash(movie.quality)}\n\n` +
      `${truncate(movie.description || '', 300)}\n\n` +
      `🔑 Kod: <code>${escapeHtml(movie.code)}</code>`;

    const result = movie.poster_id
      ? {
        type: 'photo',
        id: movie.code,
        photo_file_id: movie.poster_id,
        title: movie.name,
        description,
        caption,
        parse_mode: 'HTML',
        reply_markup: deepLink ? shareKeyboard(deepLink) : undefined
      }
      : {
        type: 'article',
        id: movie.code,
        title: movie.name,
        description,
        input_message_content: { message_text: caption, parse_mode: 'HTML' },
        reply_markup: deepLink ? shareKeyboard(deepLink) : undefined
      };

    await ctx.answerInlineQuery([result], { cache_time: 30 });
  } catch (err) {
    logger.error('inline_query', `So'rov qayta ishlanmadi: ${err.message}`, { userId: ctx.from.id });
    await ctx.answerInlineQuery([], { cache_time: 5 }).catch(() => {});
  }
}

function shareKeyboard(deepLink) {
  return { inline_keyboard: [[{ text: "🎬 Kinoni ko'rish", url: deepLink }]] };
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

module.exports = { handleInlineQuery };
