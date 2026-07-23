'use strict';

let botUsername = '';

function setBotUsername(username) {
  botUsername = username || '';
}

function getBotUsername() {
  return botUsername;
}

module.exports = { setBotUsername, getBotUsername };
