'use strict';

const { t } = require('../../messages/messageStore');
const { getAdminRootKeyboard } = require('../../keyboards/adminMenu');
const { clearFlow } = require('../../utils/sessionHelper');
const { safeHandler } = require('../../utils/asyncWrapper');
const { replaceScreen } = require('../../utils/replyHelpers');

async function handleAdminPanel(ctx) {
  clearFlow(ctx);

  const text = await t('admin_panel_header');
  const keyboard = getAdminRootKeyboard();

  if (ctx.callbackQuery) {
    await ctx.answerCbQuery();
  }
  await replaceScreen(ctx, text, keyboard);
}

module.exports = {
  handleAdminPanel: safeHandler('admin_panel', handleAdminPanel)
};
