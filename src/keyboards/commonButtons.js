'use strict';

const { Markup } = require('telegraf');
const { CALLBACK } = require('../config/constants');
const { EMOJI } = require('../config/customEmoji');

function styledButton(text, callbackData, { style, iconEmojiKey, url } = {}) {
  const base = url
    ? Markup.button.url(text, url)
    : Markup.button.callback(text, callbackData);
  if (style) base.style = style;
  const emojiId = iconEmojiKey ? EMOJI[iconEmojiKey] : null;
  if (emojiId) base.icon_custom_emoji_id = emojiId;
  return base;
}

function backButton(callbackData = CALLBACK.ADMIN_BACK) {
  return styledButton('Orqaga', callbackData, { style: 'primary', iconEmojiKey: 'BACK' });
}

function cancelButton(callbackData) {
  return styledButton('Bekor qilish', callbackData, { style: 'danger', iconEmojiKey: 'CANCEL' });
}

function skipButton(callbackData = CALLBACK.ADMIN_UPLOAD_SKIP) {
  return styledButton("O'tkazib yuborish", callbackData, { style: 'primary', iconEmojiKey: 'SKIP' });
}

function confirmButton(callbackData, label = 'Tasdiqlash') {
  return styledButton(label, callbackData, { style: 'success', iconEmojiKey: 'CHECK' });
}

function mainMenuButton() {
  return styledButton('Bosh menyu', CALLBACK.MAIN_MENU, { style: 'primary', iconEmojiKey: 'HOME' });
}

function checkSubscriptionButton() {
  return styledButton('Obunani tekshirish', CALLBACK.CHECK_SUB, { style: 'success', iconEmojiKey: 'CHECK' });
}

function chunkButtons(buttons, perRow = 2) {
  const rows = [];
  for (let i = 0; i < buttons.length; i += perRow) {
    rows.push(buttons.slice(i, i + perRow));
  }
  return rows;
}

function autoGridColumns(count) {
  if (count <= 1) return 1;
  if (count <= 4) return 2;
  if (count <= 9) return 3;
  return 4;
}

function autoGrid(buttons) {
  return chunkButtons(buttons, autoGridColumns(buttons.length));
}

module.exports = {
  styledButton,
  backButton,
  cancelButton,
  skipButton,
  confirmButton,
  mainMenuButton,
  checkSubscriptionButton,
  chunkButtons,
  autoGridColumns,
  autoGrid
};
