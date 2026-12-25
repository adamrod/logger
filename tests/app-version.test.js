import { fakeWorkers, reloads, servedApp, visibilityListeners, worker } from './service-worker-stub.js';
import { initAppVersion } from '../js/app-version.js';
import { assertEqual, test } from './harness.js';
import { element } from './setup.js';

const shownVersion = () => element('app-version').textContent;

async function settle() {
  for (let tick = 0; tick < 5; tick += 1) await null;
}

function showApp(visibilityState) {
  document.visibilityState = visibilityState;
  visibilityListeners.forEach((listener) => listener());
  document.visibilityState = 'visible';
}

test('Settings shows the version of the worker serving the app', async () => {
  await settle();
  assertEqual(shownVersion(), 'Version 138');
});

test('the app checks for a new version when it is opened', async () => {
  await settle();
  assertEqual(servedApp.registration.checks > 0, true);
});

test('the app checks for a new version each time it comes back on screen', async () => {
  await settle();
  const before = servedApp.registration.checks;
  showApp('hidden');
  assertEqual(servedApp.registration.checks, before, 'no check while hidden');
  showApp('visible');
  assertEqual(servedApp.registration.checks, before + 1, 'checked when shown');
});

test('a new version taking over reloads the app and shows its number', async () => {
  document.activeElement = null;
  const before = reloads.count;
  servedApp.takeOver(worker(139));
  await settle();
  assertEqual([reloads.count, shownVersion()], [before + 1, 'Version 139']);
});

test('an app opened without a worker still shows the installed version and is not reloaded', async () => {
  const workers = fakeWorkers({ active: worker(140) });
  initAppVersion();
  await settle();
  assertEqual(shownVersion(), 'Version 140', 'installed version');
  const before = reloads.count;
  workers.takeOver(worker(141));
  await settle();
  assertEqual([reloads.count, shownVersion()], [before, 'Version 141'], 'first worker takes over');
});
