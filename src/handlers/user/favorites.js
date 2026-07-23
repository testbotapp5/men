'use strict';

const usersRepo = require('../../database/usersRepo');
const moviesRepo = require('../../database/moviesRepo');
const { t } = require('../../messages/messageStore');
const { buildRankedListWithNumberGrid } = require('../../keyboards/paginationKeyboard');
const { styledButton } = require('../../keyboards/commonButtons');
const { escapeHtmlValue: escapeHtml } = require('../../messages/templateEngine');
const { orDash } = require('../../utils/formatters');
const { CALLBACK } = require('../../config/constants');
const { safeHandler } = require('../../utils/asyncWrapper');
const { replyT, replaceScreen } = require('../../utils/replyHelpers');

async function handleFavoritesList(ctx, page = 1) {
  const isCallback = Boolean(ctx.callbackQuery);
  if (isCallback) await ctx.answerCbQuery();

  const favoriteCodes = await usersRepo.getFavorites(ctx.from.id);
  if (favoriteCodes.length === 0) {
    return replyT(ctx, 'favorites_empty');
  }

  const allMovies = await moviesRepo.getAll();
  const favorites = favoriteCodes
    .map((code) => allMovies[code])
    .filter(Boolean);

  if (favorites.length === 0) {
    return replyT(ctx, 'favorites_empty');
  }

  const header = await t('favorites_header', { count: favorites.length });
  const { text, keyboard } = buildRankedListWithNumberGrid({
    items: favorites,
    page,
    header,
    lineFn: (m) => `${escapeHtml(m.name)} (${orDash(m.year)})`,
    pageCallbackPrefix: CALLBACK.FAV_LIST_PAGE,
    extraRows: [[styledButton('Bosh menyu', CALLBACK.MAIN_MENU, { style: 'danger', iconEmojiKey: 'HOME' })]]
  });

  await replaceScreen(ctx, text, keyboard);
}

async function handleFavoritesPageChange(ctx) {
  const page = parseInt(ctx.callbackQuery.data.split(':')[3], 10) || 1;
  return handleFavoritesList(ctx, page);
}

async function handleAddFavorite(ctx) {
  const code = ctx.callbackQuery.data.split(':')[2];
  const movie = await moviesRepo.getByCode(code);

  if (!movie) {
    await ctx.answerCbQuery('❌ Kino topilmadi');
    return;
  }

  await usersRepo.addFavorite(ctx.from.id, code);
  await ctx.answerCbQuery('⭐️ Sevimlilarga qo\'shildi!');
  await refreshMovieCardFavoriteButton(ctx, movie, true);
}

async function handleRemoveFavorite(ctx) {
  const code = ctx.callbackQuery.data.split(':')[2];
  const movie = await moviesRepo.getByCode(code);

  await usersRepo.removeFavorite(ctx.from.id, code);
  await ctx.answerCbQuery('💔 Sevimlilardan olib tashlandi');
  if (movie) {
    await refreshMovieCardFavoriteButton(ctx, movie, false);
  }
}

async function refreshMovieCardFavoriteButton(ctx, movie, isFavorite) {
  const { getMovieCardKeyboard } = require('../../keyboards/movieKeyboards');
  const keyboard = getMovieCardKeyboard(movie, isFavorite);
  await ctx.editMessageReplyMarkup(keyboard.reply_markup).catch(() => {});
}

module.exports = {
  handleFavoritesList: safeHandler('favorites', handleFavoritesList),
  handleFavoritesPageChange: safeHandler('favorites', handleFavoritesPageChange),
  handleAddFavorite: safeHandler('favorites', handleAddFavorite),
  handleRemoveFavorite: safeHandler('favorites', handleRemoveFavorite)
};
