'use strict';

const { readJson, updateJson } = require('./jsonStore');
const { FILES } = require('./paths');

async function getAll() {
  return readJson(FILES.channels);
}

async function getEnabled(scope) {
  const channels = await readJson(FILES.channels);
  return channels
    .filter((c) => c.is_enabled)
    .filter((c) => !scope || !c.scope || c.scope === 'both' || c.scope === scope)
    .sort((a, b) => a.order - b.order);
}

async function addChannel({ id, title, invite_link, type, scope }) {
  return updateJson(FILES.channels, (channels) => {
    if (channels.some((c) => c.id === id)) {
      throw new Error(`Bu kanal allaqachon ro'yxatda mavjud: ${id}`);
    }
    const maxOrder = channels.reduce((max, c) => Math.max(max, c.order || 0), 0);
    channels.push({
      id,
      title: title || id,
      invite_link: invite_link || '',
      type: type || 'public',
      scope: scope || 'both',
      is_enabled: true,
      order: maxOrder + 1,
      added_at: new Date().toISOString()
    });
    return channels;
  });
}

async function removeChannel(id) {
  return updateJson(FILES.channels, (channels) => channels.filter((c) => c.id !== id));
}

async function toggleChannel(id) {
  return updateJson(FILES.channels, (channels) => {
    const channel = channels.find((c) => c.id === id);
    if (channel) channel.is_enabled = !channel.is_enabled;
    return channels;
  });
}

async function reorderChannel(id, newOrder) {
  return updateJson(FILES.channels, (channels) => {
    const channel = channels.find((c) => c.id === id);
    if (channel) channel.order = newOrder;
    return channels;
  });
}

module.exports = { getAll, getEnabled, addChannel, removeChannel, toggleChannel, reorderChannel };
