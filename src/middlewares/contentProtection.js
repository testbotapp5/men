'use strict';

const PROTECTABLE_METHODS = new Set([
  'sendMessage',
  'sendPhoto',
  'sendVideo',
  'sendAnimation',
  'sendDocument',
  'sendAudio',
  'sendVoice',
  'sendVideoNote',
  'sendMediaGroup',
  'sendSticker',
  'copyMessage'
]);

function enforceProtectContent(telegram) {
  if (!telegram || typeof telegram.callApi !== 'function') {
    return telegram;
  }

  const originalCallApi = telegram.callApi.bind(telegram);

  telegram.callApi = function patchedCallApi(method, payload, ...rest) {
    if (PROTECTABLE_METHODS.has(method) && payload && typeof payload === 'object') {
      if (payload.protect_content === undefined) {
        payload = { ...payload, protect_content: true };
      }
    }
    return originalCallApi(method, payload, ...rest);
  };

  return telegram;
}

module.exports = { enforceProtectContent, PROTECTABLE_METHODS };
