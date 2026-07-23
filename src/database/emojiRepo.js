'use strict';

const { readJson, updateJson } = require('./jsonStore');
const { FILES } = require('./paths');

async function getAll() {
  return readJson(FILES.customEmoji);
}

async function getOne(slotKey) {
  const all = await getAll();
  return all[slotKey] || null;
}

async function setOne(slotKey, emojiId) {
  return updateJson(FILES.customEmoji, (map) => {
    map[slotKey] = String(emojiId).trim();
    return map;
  });
}

async function removeOne(slotKey) {
  return updateJson(FILES.customEmoji, (map) => {
    delete map[slotKey];
    return map;
  });
}

async function clearAll() {
  return updateJson(FILES.customEmoji, () => ({}));
}

module.exports = { getAll, getOne, setOne, removeOne, clearAll };
