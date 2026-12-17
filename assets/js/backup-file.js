// FINORA — BERKAS CADANGAN
// Menyimpan berkas cadangan di browser (unduhan) atau membagikannya lewat
// lembar berbagi Android agar dapat disimpan ke Files/Drive oleh pengguna.

import {
  Capacitor,
  Directory,
  Encoding,
  Filesystem,
  Share
} from '../vendor/capacitor.bundle.js';

function downloadInBrowser(filename, content) {
  const blob = new Blob([content], {
    type: 'application/json;charset=utf-8'
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  globalThis.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function isShareCancelled(error) {
  return /cancel/i.test(String(error?.message || error || ''));
}

export function readBackupFileText(file) {
  if (typeof file?.text === 'function') {
    return file.text();
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () =>
      reject(new Error('Berkas cadangan tidak dapat dibaca. Coba pilih ulang.'));

    try {
      reader.readAsText(file);
    } catch (error) {
      reject(new Error('Berkas cadangan tidak dapat dibaca. Coba pilih ulang.'));
    }
  });
}

export async function saveBackupFile(filename, content) {
  if (Capacitor?.isNativePlatform?.()) {
    const written = await Filesystem.writeFile({
      path: filename,
      data: content,
      directory: Directory.Cache,
      encoding: Encoding.UTF8
    });

    try {
      await Share.share({
        title: 'Cadangan Data Finora',
        text: 'Berkas cadangan data lokal Finora.',
        files: [written.uri],
        dialogTitle: 'Simpan atau bagikan cadangan'
      });
      return 'shared';
    } catch (error) {
      if (isShareCancelled(error)) {
        return 'cancelled';
      }

      throw error;
    }
  }

  downloadInBrowser(filename, content);
  return 'downloaded';
}
