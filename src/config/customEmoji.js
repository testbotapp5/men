'use strict';

const emojiRepo = require('../database/emojiRepo');
const { logger } = require('../services/logger');

const SLOT_LABELS = Object.freeze({
  HOME: "🏠 Bosh menyu tugmasi",
  SEARCH: "🔍 \"Qidirish\" tugmasi",
  FAVORITES: "⭐️ \"Sevimlilar\" tugmasi",
  NEW_MOVIES: "🆕 \"Yangi kinolar\" tugmasi",
  POPULAR_MOVIES: "🔥 \"Mashhur kinolar\" tugmasi",
  FEEDBACK: "💬 \"Aloqa\" tugmasi",
  HELP: "❓ \"Yordam\" tugmasi",
  MINI_APP: "📱 \"Barcha kinolar\" (Mini App) tugmasi",

  BACK: '⬅️ "Orqaga" tugmasi',
  CHECK: '✅ "Tasdiqlash" tugmasi',
  CANCEL: '❌ "Bekor qilish" tugmasi',
  SKIP: "⏭ \"O'tkazib yuborish\" tugmasi",
  WARNING: '⚠️ Ogohlantirish belgisi (matnlarda)',
  ERROR: '‼️ Xatolik belgisi (matnlarda)',
  BLOCK: "🚫 \"Bloklash/O'chirish\" tugmasi",

  ADMIN: '🛠 "Admin panel" tugmasi',
  MOVIE: "🎬 \"Kino qo'shish\" tugmasi",
  CHANNEL: '📢 "Majburiy kanallar" tugmasi',
  STATS: '📊 "Statistika" tugmasi',
  SETTINGS: '⚙️ "Sozlamalar" tugmasi',
  BROADCAST: '📣 "Broadcast" tugmasi',
  USERS: '👥 "Administratorlar" tugmasi',
  MESSAGES: '✉️ "Xabarlar tahriri" tugmasi',
  GENRES: '🎭 "Janrlar" bo\'limi (Mini App)',
  PROFILE: '👤 "Profil" bo\'limi (Mini App)',

  FILM: '🎥 "Kinoni yuborish" tugmasi',
  STAR: "🌟 TOP-10 ro'yxatidagi raqam belgisi",
  PLAY: "▶️ \"Tomosha qilish\" tugmasi",
  SHARE: '📤 "Ulashish" tugmasi'
});

let cache = {};

async function loadEmojiCache() {
  try {
    cache = await emojiRepo.getAll();
  } catch (err) {
    logger.warn('custom_emoji', "Emoji keshini yuklab bo'lmadi, bo'sh holatda davom etilmoqda.", { error: err.message });
    cache = {};
  }
}

function getSlot(key) {
  return cache[key] || null;
}

async function setSlot(key, emojiId) {
  if (!SLOT_LABELS[key]) {
    throw new Error(`Noma'lum emoji slot: ${key}`);
  }
  await emojiRepo.setOne(key, emojiId);
  cache[key] = String(emojiId).trim();
}

async function removeSlot(key) {
  await emojiRepo.removeOne(key);
  delete cache[key];
}

async function clearAllSlots() {
  await emojiRepo.clearAll();
  cache = {};
}

function getAllSlotsWithStatus() {
  return Object.keys(SLOT_LABELS).map((key) => ({
    key,
    label: SLOT_LABELS[key],
    emojiId: cache[key] || null
  }));
}

const EMOJI = new Proxy({}, {
  get(_target, prop) {
    return getSlot(prop);
  }
});

module.exports = {
  EMOJI,
  SLOT_LABELS,
  loadEmojiCache,
  getSlot,
  setSlot,
  removeSlot,
  clearAllSlots,
  getAllSlotsWithStatus
};
