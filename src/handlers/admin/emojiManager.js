'use strict';

const { Markup } = require('telegraf');
const { CALLBACK, FLOW } = require('../../config/constants');
const { setFlow, getFlow, clearFlow, ensureSessionShape } = require('../../utils/sessionHelper');
const { autoGrid, styledButton } = require('../../keyboards/commonButtons');
const { safeHandler } = require('../../utils/asyncWrapper');
const { logger } = require('../../services/logger');
const customEmoji = require('../../config/customEmoji');

function getEmojiListKeyboard() {
  const slots = customEmoji.getAllSlotsWithStatus();
  const buttons = slots.map((slot) => {
    const label = `${slot.emojiId ? '✅' : '⬜️'} ${slot.label}`;
    const btn = Markup.button.callback(label, `${CALLBACK.ADMIN_EMOJI_SELECT}:${slot.key}`);
    btn.style = slot.emojiId ? 'success' : 'primary';
    return btn;
  });
  const rows = autoGrid(buttons);
  rows.push([styledButton("Barchasini tozalash", CALLBACK.ADMIN_EMOJI_CLEAR_ALL, { style: 'danger' })]);
  rows.push([styledButton('Admin panelga qaytish', CALLBACK.ADMIN_PANEL, { style: 'primary', iconEmojiKey: 'BACK' })]);
  return Markup.inlineKeyboard(rows);
}

async function renderEmojiList(ctx) {
  clearFlow(ctx);

  const slots = customEmoji.getAllSlotsWithStatus();
  const configuredCount = slots.filter((s) => s.emojiId).length;

  const text =
    `😀 <b>Custom Emoji sozlamalari</b>\n\n` +
    `Bu yerda tugmalar va xabarlardagi premium emoji'larni sozlaysiz.\n` +
    `Sozlangan: ${configuredCount}/${slots.length}\n\n` +
    `✅ — sozlangan, ⬜️ — sozlanmagan.\nO'zgartirish uchun bosing:`;

  await ctx.reply(text, { parse_mode: 'HTML', ...getEmojiListKeyboard() });
}

async function handleEmojiList(ctx) {
  await ctx.answerCbQuery();
  await renderEmojiList(ctx);
}

async function handleEmojiSelect(ctx) {
  const slotKey = ctx.callbackQuery.data.split(':')[3];
  await ctx.answerCbQuery();

  if (!customEmoji.SLOT_LABELS[slotKey]) {
    return ctx.reply("❌ Noma'lum slot.");
  }

  ensureSessionShape(ctx);
  ctx.session.temp.editingEmojiSlot = slotKey;
  setFlow(ctx, FLOW.EMOJI_AWAITING_VALUE);

  const current = customEmoji.getSlot(slotKey);
  const currentLine = current
    ? `\n\nJoriy ID: <code>${current}</code>`
    : '\n\nHozircha sozlanmagan.';

  const rows = [[styledButton('Bekor qilish', CALLBACK.ADMIN_EMOJI_LIST, { style: 'danger', iconEmojiKey: 'CANCEL' })]];
  if (current) {
    rows.unshift([styledButton("O'chirish", `${CALLBACK.ADMIN_EMOJI_REMOVE}:${slotKey}`, { style: 'danger' })]);
  }

  await ctx.reply(
    `😀 <b>${customEmoji.SLOT_LABELS[slotKey]}</b>${currentLine}\n\n` +
    `Kerakli premium emoji'ni botga <b>forward qiling</b> yoki <b>to'g'ridan-to'g'ri yuboring</b> ` +
    `(shu emoji ishtirok etgan istalgan xabar bo'lishi mumkin).\n\n` +
    `Yoki, agar ID'ni bilsangiz, uni raqam sifatida yuboring (masalan: <code>5370645742228663667</code>).`,
    { parse_mode: 'HTML', ...Markup.inlineKeyboard(rows) }
  );
}

function extractCustomEmojiId(message) {
  const entityLists = [message.entities, message.caption_entities].filter(Boolean);
  for (const entities of entityLists) {
    const found = entities.find((e) => e.type === 'custom_emoji' && e.custom_emoji_id);
    if (found) return found.custom_emoji_id;
  }
  return null;
}

