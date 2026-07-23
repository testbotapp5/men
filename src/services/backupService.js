'use strict';

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const archiver = require('archiver');
const { BACKUPS_DIR, FILES } = require('../database/paths');
const { writeJsonDirect } = require('../database/jsonStore');
const { isValidShape } = require('../database/schema');
const { LIMITS } = require('../config/constants');
const { logger } = require('./logger');

function timestampSlug() {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

async function createBackup() {
  await fsp.mkdir(BACKUPS_DIR, { recursive: true });
  const fileName = `backup_${timestampSlug()}.zip`;
  const outputPath = path.join(BACKUPS_DIR, fileName);

  await new Promise((resolve, reject) => {
    const output = fs.createWriteStream(outputPath);
    const archive = archiver('zip', { zlib: { level: 9 } });

    output.on('close', resolve);
    archive.on('error', reject);
    output.on('error', reject);

    archive.pipe(output);

    for (const [name, filePath] of Object.entries(FILES)) {
      if (fs.existsSync(filePath)) {
        archive.file(filePath, { name: `${name}.json` });
      }
    }

    archive.finalize();
  });

  logger.admin('backup', `Backup yaratildi: ${fileName}`);
  await rotateOldBackups();
  return outputPath;
}

async function rotateOldBackups(keepCount = LIMITS.MAX_BACKUPS_KEPT) {
  const files = (await fsp.readdir(BACKUPS_DIR))
    .filter((f) => f.startsWith('backup_') && f.endsWith('.zip'))
    .map((f) => ({ name: f, fullPath: path.join(BACKUPS_DIR, f) }))
    .map((f) => ({ ...f, mtime: fs.statSync(f.fullPath).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);

  const toDelete = files.slice(keepCount);
  for (const file of toDelete) {
    await fsp.unlink(file.fullPath).catch(() => {});
    logger.info('backup', `Eski backup o'chirildi: ${file.name}`);
  }
}

async function listBackups() {
  await fsp.mkdir(BACKUPS_DIR, { recursive: true });
  const files = (await fsp.readdir(BACKUPS_DIR))
    .filter((f) => f.startsWith('backup_') && f.endsWith('.zip'));

  return files
    .map((f) => {
      const fullPath = path.join(BACKUPS_DIR, f);
      const stat = fs.statSync(fullPath);
      return { name: f, fullPath, size: stat.size, createdAt: stat.mtime };
    })
    .sort((a, b) => b.createdAt - a.createdAt);
}

async function restoreBackup(backupFileName) {
  const AdmZip = requireAdmZipOrFallback();
  const backupPath = path.join(BACKUPS_DIR, backupFileName);

  if (!fs.existsSync(backupPath)) {
    throw new Error(`Backup fayl topilmadi: ${backupFileName}`);
  }

  await createBackup();

  const zip = new AdmZip(backupPath);
  const entries = zip.getEntries();

  const parsed = [];
  for (const entry of entries) {
    if (entry.isDirectory) continue;
    const name = entry.entryName.replace(/\.json$/, '');
    const targetPath = FILES[name];
    if (!targetPath) continue;

    const content = entry.getData().toString('utf8');
    let data;
    try {
      data = JSON.parse(content);
    } catch (err) {
      throw new Error(`Backup ichidagi "${entry.entryName}" fayli buzilgan, tiklash to'xtatildi.`);
    }

    if (!isValidShape(name, data)) {
      throw new Error(`Backup ichidagi "${entry.entryName}" fayli noto'g'ri strukturaga ega, tiklash to'xtatildi.`);
    }

    parsed.push({ targetPath, data });
  }

  for (const { targetPath, data } of parsed) {
    await writeJsonDirect(targetPath, data);
  }

  logger.admin('backup', `Backupdan tiklandi: ${backupFileName}`);
}

function requireAdmZipOrFallback() {
  try {
    return require('adm-zip');
  } catch (_) {
    throw new Error(
      'Backupni tiklash uchun "adm-zip" paketi o\'rnatilishi kerak: npm install adm-zip --save'
    );
  }
}

module.exports = { createBackup, listBackups, restoreBackup, rotateOldBackups };
