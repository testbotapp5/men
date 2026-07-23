'use strict';

const { Markup } = require('telegraf');
const { checkSubscriptionButton } = require('./commonButtons');

const TYPE_ICONS = Object.freeze({
  public: '🌐',
  private: '🔒',
  join_request: '🙋',
  group: '👥'
});

function getSubscriptionKeyboard(missingChannels) {
  const rows = missingChannels.map((channel) => {
    const url = resolveChannelUrl(channel);
    const icon = TYPE_ICONS[channel.type] || '📢';
    const btn = Markup.button.url(`${icon} ${channel.title}`, url);
    btn.style = 'primary';
    return [btn];
  });
  rows.push([checkSubscriptionButton()]);
  return Markup.inlineKeyboard(rows);
}

function resolveChannelUrl(channel) {
  if (channel.invite_link) return channel.invite_link;
  if (typeof channel.id === 'string' && channel.id.startsWith('@')) {
    return `https://t.me/${channel.id.slice(1)}`;
  }
  return `https://t.me/${channel.id}`;
}

module.exports = { getSubscriptionKeyboard, resolveChannelUrl };
