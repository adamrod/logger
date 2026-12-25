import { parseCsv } from './csv.js';
import { notifyChange } from './events.js';
import { escapeHtml } from './format.js';
import { readFile } from './github.js';
import { describeGoal, groupGoals } from './goals.js';
import { getSettings, isSyncConfigured } from './settings.js';
import { climbs, sets } from './store.js';

const GOALS_FILE = 'data/goals.csv';
const STORAGE_KEY = 'logger.goals.csv';

const screenEl = document.getElementById('screen-goals');
const statusEl = document.getElementById('goals-status');
const emptyEl = document.getElementById('goals-empty');

let goals = parseCsv(localStorage.getItem(STORAGE_KEY) ?? '');
let isLoading = false;
let problem = '';

export function initGoals() {
  document.addEventListener('visibilitychange', refreshIfShown);
  window.addEventListener('online', refreshIfShown);
}

export async function enterGoals() {
  if (!isSyncConfigured() || isLoading) return;
  isLoading = true;
  notifyChange();
  problem = await loadGoals().then(() => '', problemText);
  isLoading = false;
  notifyChange();
}

async function loadGoals() {
  const file = await readFile(getSettings(), GOALS_FILE);
  if (!file) return;
  localStorage.setItem(STORAGE_KEY, file.text);
  goals = parseCsv(file.text);
}

export function renderGoals() {
  const groups = groupGoals(goals);
  const logs = { sets: sets.getEntries(), climbs: climbs.getEntries() };
  statusEl.textContent = problem;
  emptyEl.hidden = groups.some((group) => group.goals.length);
  emptyEl.textContent = emptyText();
  groups.forEach((group) => renderGroup(group, logs));
}

function refreshIfShown() {
  if (document.visibilityState === 'visible' && !screenEl.hidden) enterGoals();
}

const problemText = () => (navigator.onLine ? 'Sync failed' : 'Offline');

function emptyText() {
  if (!isSyncConfigured()) return 'Set up sync in Settings to see your goals.';
  if (isLoading) return 'Loading…';
  return problem ? 'Goals can’t be loaded right now.' : 'No goals yet.';
}

function renderGroup({ status, goals: list }, logs) {
  const id = `goals-${status.replace(' ', '-')}`;
  document.getElementById(id).hidden = !list.length;
  document.getElementById(`${id}-count`).textContent = list.length;
  document.getElementById(`${id}-list`).innerHTML = list.map((goal) => describeGoal(goal, logs)).sort(trackedFirst).map(goalHtml).join('');
}

const isTracked = ({ share }) => share !== undefined;

const trackedFirst = (a, b) => isTracked(b) - isTracked(a);

function goalHtml(goal) {
  const { title, target, value = '' } = goal;
  return `
    <li class="goal">
      <div class="goal-row">
        <span>${escapeHtml(title)}${target ? ` <span class="goal-target">${escapeHtml(target)}</span>` : ''}</span>
        <span class="${isTracked(goal) ? 'goal-value' : 'goal-date'}">${escapeHtml(value)}</span>
      </div>
      ${isTracked(goal) ? progressHtml(goal) : ''}
    </li>`;
}

const progressHtml = ({ share, best, last = '' }) => `
  <div class="tag-track"><span class="tag-fill" style="width: ${Math.min(100, Math.round(share * 100))}%"></span></div>
  <div class="goal-row goal-detail"><span>${escapeHtml(best)}</span><span>${escapeHtml(last)}</span></div>`;
