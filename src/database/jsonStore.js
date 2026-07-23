'use strict';

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { DATA_DIR, BACKUPS_DIR, LOGS_DIR, FILES } = require('./paths');
const { getDefault, isValidShape } = require('./schema');

const writeQueues = new Map();
const cache = new Map();

function nameFromPath(filePath) {
  const entry = Object.entries(FILES).find(([, p]) => p === filePath);
  return entry ? entry[0] : path.basename(filePath, '.json');
}

async function ensureDirectories() {
  await fsp.mkdir(DATA_DIR, { recursive: true });
  await fsp.mkdir(BACKUPS_DIR, { recursive: true });
  await fsp.mkdir(LOGS_DIR, { recursive: true });
}

async function ensureAllFiles() {
  await ensureDirectories();
  const actions = [];

  for (const [name, filePath] of Object.entries(FILES)) {
    const exists = fs.existsSync(filePath);
    if (!exists) {
      await writeFileAtomic(filePath, getDefault(name));
      actions.push(`Yaratildi: ${name}.json (mavjud emas edi)`);
      continue;
    }

    try {
      const raw = await fsp.readFile(filePath, 'utf8');
      const parsed = raw.trim() === '' ? getDefault(name) : JSON.parse(raw);
      if (!isValidShape(name, parsed)) {
        throw new Error('noto\'g\'ri struktura');
      }
    } catch (err) {
      const quarantinePath = `${filePath}.corrupted-${Date.now()}`;
      try {
        await fsp.rename(filePath, quarantinePath);
      } catch (_) {
      }
      await writeFileAtomic(filePath, getDefault(name));
      actions.push(
        `TUZATILDI: ${name}.json buzilgan edi (${err.message}). ` +
        `Eski nusxa saqlandi: ${path.basename(quarantinePath)}, yangi bo'sh fayl yaratildi.`
      );
    }
  }

  return actions;
}

async function writeFileAtomic(filePath, data) {
  const dir = path.dirname(filePath);
  await fsp.mkdir(dir, { recursive: true });
  const tmpPath = path.join(dir, `.${path.basename(filePath)}.tmp-${process.pid}-${Date.now()}`);
  const json = JSON.stringify(data, null, 2);
  await fsp.writeFile(tmpPath, json, 'utf8');
  await fsp.rename(tmpPath, filePath);
}

async function readJson(filePath) {
  if (cache.has(filePath)) {
    return clone(cache.get(filePath));
  }

  const name = nameFromPath(filePath);
  let data;
  try {
    const raw = await fsp.readFile(filePath, 'utf8');
    data = raw.trim() === '' ? getDefault(name) : JSON.parse(raw);
    if (!isValidShape(name, data)) throw new Error('noto\'g\'ri struktura');
  } catch (err) {
    data = getDefault(name);
    await writeFileAtomic(filePath, data).catch(() => {});
  }

  cache.set(filePath, clone(data));
  return clone(data);
}

async function updateJson(filePath, mutator) {
  const previousInQueue = writeQueues.get(filePath) || Promise.resolve();

  const task = previousInQueue
    .catch(() => {})
    .then(async () => {
      const current = await readJson(filePath);
      const next = await mutator(current);
      await writeFileAtomic(filePath, next);
      cache.set(filePath, clone(next));
      return next;
    });

  writeQueues.set(filePath, task);
  return task;
}

async function writeJsonDirect(filePath, data) {
  const previousInQueue = writeQueues.get(filePath) || Promise.resolve();

  const task = previousInQueue
    .catch(() => {})
    .then(async () => {
      await writeFileAtomic(filePath, data);
      cache.set(filePath, clone(data));
      return data;
    });

  writeQueues.set(filePath, task);
  return task;
}

function invalidateCache(filePath) {
  if (filePath) {
    cache.delete(filePath);
  } else {
    cache.clear();
  }
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

module.exports = {
  ensureAllFiles,
  readJson,
  updateJson,
  writeFileAtomic,
  writeJsonDirect,
  invalidateCache
};
