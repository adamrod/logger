import { onChange } from '../js/events.js';
import { bodyWeights } from '../js/store.js';
import { syncPlan } from '../js/plan-screen.js';
import { initSyncStatus, renderSyncStatus } from '../js/sync-status.js';
import { sync } from '../js/sync.js';
import { assertEqual, test } from './harness.js';
import { element, handleFetch } from './setup.js';

const buttons = [element('sync-status-plan'), element('sync-status-sets')];
let isStarted = false;
let isDown = false;

async function open() {
  if (!isStarted) {
    isStarted = true;
    const { querySelectorAll } = document;
    document.querySelectorAll = () => buttons;
    initSyncStatus();
    document.querySelectorAll = querySelectorAll;
    onChange(renderSyncStatus);
  }
  const files = {};
  handleFetch(async (url, { method = 'GET', body } = {}) => {
    if (isDown) throw new TypeError('offline');
    const file = url.split('/contents/')[1];
    if (method === 'PUT') files[file] = JSON.parse(body).content;
    return file in files || method === 'PUT'
      ? { ok: true, status: 200, json: async () => ({ content: files[file], sha: 'sha' }) }
      : { ok: false, status: 404, json: async () => ({}) };
  });
  await Promise.all([sync(), syncPlan()]);
}

async function settle() {
  for (let tick = 0; tick < 2000; tick += 1) await null;
}

const shown = () => buttons.map((button) => `${button.getAttribute('data-sync')}: ${button.getAttribute('aria-label')}`);
const everywhere = (status) => [status, status];

test('every screen shows the same sync status, for entries and plans together', async () => {
  await open();
  assertEqual(shown(), everywhere('synced: Synced'));
  isDown = true;
  await syncPlan();
  assertEqual(shown(), everywhere('failed: Sync failed'), 'a plan problem shows on all screens');
  isDown = false;
  await syncPlan();
  isDown = true;
  bodyWeights.add({ weight: 63 });
  await sync();
  assertEqual(shown(), everywhere('failed: Sync failed'), 'an unsent entry shows on the plan too');
});

test('tapping the status syncs entries and plans', async () => {
  await open();
  isDown = true;
  await Promise.all([sync(), syncPlan()]);
  isDown = false;
  buttons[1].dispatch('click', {});
  assertEqual(shown(), everywhere('syncing: Syncing…'));
  await settle();
  assertEqual(shown(), everywhere('synced: Synced'));
});
