import {
  clearFormErrors,
  setButtonLoading,
  showFieldError
} from './components/states.js';
import { confirmDialog } from './components/modal.js';
import { renderIdentity } from './components/layout.js';
import { showToast } from './components/toast.js';
import {
  updateProfile,
  updateProfilePhoto
} from './services/profile.service.js';
import { fileToAvatarDataUrl } from './photo.js';
import {
  createBackup,
  getBackupFileName,
  MAX_BACKUP_BYTES,
  parseBackupText,
  restoreBackupData,
  serializeBackup
} from './services/backup.service.js';
import {
  readBackupFileText,
  saveBackupFile
} from './backup-file.js';
import {
  getThemePreference,
  onThemeChange,
  setThemePreference
} from './theme.js';
import { icon, refreshIcons } from './icons.js';
import { escapeHtml, formatDateTime, getErrorMessage } from './utils.js';

const THEME_HINTS = {
  light: 'Selalu menggunakan tema terang.',
  dark: 'Selalu menggunakan tema gelap.',
  system: 'Mengikuti pengaturan perangkat.'
};

const elements = {
  profileForm: document.getElementById('profile-form'),
  profileName: document.getElementById('profile-name'),
  profileMessage: document.getElementById('profile-message'),
  profileSubmit: document.getElementById('profile-submit'),
  photoInput: document.getElementById('profile-photo-input'),
  photoUpload: document.getElementById('profile-photo-upload'),
  photoRemove: document.getElementById('profile-photo-remove'),
  photoMessage: document.getElementById('profile-photo-message'),
  backupCreate: document.getElementById('backup-create'),
  backupRestore: document.getElementById('backup-restore'),
  backupFileInput: document.getElementById('backup-file-input'),
  backupMessage: document.getElementById('backup-message'),
  themeOptions: Array.from(document.querySelectorAll('[data-theme-option]')),
  themeHint: document.querySelector('[data-theme-hint]')
};

let currentUser = null;
let currentProfile = null;
let photoBound = false;
let themeBound = false;
let backupBound = false;

export async function initPage({ user, profile }) {
  currentUser = user;
  currentProfile = profile;
  elements.profileName.value = profile?.full_name || '';

  bindProfileForm();
  bindPhotoActions();
  bindBackupActions();
  bindThemeControls();
  syncThemeControls();
  renderProfilePhoto(profile);
  refreshIcons();
}

function bindProfileForm() {
  elements.profileForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFormErrors(elements.profileForm);
    hideStatus(elements.profileMessage);

    const fullName = elements.profileName.value.trim();

    if (!fullName) {
      showFieldError(elements.profileName, 'Nama lengkap wajib diisi.');
      return;
    }

    if (fullName.length > 120) {
      showFieldError(elements.profileName, 'Nama maksimal 120 karakter.');
      return;
    }

    setButtonLoading(elements.profileSubmit, true, 'Menyimpan...');

    try {
      const updated = await updateProfile(currentUser.id, { fullName });
      currentProfile = updated;
      renderIdentity({ profile: updated });
      showStatus(
        elements.profileMessage,
        'Profil berhasil diperbarui dan tersimpan di perangkat ini.',
        'success'
      );
      showToast('Profil berhasil diperbarui.', 'success');
    } catch (error) {
      console.error('Failed to update profile:', error);
      showStatus(
        elements.profileMessage,
        getErrorMessage(error, 'Profil gagal diperbarui. Silakan coba lagi.'),
        'error'
      );
    } finally {
      setButtonLoading(elements.profileSubmit, false);
    }
  });
}

function bindPhotoActions() {
  if (photoBound) {
    return;
  }

  photoBound = true;
  elements.photoUpload?.addEventListener('click', () => {
    elements.photoInput?.click();
  });
  elements.photoInput?.addEventListener('change', handlePhotoUpload);
  elements.photoRemove?.addEventListener('click', handlePhotoRemove);
}

