'use strict';

const subscriptionService = require('../services/subscriptionService');
const { getSubscriptionKeyboard } = require('../keyboards/subscriptionKeyboard');
const { t } = require('../messages/messageStore');
const { CALLBACK } = require('../config/constants');
const { logger } = require('../services/logger');

function subscriptionGuard() {
  return async (ctx, next) => {
    if (ctx.state.isAdmin) return next();
    if (!ctx.from) return next();

    if (!ctx.chat || ctx.chat.type !== 'private') return next();

    if (ctx.callbackQuery && ctx.callbackQuery.data === CALLBACK.CHECK_SUB) {
      return next();
    }

    let result;
    try {
      result = await subscriptionService.checkSubscription(ctx.telegram, ctx.from.id, 'bot');
    } catch (err) {
      logger.error('subscription', 'Obunani tekshirishda xato', { error: err, userId: ctx.from.id });
      return next();
    }

    if (result.subscribed) {
      return next();
    }

    const text = await t('subscription_required');
    const keyboard = getSubscriptionKeyboard(result.missing);

    try {
      if (ctx.callbackQuery) {
        await ctx.answerCbQuery();
      }
      await ctx.reply(text, { parse_mode: 'HTML', ...keyboard });
    } catch (err) {
      logger.error('subscription', 'Obuna talabini yuborib bo\'lmadi', { error: err, userId: ctx.from.id });
    }
  };
}

module.exports = { subscriptionGuard };