async function handleEmojiValueAnswer(ctx) {
  const slotKey = ctx.session.temp.editingEmojiSlot;
  if (!slotKey || !customEmoji.SLOT_LABELS[slotKey]) {
    clearFlow(ctx);
    return ctx.reply("❌ Sessiya eskirgan, qaytadan boshlang.");
  }

  const message = ctx.message;
  let emojiId = extractCustomEmojiId(message);

  if (!emojiId && message.text && /^\d{5,25}$/.test(message.text.trim())) {
    emojiId = message.text.trim();
  }

  if (!emojiId) {
    return ctx.reply(
      "❌ Bu xabarda custom emoji topilmadi.\n\n" +
      "Iltimos, premium emoji ishtirok etgan xabarni forward qiling, o'sha emoji'ni " +
      "to'g'ridan-to'g'ri yuboring, yoki raqamli ID kiriting."
    );
  }

  await customEmoji.setSlot(slotKey, emojiId);
  logger.admin('emoji_manager', `Emoji sozlandi: ${slotKey} = ${emojiId}`, { adminId: ctx.from.id });

  clearFlow(ctx);

  await ctx.reply(
    `✅ <b>${customEmoji.SLOT_LABELS[slotKey]}</b> uchun emoji sozlandi.\n\n` +
    `ID: <code>${emojiId}</code>\n\n` +
    `Eslatma: ikonka faqat bot egasining Telegram Premium akkaunti faol bo'lsa ko'rinadi. ` +
    `Agar Premium faol bo'lmasa, tugma ikonkasiz (lekin xatosiz) ko'rsatiladi.`,
    { parse_mode: 'HTML' }
  );

  await renderEmojiList(ctx);
}

async function handleEmojiRemove(ctx) {
  const slotKey = ctx.callbackQuery.data.split(':')[3];
  await customEmoji.removeSlot(slotKey);
  logger.admin('emoji_manager', `Emoji o'chirildi: ${slotKey}`, { adminId: ctx.from.id });
  await ctx.answerCbQuery("✅ O'chirildi");
  await renderEmojiList(ctx);
}

async function handleEmojiClearAllPrompt(ctx) {
  await ctx.answerCbQuery();
  const rows = [
    [
      styledButton('Ha, barchasini tozalash', CALLBACK.ADMIN_EMOJI_CLEAR_CONFIRM, { style: 'danger', iconEmojiKey: 'BLOCK' }),
      styledButton('Bekor qilish', CALLBACK.ADMIN_EMOJI_LIST, { style: 'primary', iconEmojiKey: 'CANCEL' })
    ]
  ];
  await ctx.reply(
    "⚠️ Barcha sozlangan custom emoji'lar o'chiriladi. Tugmalar/xabarlar oddiy holatga qaytadi. Davom etasizmi?",
    Markup.inlineKeyboard(rows)
  );
}

async function handleEmojiClearAllConfirm(ctx) {
  await customEmoji.clearAllSlots();
  logger.admin('emoji_manager', "Barcha emoji sozlamalari tozalandi", { adminId: ctx.from.id });
  await ctx.answerCbQuery('✅ Tozalandi');
  await renderEmojiList(ctx);
}

function isAwaitingEmojiValue(ctx) {
  return getFlow(ctx) === FLOW.EMOJI_AWAITING_VALUE;
}

module.exports = {
  handleEmojiList: safeHandler('emoji_manager', handleEmojiList),
  handleEmojiSelect: safeHandler('emoji_manager', handleEmojiSelect),
  handleEmojiValueAnswer: safeHandler('emoji_manager', handleEmojiValueAnswer),
  handleEmojiRemove: safeHandler('emoji_manager', handleEmojiRemove),
  handleEmojiClearAllPrompt: safeHandler('emoji_manager', handleEmojiClearAllPrompt),
  handleEmojiClearAllConfirm: safeHandler('emoji_manager', handleEmojiClearAllConfirm),
  isAwaitingEmojiValue
};
