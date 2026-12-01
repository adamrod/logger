import { registration, visibilityListeners } from './service-worker-stub.js';
import '../js/app-version.js';
import { assertEqual, test } from './harness.js';

function showApp(visibilityState) {
  document.visibilityState = visibilityState;
  visibilityListeners.forEach((listener) => listener());
  document.visibilityState = 'visible';
}

test('the app checks for a new version each time it comes back on screen', async () => {
  await null;
  const before = registration.checks;
  showApp('hidden');
  assertEqual(registration.checks, before, 'no check while hidden');
  showApp('visible');
  assertEqual(registration.checks, before + 1, 'checked when shown');
});
