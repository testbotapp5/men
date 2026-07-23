'use strict';

const { Telegraf } = require('telegraf');
const { getConfig } = require('./config/botConfig');
const { CALLBACK, FLOW } = require('./config/constants');

const { userRegistration } = require('./middlewares/userRegistration');
const { blockGuard } = require('./middlewares/blockGuard');
const { rateLimiter } = require('./middlewares/rateLimiter');
const { subscriptionGuard } = require('./middlewares/subscriptionGuard');
const { maintenanceGuard } = require('./middlewares/maintenanceGuard');
const { errorBoundary } = require('./middlewares/errorBoundary');
const { enforceProtectContent } = require('./middlewares/contentProtection');
const { requireAnyAdmin, requireSuperAdmin, requireAnyAdminSilent } = require('./middlewares/adminAuth');

const subscriptionService = require('./services/subscriptionService');
const { getSubscriptionKeyboard } = require('./keyboards/subscriptionKeyboard');
const { t } = require('./messages/messageStore');

const start = require('./handlers/user/start');
const movieView = require('./handlers/user/movieView');
const search = require('./handlers/user/search');
const favorites = require('./handlers/user/favorites');
const info = require('./handlers/user/info');
const feedback = require('./handlers/user/feedback');
const miniAppBridge = require('./handlers/user/miniAppBridge');
const inlineShare = require('./handlers/user/inlineShare');

const adminPanel = require('./handlers/admin/panel');
const uploadWizard = require('./handlers/admin/movieUploadWizard');
const editWizard = require('./handlers/admin/movieEditWizard');
const deleteFlow = require('./handlers/admin/movieDelete');
const channelManager = require('./handlers/admin/channelManager');
const broadcastFlow = require('./handlers/admin/broadcastFlow');
const feedbackPanel = require('./handlers/admin/feedbackPanel');
const statsPanel = require('./handlers/admin/statsPanel');
const backupPanel = require('./handlers/admin/backupPanel');
const adminManager = require('./handlers/admin/adminManager');
const settingsPanel = require('./handlers/admin/settingsPanel');
const messageEditor = require('./handlers/admin/messageEditor');
const emojiManager = require('./handlers/admin/emojiManager');
const moviesList = require('./handlers/admin/moviesList');

const { getFlow } = require('./utils/sessionHelper');
const { logger } = require('./services/logger');
const joinRequestsRepo = require('./database/joinRequestsRepo');

function inMemorySession() {
  const store = new Map();
  return (ctx, next) => {
    const key = ctx.chat ? String(ctx.chat.id) : (ctx.from ? String(ctx.from.id) : 'anon');
    ctx.session = store.get(key) || {};
    return Promise.resolve(next()).then(() => {
      store.set(key, ctx.session);
    });
  };
}

async function textStateRouter(ctx, next) {
  const state = getFlow(ctx);

  const stateHandlers = {
    [FLOW.EDIT_SELECT_CODE]: editWizard.handleEditCodeAnswer,
    [FLOW.EDIT_AWAITING_VALUE]: editWizard.handleEditValueAnswer,
    [FLOW.DELETE_SELECT_CODE]: deleteFlow.handleDeleteCodeAnswer,
    [FLOW.CHANNEL_AWAITING_ID]: channelManager.handleChannelIdAnswer,
    [FLOW.BROADCAST_AWAITING_CONTENT]: broadcastFlow.handleBroadcastContentAnswer,
    [FLOW.FEEDBACK_AWAITING_TEXT]: feedback.handleFeedbackSubmission,
    [FLOW.FEEDBACK_AWAITING_REPLY]: feedbackPanel.handleFeedbackReplyAnswer,
    [FLOW.ADMIN_AWAITING_ID]: adminManager.handleAdminIdAnswer,
    [FLOW.ADMIN_AWAITING_LABEL]: adminManager.handleAdminLabelAnswer,
    [FLOW.BLOCK_AWAITING_TARGET]: settingsPanel.handleBlockTargetAnswer,
    [FLOW.MESSAGE_EDITOR_AWAITING_TEXT]: messageEditor.handleMessageEditAnswer,
    [FLOW.EMOJI_AWAITING_VALUE]: emojiManager.handleEmojiValueAnswer
  };

  if (uploadWizard.isInUploadFlow(ctx)) {
    return uploadWizard.handleUploadTextAnswer(ctx);
  }

  const handler = stateHandlers[state];
  if (handler) {
    return handler(ctx);
  }

  return next();
}

