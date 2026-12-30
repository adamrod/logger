import { CLOUD_ALERT_ICON, CLOUD_CHECK_ICON, CLOUD_ICON } from './icons.js';
import { hasPlanConflict, planSyncStatus, showPlanConflict, syncPlan } from './plan-screen.js';
import { isSyncConfigured } from './settings.js';
import { hasUnsyncedChanges, sync, syncState } from './sync.js';

const ICONS = { syncing: CLOUD_ICON, failed: CLOUD_ALERT_ICON, pending: CLOUD_ICON, synced: CLOUD_CHECK_ICON };
const MOST_URGENT_FIRST = Object.keys(ICONS);

let buttons = [];

export function initSyncStatus() {
  buttons = [...document.querySelectorAll('.sync-status')];
  buttons.forEach((button) => button.addEventListener('click', syncEverything));
}

export function renderSyncStatus() {
  const { kind, text } = currentStatus();
  buttons.forEach((button) => {
    button.hidden = !isSyncConfigured();
    button.setAttribute('aria-label', text);
    if (button.getAttribute('data-sync') === kind) return;
    button.setAttribute('data-sync', kind);
    button.innerHTML = ICONS[kind];
  });
}

function syncEverything() {
  sync();
  if (!hasPlanConflict()) return syncPlan();
  showPlanConflict();
  location.hash = '#plan';
}

function currentStatus() {
  const statuses = [planSyncStatus(), entriesStatus()];
  const urgent = MOST_URGENT_FIRST.find((kind) => statuses.some((status) => status.kind === kind));
  return statuses.find(({ kind }) => kind === urgent);
}

function entriesStatus() {
  if (syncState.running || syncState.scheduled) return { kind: 'syncing', text: 'Syncing…' };
  if (!hasUnsyncedChanges() && !syncState.error) return { kind: 'synced', text: 'Synced' };
  if (!navigator.onLine) return { kind: 'failed', text: 'Offline' };
  return syncState.error ? { kind: 'failed', text: 'Sync failed' } : { kind: 'pending', text: 'Not synced' };
}
