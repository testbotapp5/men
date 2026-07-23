'use strict';

const { loadEnv } = require('./env');

let cachedConfig = null;

function getConfig() {
  if (!cachedConfig) {
    cachedConfig = loadEnv();
  }
  return cachedConfig;
}

module.exports = { getConfig };
