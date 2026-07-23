'use strict';

const blockedRepo = require('../database/blockedRepo');

function blockGuard() {
  return async (ctx, next) => {
    if (ctx.state.isAdmin) return next();
    if (!ctx.from) return next();

    const blocked = await blockedRepo.isBlocked(ctx.from.id);
    if (blocked) {
      return;
    }

    return next();
  };
}

module.exports = { blockGuard };
