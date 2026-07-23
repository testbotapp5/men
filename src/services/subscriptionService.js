'use strict';

const channelsRepo = require('../database/channelsRepo');
const joinRequestsRepo = require('../database/joinRequestsRepo');
const { logger } = require('./logger');

async function checkSubscription(telegram, userId, scope) {
  const channels = await channelsRepo.getEnabled(scope);
  if (channels.length === 0) {
    return { subscribed: true, missing: [] };
  }

  const missing = [];

  for (const channel of channels) {
    const isMember = await isChannelMember(telegram, channel.id, userId, channel.type);
    if (!isMember) {
      missing.push(channel);
    }
  }

  return { subscribed: missing.length === 0, missing };
}

async function isChannelMember(telegram, channelId, userId, channelType) {
  if (channelType === 'join_request') {
    try {
      const requested = await joinRequestsRepo.hasRequested(channelId, userId);
      if (requested) return true;
    } catch (err) {
      logger.warn('subscription', `Join-request holatini tekshirib bo'lmadi: ${channelId}`, {
        channelId, userId, error: err.message
      });
    }
  }

  try {
    const member = await telegram.getChatMember(channelId, userId);
    const allowedStatuses = ['creator', 'administrator', 'member'];
    return allowedStatuses.includes(member.status);
  } catch (err) {
    logger.warn('subscription', `Kanal a'zoligini tekshirib bo'lmadi: ${channelId}`, {
      channelId,
      userId,
      error: err.message
    });
    return false;
  }
}

async function verifyChannelAccess(telegram, channelId) {
  try {
    const [chat, me] = await Promise.all([
      telegram.getChat(channelId),
      telegram.getMe()
    ]);
    const botMember = await telegram.getChatMember(channelId, me.id);
    const isBotAdmin = botMember && ['administrator', 'creator'].includes(botMember.status);

    return {
      ok: true,
      isBotAdmin,
      title: chat.title || chat.username || String(channelId),
      hasUsername: Boolean(chat.username),
      username: chat.username || null,
      chatType: chat.type,
      warning: isBotAdmin
        ? null
        : 'Bot ushbu kanal/guruhda administrator emas. Obuna tekshiruvi va taklif havolasi ishlamasligi mumkin.'
    };
  } catch (err) {
    return {
      ok: false,
      isBotAdmin: false,
      title: String(channelId),
      hasUsername: false,
      username: null,
      chatType: null,
      warning: `Kanalga ulanib bo'lmadi: ${err.message}`
    };
  }
}

async function generateInviteLink(telegram, chat, type) {
  if (chat.username) {
    return `https://t.me/${chat.username}`;
  }

  try {
    if (type === 'join_request') {
      const link = await telegram.createChatInviteLink(chat.id, { creates_join_request: true });
      return link.invite_link;
    }
    const exported = chat.invite_link || await telegram.exportChatInviteLink(chat.id).catch(() => null);
    return exported || null;
  } catch (_) {
    return null;
  }
}

module.exports = { checkSubscription, isChannelMember, verifyChannelAccess, generateInviteLink };
