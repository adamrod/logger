const versionEl = document.getElementById('app-version');

let shownWorker = null;

export function initAppVersion() {
  const workers = navigator.serviceWorker;
  if (!workers) return;
  const servedBy = workers.controller;
  workers.addEventListener('controllerchange', () => {
    showVersionOf(workers.controller);
    if (servedBy) reloadWhenIdle();
  });
  workers.register('sw.js', { updateViaCache: 'none' }).then((registration) => {
    activateUpdates(registration);
    checkForUpdate(registration);
    document.addEventListener('visibilitychange', () => checkForUpdate(registration));
  });
  workers.ready.then((registration) => showVersionOf(workers.controller ?? registration.active));
}

function checkForUpdate(registration) {
  if (document.visibilityState === 'visible') registration.update().catch(() => {});
}

function activateUpdates(registration) {
  if (registration.waiting) activate(registration.waiting);
  if (registration.installing) activateWhenInstalled(registration.installing);
  registration.addEventListener('updatefound', () => activateWhenInstalled(registration.installing));
}

function activateWhenInstalled(worker) {
  worker.addEventListener('statechange', () => {
    if (worker.state === 'installed') activate(worker);
  });
}

function activate(worker) {
  worker.postMessage('activate');
}

async function showVersionOf(worker) {
  shownWorker = worker;
  const version = await askVersion(worker);
  if (worker === shownWorker) versionEl.textContent = `Version ${version}`;
}

function askVersion(worker) {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = (event) => resolve(event.data);
    worker.postMessage('version', [channel.port2]);
  });
}

function reloadWhenIdle() {
  if (!document.activeElement?.matches('input, textarea, select')) return location.reload();
  document.addEventListener('visibilitychange', () => location.reload(), { once: true });
}

initAppVersion();
