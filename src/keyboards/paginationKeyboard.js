'use strict';

const { Markup } = require('telegraf');
const { CALLBACK } = require('../config/constants');
const { styledButton, chunkButtons } = require('./commonButtons');

function getPaginatedKeyboard({ items, page, pageSize, labelFn, dataFn, pageCallbackPrefix, extraRows = [] }) {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const safePage = Math.min(Math.max(page, 1), totalPages);
  const start = (safePage - 1) * pageSize;
  const pageItems = items.slice(start, start + pageSize);

  const rows = pageItems.map((item) => [
    Markup.button.callback(labelFn(item), dataFn(item))
  ]);

  const navRow = [];
  if (safePage > 1) {
    const prevBtn = Markup.button.callback('⬅️', `${pageCallbackPrefix}:${safePage - 1}`);
    prevBtn.style = 'primary';
    navRow.push(prevBtn);
  }
  if (totalPages > 1) {
    navRow.push(Markup.button.callback(`${safePage}/${totalPages}`, 'noop:page'));
  }
  if (safePage < totalPages) {
    const nextBtn = Markup.button.callback('➡️', `${pageCallbackPrefix}:${safePage + 1}`);
    nextBtn.style = 'primary';
    navRow.push(nextBtn);
  }
  if (navRow.length > 0) rows.push(navRow);

  for (const row of extraRows) rows.push(row);

  return { keyboard: Markup.inlineKeyboard(rows), totalPages, safePage, pageItems };
}

function buildRankedListWithNumberGrid({ items, page, lineFn, pageCallbackPrefix, header, extraRows = [] }) {
  const PAGE_SIZE = 10;
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const safePage = Math.min(Math.max(page, 1), totalPages);
  const start = (safePage - 1) * PAGE_SIZE;
  const pageItems = items.slice(start, start + PAGE_SIZE);

  const listLines = pageItems.map((item, i) => `<b>${start + i + 1}.</b> ${lineFn(item, i)}`);
  const text = (header ? `${header}\n\n` : '') + listLines.join('\n');

  const numberButtons = pageItems.map((item, i) => {
    const btn = Markup.button.callback(String(start + i + 1), `${CALLBACK.MOVIE_VIEW}:${item.code}`);
    btn.style = i % 2 === 0 ? 'primary' : 'success';
    return btn;
  });
  const rows = chunkButtons(numberButtons, 5);

  const navRow = [];
  if (safePage > 1) {
    navRow.push(styledButton('Oldingi', `${pageCallbackPrefix}:${safePage - 1}`, { style: 'primary' }));
  }
  if (totalPages > 1) {
    navRow.push(Markup.button.callback(`${safePage}/${totalPages}`, 'noop:page'));
  }
  if (safePage < totalPages) {
    navRow.push(styledButton('Keyingi', `${pageCallbackPrefix}:${safePage + 1}`, { style: 'primary' }));
  }
  if (navRow.length > 0) rows.push(navRow);

  for (const row of extraRows) rows.push(row);

  return { text, keyboard: Markup.inlineKeyboard(rows), totalPages, safePage };
}

module.exports = { getPaginatedKeyboard, buildRankedListWithNumberGrid };
