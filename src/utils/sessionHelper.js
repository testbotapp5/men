'use strict';

const { FLOW } = require('../config/constants');

function ensureSessionShape(ctx) {
  if (!ctx.session) ctx.session = {};
  if (ctx.session.state === undefined) ctx.session.state = FLOW.NONE;
  if (!ctx.session.draft) ctx.session.draft = {};
  if (!ctx.session.temp) ctx.session.temp = {};
  return ctx.session;
}

function clearFlow(ctx) {
  ensureSessionShape(ctx);
  ctx.session.state = FLOW.NONE;
  ctx.session.draft = {};
  ctx.session.temp = {};
}

function setFlow(ctx, state) {
  ensureSessionShape(ctx);
  ctx.session.state = state;
}

function getFlow(ctx) {
  ensureSessionShape(ctx);
  return ctx.session.state;
}

module.exports = { ensureSessionShape, clearFlow, setFlow, getFlow };
