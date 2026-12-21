import { getSettings, updateSettings } from '../js/settings.js';
import { assertEqual, test } from './harness.js';
import { element, handleFetch } from './setup.js';

const tokenInput = Object.assign(element('setting-token'), { dataset: { setting: 'token' } });

async function openSettings() {
  document.querySelectorAll = () => [tokenInput];
  const { initSettings, renderSettings } = await import('../js/settings-screen.js');
  initSettings();
  return renderSettings;
}

async function settle() {
  for (let tick = 0; tick < 100; tick += 1) await null;
}

test('entering a token syncs at once, and Settings says why a sync failed', async () => {
  const { token } = getSettings();
  const renderSettings = await openSettings();
  const usedTokens = new Set();
  handleFetch(async (url, { headers }) => {
    usedTokens.add(headers.Authorization);
    return { status: 401, ok: false };
  });
  tokenInput.value = ' expired ';
  tokenInput.dispatch('change', {});
  await settle();
  renderSettings();
  assertEqual([...usedTokens], ['Bearer expired'], 'synced with the new token');
  assertEqual([element('sync-error').hidden, element('sync-error').textContent], [false, 'The access token was rejected.'], 'reason');
  updateSettings({ token });
});