async function handlePhotoUpload() {
  const file = elements.photoInput?.files?.[0];

  if (!file) {
    return;
  }

  hideStatus(elements.photoMessage);
  setButtonLoading(elements.photoUpload, true, 'Memproses...');

  try {
    const dataUrl = await fileToAvatarDataUrl(file);
    const updated = await updateProfilePhoto(currentUser.id, dataUrl);

    currentProfile = updated;
    renderIdentity({ profile: updated });
    showStatus(
      elements.photoMessage,
      'Foto profil berhasil disimpan di perangkat ini.',
      'success'
    );
    showToast('Foto profil berhasil diperbarui.', 'success');
  } catch (error) {
    console.error('Failed to update profile photo:', error);
    showStatus(
      elements.photoMessage,
      getErrorMessage(error, 'Foto profil gagal disimpan. Coba lagi.'),
      'error'
    );
  } finally {
    setButtonLoading(elements.photoUpload, false);
    renderProfilePhoto(currentProfile);

    if (elements.photoInput) {
      elements.photoInput.value = '';
    }
  }
}

async function handlePhotoRemove() {
  if (!currentProfile?.photo) {
    return;
  }

  const confirmed = await confirmDialog({
    title: 'Hapus foto profil?',
    message:
      'Foto profil akan dihapus dari perangkat ini. Nama dan seluruh catatan keuangan tetap tersimpan.',
    confirmLabel: 'Hapus Foto',
    cancelLabel: 'Batal',
    danger: true
  });

  if (!confirmed) {
    return;
  }

  hideStatus(elements.photoMessage);
  setButtonLoading(elements.photoRemove, true, 'Menghapus...');

  try {
    const updated = await updateProfilePhoto(currentUser.id, null);

    currentProfile = updated;
    renderIdentity({ profile: updated });
    showStatus(
      elements.photoMessage,
      'Foto profil berhasil dihapus.',
      'success'
    );
    showToast('Foto profil berhasil dihapus.', 'success');
  } catch (error) {
    console.error('Failed to remove profile photo:', error);
    showStatus(
      elements.photoMessage,
      getErrorMessage(error, 'Foto profil gagal dihapus. Coba lagi.'),
      'error'
    );
  } finally {
    setButtonLoading(elements.photoRemove, false);
    renderProfilePhoto(currentProfile);
  }
}

function renderProfilePhoto(profile) {
  const hasPhoto = Boolean(profile?.photo);
  const uploadLabel = elements.photoUpload?.querySelector('span');

  if (uploadLabel) {
    uploadLabel.textContent = hasPhoto ? 'Ganti Foto' : 'Tambah Foto';
  }

  if (elements.photoRemove) {
    elements.photoRemove.hidden = !hasPhoto;
  }
}

function bindBackupActions() {
  if (backupBound) {
    return;
  }

  backupBound = true;
  elements.backupCreate?.addEventListener('click', handleBackupCreate);
  elements.backupRestore?.addEventListener('click', () => {
    if (elements.backupFileInput) {
      elements.backupFileInput.value = '';
      elements.backupFileInput.click();
    }
  });
  elements.backupFileInput?.addEventListener('change', handleBackupRestore);
}

async function handleBackupCreate() {
  hideStatus(elements.backupMessage);
  setButtonLoading(elements.backupCreate, true, 'Menyiapkan...');

  try {
    const backup = await createBackup();
    const filename = getBackupFileName();
    const result = await saveBackupFile(filename, serializeBackup(backup));

    if (result === 'cancelled') {
      showToast('Berbagi cadangan dibatalkan.', 'info');
      return;
    }

    const locationMessage =
      result === 'downloaded'
        ? ` dan diunduh sebagai ${filename}`
        : ' dan siap disimpan melalui lembar berbagi';

    showStatus(
      elements.backupMessage,
      `Cadangan berhasil dibuat (${backup.totalRows} data)${locationMessage}.`,
      'success'
    );
    showToast('Cadangan berhasil dibuat.', 'success');
  } catch (error) {
    console.error('Failed to create backup:', error);
    showStatus(
      elements.backupMessage,
      getErrorMessage(error, 'Cadangan gagal dibuat. Silakan coba lagi.'),
      'error'
    );
  } finally {
    setButtonLoading(elements.backupCreate, false);
  }
}

