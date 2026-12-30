const VERSION = 190;
const CACHE = `logger-v${VERSION}`;
const SERVER_CLOCK_SPREAD_MS = 20_000;
const APP_SHELL = [
  './',
  'index.html',
  'style.css',
  'manifest.webmanifest',
  'js/analysis-screen.js',
  'js/analysis.js',
  'js/app-version.js',
  'js/app.js',
  'js/body-weight-chart.js',
  'js/body-weight-goal-form.js',
  'js/body-weight-goal.js',
  'js/body-weight-screen.js',
  'js/body-weight-trend.js',
  'js/calendar.js',
  'js/climb-analysis-screen.js',
  'js/chart-controls.js',
  'js/checkin-card.js',
  'js/checkin.js',
  'js/chip-row.js',
  'js/climb-calendar-screen.js',
  'js/climb-charts.js',
  'js/climb-history.js',
  'js/climb-report.js',
  'js/climb-screen.js',
  'js/climb-session-screen.js',
  'js/climbing.js',
  'js/competition-form.js',
  'js/competition-screen.js',
  'js/competition.js',
  'js/competitions.js',
  'js/csv.js',
  'js/day-calendar-screen.js',
  'js/day-screen.js',
  'js/day-summary.js',
  'js/entry-editor.js',
  'js/entry-log.js',
  'js/events.js',
  'js/exercise-note.js',
  'js/exercise-picker.js',
  'js/exercises.js',
  'js/format.js',
  'js/github.js',
  'js/goal-editor.js',
  'js/goals-screen.js',
  'js/goals.js',
  'js/gym-form.js',
  'js/gyms.js',
  'js/highlight.js',
  'js/history.js',
  'js/hold-step.js',
  'js/icons.js',
  'js/keep-awake.js',
  'js/line-chart.js',
  'js/month-calendar.js',
  'js/log-screen.js',
  'js/name-list.js',
  'js/number-field.js',
  'js/picker-menu.js',
  'js/plan-links.js',
  'js/plan-marks.js',
  'js/plan-progress.js',
  'js/plan-screen.js',
  'js/plan.js',
  'js/plan-view.js',
  'js/set-count.js',
  'js/set-history.js',
  'js/rpe.js',
  'js/settings-screen.js',
  'js/settings.js',
  'js/stopwatch.js',
  'js/store.js',
  'js/sync-status.js',
  'js/sync.js',
  'js/undo-buttons.js',
  'js/undo.js',
  'js/variant-picker.js',
  'js/when-field.js',
  'js/zip.js',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(cacheOneDeploy());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;

  event.respondWith(fromThisVersion(request));
});

self.addEventListener('message', (event) => {
  if (event.data === 'version') event.ports[0].postMessage(VERSION);
  if (event.data === 'activate') self.skipWaiting();
});

async function cacheOneDeploy() {
  const [worker, ...shell] = await Promise.all(['sw.js', ...APP_SHELL].map((path) => fetch(path, { cache: 'reload' })));
  const isOneDeploy = shell.every((response) => response.ok) && areFromOneDeploy([worker, ...shell]);
  const isThisVersion = (await worker.text()).includes(`const VERSION = ${VERSION};`);
  if (!isOneDeploy || !isThisVersion) throw new Error('The server mixed files from different deploys, retry later');
  const cache = await caches.open(CACHE);
  await Promise.all(APP_SHELL.map((path, index) => cache.put(path, shell[index])));
}

function areFromOneDeploy(responses) {
  const times = responses.map((response) => Date.parse(response.headers.get('last-modified')));
  return Math.max(...times) - Math.min(...times) <= SERVER_CLOCK_SPREAD_MS;
}

async function fromThisVersion(request) {
  const cache = await caches.open(CACHE);
  return (await cache.match(request, { ignoreSearch: true })) ?? fetch(request);
}
