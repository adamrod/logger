import { keepAwake } from './keep-awake.js';
import { getSettings, updateSettings } from './settings.js';
import { entryLogs } from './store.js';
import { zip } from './zip.js';

const settingInputs = document.querySelectorAll('[data-setting]');
const screenTimeoutSelect = document.getElementById('setting-screen-timeout');
const exportButton = document.getElementById('export-data');

export function initSettings() {
  settingInputs.forEach((input) => input.addEventListener('change', () => {
    updateSettings({ [input.dataset.setting]: input.value.trim() });
  }));
  screenTimeoutSelect.addEventListener('change', () => {
    updateSettings({ screenTimeout: Number(screenTimeoutSelect.value) });
    keepAwake();
  });
  exportButton.addEventListener('click', exportData);
}

export function renderSettings() {
  const settings = getSettings();
  settingInputs.forEach((input) => {
    if (input !== document.activeElement) input.value = settings[input.dataset.setting];
  });
  screenTimeoutSelect.value = settings.screenTimeout;
}

async function exportData() {
  const archive = await zip(entryLogs.map((log) => ({ name: log.file, text: log.asCsv() })));
  download(new Blob([archive], { type: 'application/zip' }), `logger-${fileDate(new Date())}.zip`);
}

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const fileDate = (date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()]
  .map((part) => String(part).padStart(2, '0'))
  .join('-');
