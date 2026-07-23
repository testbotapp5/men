'use strict';

const { loadEnv, ConfigError } = require('./src/config/env');
const { ensureAllFiles } = require('./src/database/jsonStore');
const { installProcessGuards } = require('./src/middlewares/errorBoundary');

async function main() {
  let config;
  try {
    config = loadEnv();
  } catch (err) {
    if (err instanceof ConfigError) {
      console.error('\n========================================');
      console.error('  BOT ISHGA TUSHIRILMADI');
      console.error('========================================\n');
      console.error(err.message);
      console.error('\n========================================\n');
      process.exit(1);
    }
    throw err;
  }

  const { logger } = require('./src/services/logger');

  logger.info('startup', `${config.BOT_NAME} ishga tushmoqda...`, { nodeEnv: config.NODE_ENV });

  const repairActions = await ensureAllFiles();
  if (repairActions.length > 0) {
    for (const action of repairActions) {
      logger.warn('startup', action);
    }
  }

  const { loadEmojiCache } = require('./src/config/customEmoji');
  await loadEmojiCache();

  installProcessGuards();

  const { createBot } = require('./src/bot');
  const bot = createBot();

  const { setBotUsername } = require('./src/services/botIdentity');
  bot.telegram.getMe()
    .then((me) => setBotUsername(me.username))
    .catch((err) => logger.warn('startup', 'Bot username aniqlanmadi', { error: err.message }));

  bot.launch({
    allowedUpdates: [
      'message', 'edited_message', 'channel_post', 'edited_channel_post',
      'callback_query', 'inline_query', 'chosen_inline_result',
      'my_chat_member', 'chat_member', 'chat_join_request'
    ]
  }).catch((err) => {
    logger.error('startup', 'Botni ishga tushirishda xato', { error: err });
    process.exit(1);
  });
  logger.info('startup', `${config.BOT_NAME} muvaffaqiyatli ishga tushdi va so'rovlarni kutmoqda.`);

  let apiServer = null;
  if (config.API_ENABLED) {
    const { startApiServer, setTelegramClient } = require('./src/api/server');
    setTelegramClient(bot.telegram);
    apiServer = startApiServer(config.API_PORT);
    logger.info('startup', `Mini App REST API ${config.API_PORT}-portda ishga tushdi.`);
  }

  const shutdown = (signal) => {
    logger.info('shutdown', `${signal} qabul qilindi, bot to'xtatilmoqda...`);
    bot.stop(signal);
    if (apiServer) apiServer.close();
    logger.info('shutdown', 'Bot toza to\'xtatildi.');
    process.exit(0);
  };

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('Kutilmagan startup xatosi:', err);
  process.exit(1);
});
