'use strict';

const { t } = require('../messages/messageStore');

async function replyT(ctx, key, data, extra) {
  const text = await t(key, data || {});
  return ctx.reply(text, { parse_mode: 'HTML', ...(extra || {}) });
}

async function editMessageT(ctx, key, data, extra) {
  const text = await t(key, data || {});
  return ctx.editMessageText(text, { parse_mode: 'HTML', ...(extra || {}) });
}

async function replaceScreen(ctx, text, extra) {
  const fullExtra = { parse_mode: 'HTML', ...(extra || {}) };

  if (!ctx.callbackQuery) {
    return ctx.reply(text, fullExtra);
  }

  try {
    return await ctx.editMessageText(text, fullExtra);
  } catch (_) {
    try {
      await ctx.deleteMessage();
    } catch (_) {
    }
    return ctx.reply(text, fullExtra);
  }
}

async function replaceScreenT(ctx, key, data, extra) {
  const text = await t(key, data || {});
  return replaceScreen(ctx, text, extra);
}

module.exports = { replyT, editMessageT, replaceScreen, replaceScreenT };
