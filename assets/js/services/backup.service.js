// FINORA — CADANGAN DATA LOKAL
// Membuat berkas cadangan JSON dari seluruh tabel IndexedDB dan memulihkannya
// kembali secara atomik. Tidak ada data yang dikirim ke server.

import {
  getDatabaseVersion,
  getTableNames,
  readAllTables,
  replaceAllTables
} from '../storage/db.js';

export const BACKUP_APP = 'finora';
export const BACKUP_KIND = 'finora-backup';
export const BACKUP_FORMAT_VERSION = 1;
export const MAX_BACKUP_BYTES = 25 * 1024 * 1024;
const MAX_BACKUP_ROWS = 250000;

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function invalid(message) {
  return { valid: false, message };
}

export async function createBackup() {
  const data = await readAllTables();
  const counts = {};
  let totalRows = 0;

  for (const table of getTableNames()) {
    const rows = Array.isArray(data[table]) ? data[table] : [];
    data[table] = rows;
    counts[table] = rows.length;
    totalRows += rows.length;
  }

  return {
    app: BACKUP_APP,
    kind: BACKUP_KIND,
    formatVersion: BACKUP_FORMAT_VERSION,
    dbVersion: getDatabaseVersion(),
    exportedAt: new Date().toISOString(),
    totalRows,
    counts,
    data
  };
}

export function serializeBackup(backup) {
  return JSON.stringify(backup, null, 2);
}

export function getBackupFileName(date = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  const stamp = [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate())
  ].join('-');
  const time = `${pad(date.getHours())}${pad(date.getMinutes())}`;

  return `finora-backup-${stamp}-${time}.json`;
}

export function validateBackupPayload(payload) {
  if (!isPlainObject(payload)) {
    return invalid('Berkas bukan cadangan Finora yang valid.');
  }

  if (payload.app !== BACKUP_APP || payload.kind !== BACKUP_KIND) {
    return invalid('Berkas bukan cadangan Finora yang valid.');
  }

  const version = Number(payload.formatVersion);

  if (!Number.isInteger(version) || version < 1) {
    return invalid('Format berkas cadangan tidak dikenali.');
  }

  if (version > BACKUP_FORMAT_VERSION) {
    return invalid(
      'Cadangan dibuat oleh versi Finora yang lebih baru. Perbarui aplikasi terlebih dahulu.'
    );
  }

  if (!isPlainObject(payload.data)) {
    return invalid('Isi cadangan tidak lengkap.');
  }

  const tableNames = getTableNames();
  const data = {};
  const counts = {};
  let totalRows = 0;

  for (const table of tableNames) {
    const rows = payload.data[table] ?? [];

    if (!Array.isArray(rows)) {
      return invalid(`Data cadangan pada bagian "${table}" tidak valid.`);
    }

    const seenIds = new Set();

    for (const row of rows) {
      if (
        !isPlainObject(row) ||
        typeof row.id !== 'string' ||
        !row.id.trim()
      ) {
        return invalid('Ada data yang rusak di dalam berkas cadangan.');
      }

      if (seenIds.has(row.id)) {
        return invalid('Berkas cadangan berisi ID data yang ganda.');
      }

      seenIds.add(row.id);
    }

    data[table] = rows.map((row) => ({ ...row }));
    counts[table] = rows.length;
    totalRows += rows.length;
  }

  if (totalRows > MAX_BACKUP_ROWS) {
    return invalid('Berkas cadangan berisi terlalu banyak data.');
  }

  return {
    valid: true,
    data,
    counts,
    totalRows,
    formatVersion: version,
    exportedAt:
      typeof payload.exportedAt === 'string' ? payload.exportedAt : null
  };
}

export function parseBackupText(text) {
  if (typeof text !== 'string' || !text.trim()) {
    throw new Error('Berkas cadangan kosong.');
  }

  if (text.length > MAX_BACKUP_BYTES) {
    throw new Error('Ukuran berkas cadangan melebihi batas 25 MB.');
  }

  let payload;

  try {
    payload = JSON.parse(text);
  } catch {
    throw new Error('Berkas bukan cadangan Finora yang valid.');
  }

  const validation = validateBackupPayload(payload);

  if (!validation.valid) {
    throw new Error(validation.message);
  }

  return validation;
}

export async function restoreBackupData(data) {
  const validation = validateBackupPayload({
    app: BACKUP_APP,
    kind: BACKUP_KIND,
    formatVersion: BACKUP_FORMAT_VERSION,
    data
  });

  if (!validation.valid) {
    throw new Error(validation.message);
  }

  await replaceAllTables(validation.data);
  return validation;
}