async function photoStateRouter(ctx, next) {
  if (uploadWizard.isInUploadFlow(ctx)) {
    return uploadWizard.handleUploadPhotoAnswer(ctx);
  }
  const state = getFlow(ctx);
  if (state === FLOW.EDIT_AWAITING_VALUE) {
    return editWizard.handleEditMediaAnswer(ctx);
  }
  return next();
}

async function videoStateRouter(ctx, next) {
  if (uploadWizard.isInUploadFlow(ctx)) {
    return uploadWizard.handleUploadVideoAnswer(ctx);
  }
  const state = getFlow(ctx);
  if (state === FLOW.EDIT_AWAITING_VALUE) {
    return editWizard.handleEditMediaAnswer(ctx);
  }
  return next();
}

function createBot() {
  const { BOT_TOKEN } = getConfig();
  const bot = new Telegraf(BOT_TOKEN);

  enforceProtectContent(bot.telegram);

  bot.use(errorBoundary());
  bot.use(inMemorySession());
  bot.use(userRegistration());
  bot.use(blockGuard());
  bot.use(rateLimiter());
  bot.use(maintenanceGuard());
  bot.use(subscriptionGuard());

  bot.start(start.handleStart);
  bot.command('admin', requireAnyAdminSilent(), adminPanel.handleAdminPanel);

  bot.on('chat_join_request', async (ctx) => {
    try {
      const channelId = String(ctx.chatJoinRequest.chat.id);
      const userId = ctx.chatJoinRequest.from.id;
      await joinRequestsRepo.recordRequest(channelId, userId);
      logger.info('join_request', `So'rov qayd etildi: user ${userId} -> kanal ${channelId}`);
    } catch (err) {
      logger.error('join_request', `chat_join_request update qayta ishlanmadi: ${err.message}`);
    }
  });

  bot.on('text', async (ctx) => {
    return textStateRouter(ctx, () => search.handleSearchText(ctx));
  });

  bot.on('photo', (ctx, next) => photoStateRouter(ctx, next));
  bot.on('video', (ctx, next) => videoStateRouter(ctx, next));

  bot.on('web_app_data', miniAppBridge.handleWebAppData);

  bot.on('inline_query', inlineShare.handleInlineQuery);

  bot.action(CALLBACK.MAIN_MENU, start.handleMainMenuCallback);
  bot.action(CALLBACK.CHECK_SUB, async (ctx) => {
    let result;
    try {
      result = await subscriptionService.checkSubscription(ctx.telegram, ctx.from.id, 'bot');
    } catch (err) {
      await ctx.answerCbQuery("❌ Tekshirishda xatolik, qayta urinib ko'ring");
      return;
    }

    if (result.subscribed) {
      await ctx.answerCbQuery('✅ Obuna tasdiqlandi!');
      await ctx.deleteMessage().catch(() => {});
      await start.handleMainMenuCallback(ctx);
      return;
    }

    await ctx.answerCbQuery("❌ Hali barcha kanallarga a'zo bo'lmadingiz");
    const text = await t('subscription_required');
    const keyboard = getSubscriptionKeyboard(result.missing);
    await ctx.editMessageText(text, { parse_mode: 'HTML', ...keyboard }).catch(() => {});
  });
  bot.action(CALLBACK.SEARCH_START, async (ctx) => {
    await ctx.answerCbQuery();
    return search.handleSearchPrompt(ctx);
  });
  bot.action(CALLBACK.FAV_LIST, favorites.handleFavoritesList);
  bot.action(new RegExp(`^${CALLBACK.FAV_LIST_PAGE}:`), favorites.handleFavoritesPageChange);
  bot.action(CALLBACK.NEW_MOVIES, async (ctx) => {
    await ctx.answerCbQuery();
    return info.handleNewMovies(ctx);
  });
  bot.action(CALLBACK.POPULAR_MOVIES, async (ctx) => {
    await ctx.answerCbQuery();
    return info.handlePopularMovies(ctx);
  });
  bot.action(CALLBACK.FEEDBACK_START, async (ctx) => {
    await ctx.answerCbQuery();
    return feedback.handleFeedbackPrompt(ctx);
  });
  bot.action(CALLBACK.FEEDBACK_CANCEL, async (ctx) => {
    await ctx.answerCbQuery();
    return feedback.handleFeedbackCancel(ctx);
  });
  bot.action(CALLBACK.INFO_ABOUT, async (ctx) => {
    await ctx.answerCbQuery();
    return info.handleHelp(ctx);
  });
  bot.action(new RegExp(`^${CALLBACK.MOVIE_VIEW}:`), movieView.handleViewMovie);
  bot.action(new RegExp(`^${CALLBACK.MOVIE_SEND}:`), movieView.handleSendMovie);
  bot.action(new RegExp(`^${CALLBACK.FAV_ADD}:`), favorites.handleAddFavorite);
  bot.action(new RegExp(`^${CALLBACK.FAV_REMOVE}:`), favorites.handleRemoveFavorite);
  bot.action(new RegExp(`^${CALLBACK.SEARCH_PAGE}:`), search.handleSearchPage);

  bot.action(CALLBACK.ADMIN_PANEL, requireAnyAdmin(), adminPanel.handleAdminPanel);
  bot.action(CALLBACK.ADMIN_BACK, requireAnyAdmin(), adminPanel.handleAdminPanel);

  bot.action(CALLBACK.ADMIN_UPLOAD_START, requireAnyAdmin(), uploadWizard.handleUploadStart);
  bot.action(CALLBACK.ADMIN_UPLOAD_BACK, requireAnyAdmin(), uploadWizard.handleUploadBack);
  bot.action(CALLBACK.ADMIN_UPLOAD_SKIP, requireAnyAdmin(), uploadWizard.handleUploadSkip);
  bot.action(CALLBACK.ADMIN_UPLOAD_CANCEL, requireAnyAdmin(), uploadWizard.handleUploadCancel);
  bot.action(CALLBACK.ADMIN_UPLOAD_CONFIRM, requireAnyAdmin(), uploadWizard.handleUploadConfirm);

  bot.action(CALLBACK.ADMIN_EDIT_START, requireAnyAdmin(), editWizard.handleEditStart);
  bot.action(new RegExp(`^${CALLBACK.ADMIN_EDIT_FIELD}:`), requireAnyAdmin(), editWizard.handleEditFieldSelect);

  bot.action(CALLBACK.ADMIN_DELETE_START, requireAnyAdmin(), deleteFlow.handleDeleteStart);
  bot.action(new RegExp(`^${CALLBACK.ADMIN_DELETE_CONFIRM}:`), requireAnyAdmin(), deleteFlow.handleDeleteConfirm);
  bot.action(CALLBACK.ADMIN_DELETE_CANCEL, requireAnyAdmin(), deleteFlow.handleDeleteCancel);

  bot.action(CALLBACK.ADMIN_LIST_MOVIES, requireAnyAdmin(), moviesList.handleMoviesList);
  bot.action(new RegExp(`^${CALLBACK.ADMIN_LIST_MOVIES}:page:`), requireAnyAdmin(), moviesList.handleMoviesListPage);

  bot.action(CALLBACK.ADMIN_CHANNELS, requireAnyAdmin(), channelManager.handleChannelsList);
  bot.action(CALLBACK.ADMIN_CHANNEL_ADD, requireAnyAdmin(), channelManager.handleChannelAddStart);
  bot.action(new RegExp(`^${CALLBACK.ADMIN_CHANNEL_TYPE_SELECT}:`), requireAnyAdmin(), channelManager.handleChannelTypeSelect);
  bot.action(new RegExp(`^${CALLBACK.ADMIN_CHANNEL_SCOPE_SELECT}:`), requireAnyAdmin(), channelManager.handleChannelScopeSelect);
  bot.action(new RegExp(`^${CALLBACK.ADMIN_CHANNEL_TOGGLE}:`), requireAnyAdmin(), channelManager.handleChannelToggle);
  bot.action(new RegExp(`^${CALLBACK.ADMIN_CHANNEL_DEL}:`), requireAnyAdmin(), channelManager.handleChannelRemove);

  bot.action(CALLBACK.ADMIN_BROADCAST_START, requireAnyAdmin(), broadcastFlow.handleBroadcastStart);
  bot.action(CALLBACK.ADMIN_BROADCAST_CONFIRM, requireAnyAdmin(), broadcastFlow.handleBroadcastConfirm);
  bot.action(CALLBACK.ADMIN_BROADCAST_CANCEL, requireAnyAdmin(), broadcastFlow.handleBroadcastCancel);

  bot.action(CALLBACK.ADMIN_FEEDBACK_LIST, requireAnyAdmin(), feedbackPanel.handleFeedbackList);
  bot.action(new RegExp(`^${CALLBACK.ADMIN_FEEDBACK_LIST}:page:`), requireAnyAdmin(), feedbackPanel.handleFeedbackListPage);
  bot.action(new RegExp(`^${CALLBACK.ADMIN_FEEDBACK_VIEW}:`), requireAnyAdmin(), feedbackPanel.handleFeedbackView);
  bot.action(new RegExp(`^${CALLBACK.ADMIN_FEEDBACK_REPLY}:`), requireAnyAdmin(), feedbackPanel.handleFeedbackReplyStart);
  bot.action(new RegExp(`^${CALLBACK.ADMIN_FEEDBACK_DELETE}:`), requireAnyAdmin(), feedbackPanel.handleFeedbackDelete);

  bot.action(CALLBACK.ADMIN_STATS, requireAnyAdmin(), statsPanel.handleStatsView);

  bot.action(CALLBACK.ADMIN_BACKUP_LIST, requireAnyAdmin(), backupPanel.handleBackupList);
  bot.action(CALLBACK.ADMIN_BACKUP_CREATE, requireAnyAdmin(), backupPanel.handleBackupCreate);
  bot.action(new RegExp(`^${CALLBACK.ADMIN_BACKUP_RESTORE}:`), requireAnyAdmin(), backupPanel.handleBackupRestore);

  bot.action(CALLBACK.ADMIN_MANAGE_ADMINS, requireAnyAdmin(), adminManager.handleAdminsList);
  bot.action(CALLBACK.ADMIN_ADD_ADMIN, requireSuperAdmin(), adminManager.handleAdminAddStart);
  bot.action(CALLBACK.ADMIN_ADD_SKIP_LABEL, requireSuperAdmin(), adminManager.handleAdminSkipLabel);
  bot.action(new RegExp(`^${CALLBACK.ADMIN_REMOVE_ADMIN}:`), requireSuperAdmin(), adminManager.handleAdminRemove);

  bot.action(CALLBACK.ADMIN_MANAGE_BLOCKS, requireAnyAdmin(), settingsPanel.handleBlockedList);
  bot.action(CALLBACK.ADMIN_BLOCK_START, requireAnyAdmin(), settingsPanel.handleBlockUserStart);
  bot.action(new RegExp(`^${CALLBACK.ADMIN_UNBLOCK}:`), requireAnyAdmin(), settingsPanel.handleUnblock);

  bot.action(CALLBACK.ADMIN_SETTINGS, requireAnyAdmin(), settingsPanel.handleSettingsView);
  bot.action(CALLBACK.ADMIN_SETTINGS_TOGGLE_MAINTENANCE, requireAnyAdmin(), settingsPanel.handleToggleMaintenance);

  bot.action(CALLBACK.ADMIN_MESSAGE_EDITOR, requireAnyAdmin(), messageEditor.handleMessageEditorList);
  bot.action(new RegExp(`^${CALLBACK.ADMIN_MESSAGE_CATEGORY}:`), requireAnyAdmin(), messageEditor.handleMessageCategorySelect);
  bot.action(new RegExp(`^${CALLBACK.ADMIN_MESSAGE_EDIT_SELECT}:`), requireAnyAdmin(), messageEditor.handleMessageEditSelect);
  bot.action(CALLBACK.ADMIN_EMOJI_LIST, requireAnyAdmin(), emojiManager.handleEmojiList);
  bot.action(new RegExp(`^${CALLBACK.ADMIN_EMOJI_SELECT}:`), requireAnyAdmin(), emojiManager.handleEmojiSelect);
  bot.action(new RegExp(`^${CALLBACK.ADMIN_EMOJI_REMOVE}:`), requireAnyAdmin(), emojiManager.handleEmojiRemove);
  bot.action(CALLBACK.ADMIN_EMOJI_CLEAR_ALL, requireAnyAdmin(), emojiManager.handleEmojiClearAllPrompt);
  bot.action(CALLBACK.ADMIN_EMOJI_CLEAR_CONFIRM, requireAnyAdmin(), emojiManager.handleEmojiClearAllConfirm);

  bot.action('noop:page', async (ctx) => ctx.answerCbQuery());

  bot.on('callback_query', async (ctx) => {
    logger.warn('router', `Ishlanmagan callback: ${ctx.callbackQuery.data}`, { userId: ctx.from.id });
    await ctx.answerCbQuery().catch(() => {});
  });

  return bot;
}

module.exports = { createBot };
