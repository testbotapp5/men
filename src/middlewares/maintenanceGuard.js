'use strict';

const settingsRepo = require('../database/settingsRepo');
const { t } = require('../messages/messageStore');
const { logger } = require('../services/logger');

function maintenanceGuard() {
  return async (ctx, next) => {
    if (ctx.state.isAdmin) return next();
    if (!ctx.from) return next();
    if (!ctx.chat || ctx.chat.type !== 'private') return next();

    let settings;
    try {
      settings = await settingsRepo.getSettings();
    } catch (err) {
      logger.error('maintenance', "Sozlamalarni o'qib bo'lmadi", { error: err, userId: ctx.from.id });
      return next();
    }

    if (settings.bot_status !== 'maintenance') {
      return next();
    }

    const message = settings.maintenance_message
      ? settings.maintenance_message
      : await t('maintenance_mode');

    try {
      if (ctx.callbackQuery) {
        await ctx.answerCbQuery();
      }
      await ctx.reply(message, { parse_mode: 'HTML' });
    } catch (err) {
      logger.error('maintenance', "Texnik ishlar xabarini yuborib bo'lmadi", { error: err, userId: ctx.from.id });
    }
  };
}

module.exports = { maintenanceGuard };