async function handleBackupRestore() {
  const file = elements.backupFileInput?.files?.[0];

  if (!file) {
    return;
  }

  hideStatus(elements.backupMessage);

  if (Number(file.size) > MAX_BACKUP_BYTES) {
    showStatus(
      elements.backupMessage,
      'Ukuran berkas cadangan melebihi batas 25 MB.',
      'error'
    );
    resetBackupInput();
    return;
  }

  setButtonLoading(elements.backupRestore, true, 'Memeriksa...');

  let backup;

  try {
    backup = parseBackupText(await readBackupFileText(file));
  } catch (error) {
    console.error('Failed to validate backup file:', error);
    setButtonLoading(elements.backupRestore, false);
    showStatus(
      elements.backupMessage,
      getErrorMessage(error, 'Berkas cadangan tidak dapat dibaca.'),
      'error'
    );
    resetBackupInput();
    return;
  }

  setButtonLoading(elements.backupRestore, false);
  resetBackupInput();

  const exportedAt = formatDateTime(backup.exportedAt);
  const exportInfo =
    exportedAt !== '-'
      ? ` yang dibuat pada ${exportedAt}`
      : '';

  const confirmed = await confirmDialog({
    title: 'Pulihkan data dari cadangan?',
    message: `Berkas berisi ${backup.totalRows} data${exportInfo}. Seluruh data yang saat ini tersimpan di perangkat akan diganti dengan isi cadangan. Tindakan ini tidak dapat dibatalkan.`,
    confirmLabel: 'Pulihkan Data',
    cancelLabel: 'Batal',
    danger: true
  });

  if (!confirmed) {
    return;
  }

  hideStatus(elements.backupMessage);
  setButtonLoading(elements.backupRestore, true, 'Memulihkan...');

  try {
    await restoreBackupData(backup.data);
    showStatus(
      elements.backupMessage,
      'Data berhasil dipulihkan. Memuat ulang halaman...',
      'success'
    );
    showToast('Data berhasil dipulihkan.', 'success');

    if (elements.backupCreate) {
      elements.backupCreate.disabled = true;
    }

    globalThis.setTimeout(() => window.location.reload(), 800);
  } catch (error) {
    console.error('Failed to restore backup:', error);
    setButtonLoading(elements.backupRestore, false);
    showStatus(
      elements.backupMessage,
      getErrorMessage(error, 'Data gagal dipulihkan. Data lama tetap utuh.'),
      'error'
    );
  }
}

function resetBackupInput() {
  if (elements.backupFileInput) {
    elements.backupFileInput.value = '';
  }
}

function bindThemeControls() {
  if (themeBound) {
    return;
  }

  themeBound = true;
  elements.themeOptions.forEach((button) => {
    button.addEventListener('click', () => {
      const preference = button.dataset.themeOption;

      if (preference) {
        setThemePreference(preference);
      }
    });
  });

  onThemeChange(syncThemeControls);
}

function syncThemeControls() {
  const preference = getThemePreference();

  elements.themeOptions.forEach((button) => {
    const isActive = button.dataset.themeOption === preference;

    button.classList.toggle('is-active', isActive);
    button.setAttribute('aria-pressed', String(isActive));
  });

  if (elements.themeHint) {
    elements.themeHint.textContent = THEME_HINTS[preference] || THEME_HINTS.system;
  }
}

function showStatus(element, message, type = 'error') {
  if (!element) {
    return;
  }

  element.hidden = false;
  element.className = `form-status form-status-${type}`;
  element.innerHTML = `
    <span class="form-status-icon">${icon(
      type === 'success' ? 'check-circle-2' : 'alert-circle'
    )}</span>
    <span>${escapeHtml(message)}</span>
  `;
  refreshIcons();
}

function hideStatus(element) {
  if (!element) {
    return;
  }

  element.hidden = true;
  element.textContent = '';
}
