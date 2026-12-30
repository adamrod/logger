import { onChange } from '../js/events.js';
import { formatIsoDate } from '../js/format.js';
import { dayPath } from '../js/plan.js';
import { enterPlan, syncPlan } from '../js/plan-screen.js';
import { updateSettings } from '../js/settings.js';
import { bodyWeights } from '../js/store.js';
import { initSyncStatus, renderSyncStatus } from '../js/sync-status.js';
import { sync } from '../js/sync.js';
import { assertEqual, test } from './harness.js';
import { element, handleFetch } from './setup.js';

const button = element('sync-status');
const planText = element('plan-text');
const today = dayPath(new Date());
let files = {};
let writeCount = 0;
let isStarted = false;
let isDown = false;

async function open() {
  if (!isStarted) {
    isStarted = true;
    initSyncStatus();
    onChange(renderSyncStatus);
  }
  files = {};
  isDown = false;
  navigator.onLine = true;
  handleFetch(async (url, { method = 'GET', body } = {}) => {
    if (isDown) throw new TypeError('offline');
    const path = url.split('/contents/')[1];
    if (method === 'PUT') return write(path, JSON.parse(body));
    return path in files ? respond(200, files[path]) : respond(404);
  });
  await syncAll();
}

const respond = (status, body = {}) => ({ ok: status === 200, status, json: async () => body });
const syncAll = () => Promise.all([sync(), syncPlan()]);

function write(path, { content, sha }) {
  if (sha !== files[path]?.sha) return respond(409);
  changeElsewhere(path, content);
  return respond(200, { content: files[path] });
}

function changeElsewhere(path, content) {
  writeCount += 1;
  files[path] = { content, sha: `sha-${writeCount}` };
}

async function settle() {
  for (let tick = 0; tick < 2000; tick += 1) await null;
}

async function tap() {
  button.dispatch('click', {});
  await settle();
}

function typePlan(text) {
  planText.value = text;
  planText.dispatch('input', {});
}

const shown = () => `${button.getAttribute('data-sync')}: ${button.getAttribute('aria-label')}`;

test('one sync status covers entries and plans', async () => {
  await open();
  assertEqual(shown(), 'synced: Synced');
  isDown = true;
  await syncPlan();
  assertEqual(shown(), 'failed: Sync failed', 'only the plan failed');
  isDown = false;
  await syncPlan();
  isDown = true;
  bodyWeights.add({ weight: 63 });
  await sync();
  assertEqual(shown(), 'failed: Sync failed', 'only the entries failed');
});

test('tapping the sync status syncs entries and plans', async () => {
  await open();
  await enterPlan();
  isDown = true;
  bodyWeights.add({ weight: 64 });
  typePlan('# Written offline');
  await syncAll();
  isDown = false;
  button.dispatch('click', {});
  assertEqual(shown(), 'syncing: Syncing…');
  await settle();
  assertEqual(shown(), 'synced: Synced');
  assertEqual(atob(files['data/bodyweight.csv'].content).includes(',64'), true, 'entry sent');
  assertEqual(atob(files[today].content), '# Written offline', 'plan sent');
});

test('the sync status tells being offline from a failure', async () => {
  await open();
  isDown = true;
  navigator.onLine = false;
  bodyWeights.add({ weight: 65 });
  await syncAll();
  assertEqual(shown(), 'failed: Offline');
  navigator.onLine = true;
  isDown = false;
  await tap();
  assertEqual(shown(), 'synced: Synced');
});

test('changes waiting to be sent show as not synced', async () => {
  await open();
  await enterPlan();
  typePlan('# Still typing');
  assertEqual(shown(), 'pending: Not synced');
  await tap();
  assertEqual(shown(), 'synced: Synced');
});

test('tapping the sync status opens the plan day that has two versions', async () => {
  await open();
  await enterPlan();
  typePlan('# Mine');
  changeElsewhere(today, btoa('# Theirs'));
  location.hash = '#body-weight';
  await tap();
  assertEqual([shown(), location.hash], ['failed: 2 versions', '#body-weight']);
  await tap();
  assertEqual([location.hash, element('plan-date').value], ['#plan', formatIsoDate(new Date())]);
  typePlan('# Theirs');
  await syncPlan();
  assertEqual(shown(), 'synced: Synced');
});

test('without a repository there is no sync status', async () => {
  await open();
  updateSettings({ token: '' });
  assertEqual(button.hidden, true);
  updateSettings({ token: 'token' });
  assertEqual(button.hidden, false);
});
