'use strict';

const { logger } = require('../services/logger');
const { t } = require('../messages/messageStore');

function safeHandler(category, fn) {
  return async (ctx) => {
    try {
      await fn(ctx);
    } catch (err) {
      logger.error(category, `Handler xatosi: ${category}`, {
        error: err,
        userId: ctx.from ? ctx.from.id : null
      });
      const message = await t('error_generic');
      if (ctx.callbackQuery) {
        await ctx.answerCbQuery('❌ Xatolik').catch(() => {});
      }
      await ctx.reply(message).catch(() => {});
    }
  };
}

module.exports = { safeHandler };
