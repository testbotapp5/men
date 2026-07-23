'use strict';

const { getConfig } = require('../config/botConfig');
const { LIMITS } = require('../config/constants');
const { logger } = require('../services/logger');

const actionLog = new Map();

function isWithinLimit(userId, windowMs, maxActions) {
  const now = Date.now();
  const key = String(userId);
  const timestamps = (actionLog.get(key) || []).filter((ts) => now - ts < windowMs);

  if (timestamps.length >= maxActions) {
    actionLog.set(key, timestamps);
    return false;
  }

  timestamps.push(now);
  actionLog.set(key, timestamps);
  return true;
}

function rateLimiter() {
  return async (ctx, next) => {
    if (ctx.state.isAdmin) return next();
    if (!ctx.from) return next();

    const { FLOOD_LIMIT } = getConfig();
    const allowed = isWithinLimit(ctx.from.id, LIMITS.SPAM_WINDOW_MS, FLOOD_LIMIT);

    if (!allowed) {
      logger.security('rate_limit', `Flood aniqlandi: ${ctx.from.id}`, { userId: ctx.from.id });
      return;
    }

    return next();
  };
}

module.exports = { rateLimiter, isWithinLimit };
