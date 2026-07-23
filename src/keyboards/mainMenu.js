'use strict';

const { Markup } = require('telegraf');
const { getConfig } = require('../config/botConfig');
const { logger } = require('../services/logger');
const { CALLBACK } = require('../config/constants');
const { styledButton } = require('./commonButtons');

function resolveMiniAppUrl() {
  const { MINI_APP_URL } = getConfig();
  if (!MINI_APP_URL) return null;

  let candidate = MINI_APP_URL.trim();
  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:') {
      logger.warn('mini_app', `MINI_APP_URL https:// bo'lishi shart, http topildi: ${MINI_APP_URL}. Mini App tugmasi yashirildi.`);
      return null;
    }
    return parsed.toString();
  } catch (err) {
    logger.warn('mini_app', `MINI_APP_URL noto'g'ri format: ${MINI_APP_URL}. Mini App tugmasi yashirildi.`, { error: err.message });
    return null;
  }
}

function buildRows(extraRow) {
  const rows = [
    [
      styledButton('Qidirish', CALLBACK.SEARCH_START, { style: 'primary', iconEmojiKey: 'SEARCH' }),
      styledButton('Sevimlilar', CALLBACK.FAV_LIST, { style: 'primary', iconEmojiKey: 'FAVORITES' })
    ],
    [
      styledButton('Yangi kinolar', CALLBACK.NEW_MOVIES, { style: 'primary', iconEmojiKey: 'NEW_MOVIES' }),
      styledButton('Mashhur kinolar', CALLBACK.POPULAR_MOVIES, { style: 'primary', iconEmojiKey: 'POPULAR_MOVIES' })
    ],
    [
      styledButton('Aloqa', CALLBACK.FEEDBACK_START, { style: 'primary', iconEmojiKey: 'FEEDBACK' }),
      styledButton('Yordam', CALLBACK.INFO_ABOUT, { style: 'primary', iconEmojiKey: 'HELP' })
    ]
  ];

  const miniAppUrl = resolveMiniAppUrl();
  if (miniAppUrl) {
    const btn = Markup.button.webApp('Barcha kinolar', miniAppUrl);
    btn.style = 'success';
    const { getSlot } = require('../config/customEmoji');
    const emojiId = getSlot('MINI_APP');
    if (emojiId) btn.icon_custom_emoji_id = emojiId;
    rows.push([btn]);
  }
  if (extraRow) rows.push(extraRow);
  return rows;
}

function getMainMenuKeyboard() {
  return Markup.inlineKeyboard(buildRows());
}

function getMainMenuKeyboardForAdmin() {
  const adminBtn = styledButton('Admin panel', CALLBACK.ADMIN_PANEL, { style: 'danger', iconEmojiKey: 'ADMIN' });
  return Markup.inlineKeyboard(buildRows([adminBtn]));
}

function getRemoveLegacyKeyboard() {
  return Markup.removeKeyboard();
}

module.exports = {
  getMainMenuKeyboard,
  getMainMenuKeyboardForAdmin,
  getRemoveLegacyKeyboard,
  resolveMiniAppUrl
};
