'use strict';

const { readJson, updateJson } = require('./jsonStore');
const { FILES } = require('./paths');

async function recordRequest(channelId, userId) {
  return updateJson(FILES.joinRequests, (all) => {
    const chKey = String(channelId);
    if (!all[chKey]) all[chKey] = {};
    all[chKey][String(userId)] = { requested_at: new Date().toISOString() };
    return all;
  });
}

async function hasRequested(channelId, userId) {
  const all = await readJson(FILES.joinRequests);
  const chKey = String(channelId);
  return Boolean(all[chKey] && all[chKey][String(userId)]);
}

async function removeRequest(channelId, userId) {
  return updateJson(FILES.joinRequests, (all) => {
    const chKey = String(channelId);
    if (all[chKey]) delete all[chKey][String(userId)];
    return all;
  });
}

module.exports = { recordRequest, hasRequested, removeRequest };
