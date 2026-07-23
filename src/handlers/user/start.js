'use strict';

const { t } = require('../../messages/messageStore');
const { getMainMenuKeyboard, getMainMenuKeyboardForAdmin, getRemoveLegacyKeyboard } = require('../../keyboards/mainMenu');
const { clearFlow } = require('../../utils/sessionHelper');
const { safeHandler } = require('../../utils/asyncWrapper');
const { replaceScreen } = require('../../utils/replyHelpers');
const { getStartPayload, resolveMovieFromPayload } = require('../../services/deepLinkService');
const { sendMovieCard } = require('./movieView');

async function handleStart(ctx) {
  clearFlow(ctx);

  await ctx.reply('\u2063', { ...getRemoveLegacyKeyboard(), disable_notification: true })
    .then((msg) => ctx.deleteMessage(msg.message_id).catch(() => {}))
    .catch(() => {});

  const text = await t('welcome', {
    first_name: ctx.from.first_name || 'foydalanuvchi'
  });

  const keyboard = ctx.state.isAdmin ? getMainMenuKeyboardForAdmin() : getMainMenuKeyboard();

  await ctx.reply(text, { parse_mode: 'HTML', ...keyboard });

  const payload = getStartPayload(ctx);
  if (payload) {
    const movie = await resolveMovieFromPayload(payload);
    if (movie) {
      await sendMovieCard(ctx, movie);
    }
  }
}

async function handleMainMenuCallback(ctx) {
  clearFlow(ctx);
  await ctx.answerCbQuery();

  const text = await t('welcome', { first_name: ctx.from.first_name || 'foydalanuvchi' });
  const keyboard = ctx.state.isAdmin ? getMainMenuKeyboardForAdmin() : getMainMenuKeyboard();

  await replaceScreen(ctx, text, keyboard);
}

module.exports = {
  handleStart: safeHandler('start', handleStart),
  handleMainMenuCallback: safeHandler('start', handleMainMenuCallback)
};
