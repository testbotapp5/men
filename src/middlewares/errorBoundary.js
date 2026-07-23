'use strict';

const { t } = require('../messages/messageStore');
const { logger } = require('../services/logger');

function errorBoundary() {
  return async (ctx, next) => {
    try {
      await next();
    } catch (err) {
      logger.error('unhandled', 'Ushlanmagan xato yuz berdi', {
        error: err,
        userId: ctx.from ? ctx.from.id : null,
        updateType: ctx.updateType
      });

      const isPrivateChat = ctx.chat && ctx.chat.type === 'private';
      if (!isPrivateChat) {
        return;
      }

      try {
        const message = await t('error_generic');
        if (ctx.callbackQuery) {
          await ctx.answerCbQuery('❌ Xatolik yuz berdi').catch(() => {});
        }
        await ctx.reply(message);
      } catch (replyErr) {
        logger.error('unhandled', 'Xato haqida xabar berib ham bo\'lmadi', { error: replyErr });
      }
    }
  };
}

function installProcessGuards() {
  process.on('unhandledRejection', (reason) => {
    logger.error('process', 'Unhandled Promise Rejection', {
      error: reason instanceof Error ? reason : new Error(String(reason))
    });
  });

  process.on('uncaughtException', (err) => {
    logger.error('process', 'Uncaught Exception', { error: err });
  });
}

module.exports = { errorBoundary, installProcessGuards };
