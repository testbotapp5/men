'use strict';

function escapeHtmlValue(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function sanitizeUserHtml(value) {
  if (value === null || value === undefined) return '';
  const escaped = escapeHtmlValue(value);

  const tagPattern = /&lt;tg-emoji\s+emoji-id="(\d+)"\s*&gt;(.*?)&lt;\/tg-emoji&gt;/g;
  return escaped.replace(tagPattern, (match, emojiId, innerContent) => {
    return `<tg-emoji emoji-id="${emojiId}">${innerContent}</tg-emoji>`;
  });
}

function expandEmojiSlots(text) {
  if (!text) return text;
  const { getSlot, SLOT_LABELS } = require('../config/customEmoji');
  return String(text).replace(/\{emoji:([A-Z_]+)\}/g, (match, key) => {
    const emojiId = getSlot(key);
    if (!emojiId) return '';
    const label = SLOT_LABELS[key] || '';
    const fallbackGlyph = (label.match(/\p{Emoji}/u) || ['🔸'])[0];
    return `<tg-emoji emoji-id="${emojiId}">${fallbackGlyph}</tg-emoji>`;
  });
}

function render(template, data = {}) {
  if (!template) return '';
  const withEmoji = expandEmojiSlots(template);
  return String(withEmoji).replace(/\{([a-zA-Z_][a-zA-Z0-9_]*)\}/g, (match, key) => {
    if (Object.prototype.hasOwnProperty.call(data, key)) {
      return escapeHtmlValue(data[key]);
    }
    return match;
  });
}

function renderWithEmoji(template, data = {}) {
  if (!template) return '';
  const withEmoji = expandEmojiSlots(template);
  return String(withEmoji).replace(/\{([a-zA-Z_][a-zA-Z0-9_]*)\}/g, (match, key) => {
    if (Object.prototype.hasOwnProperty.call(data, key)) {
      return sanitizeUserHtml(data[key]);
    }
    return match;
  });
}

function validateTemplate(template) {
  const openTags = (template.match(/<tg-emoji[^>]*>/g) || []).length;
  const closeTags = (template.match(/<\/tg-emoji>/g) || []).length;
  if (openTags !== closeTags) {
    return {
      valid: false,
      error: `<tg-emoji> teglari muvozanatsiz: ${openTags} ta ochilgan, ${closeTags} ta yopilgan.`
    };
  }

  const matches = [...template.matchAll(/<tg-emoji[^>]*>/g)];
  for (const tag of matches) {
    if (!/emoji-id="\d+"/.test(tag[0])) {
      return {
        valid: false,
        error: `Noto'g'ri <tg-emoji> tegi topildi: ${tag[0]} (emoji-id="..." raqam bo'lishi kerak).`
      };
    }
  }

  return { valid: true, error: null };
}

module.exports = { render, renderWithEmoji, validateTemplate, escapeHtmlValue, sanitizeUserHtml };
