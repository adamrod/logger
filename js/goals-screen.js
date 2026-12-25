import { sectionHtml, statTilesHtml } from './climb-report.js';
import { notifyChange } from './events.js';
import { escapeHtml, formatDate, formatDelta } from './format.js';
import { describeGoal, describeProgress, groupGoals, strengthTests } from './goals.js';
import { createRepoTable } from './repo-table.js';
import { isSyncConfigured } from './settings.js';
import { climbs, sets } from './store.js';

const screenEl = document.getElementById('screen-goals');
const statusEl = document.getElementById('goals-status');
const summaryEl = document.getElementById('goals-summary');
const emptyEl = document.getElementById('goals-empty');
const activeEl = document.getElementById('goals-active');
const testsEl = document.getElementById('goals-tests');

const goals = createRepoTable({ path: 'data/goals.csv', key: 'logger.goals.csv' });
const tindeq = createRepoTable({ path: 'data/tindeq.csv', numbers: ['weight'], key: 'logger.tindeq.csv' });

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
  const loads = await Promise.allSettled([goals.load(), tindeq.load()]);
  isLoading = false;
  problem = loads.some(({ status }) => status === 'rejected') ? problemText() : '';
  notifyChange();
}

export function renderGoals() {
  const { active, later, done } = groupGoals(goals.getRows());
  const hasGoals = active.length + later.length + done.length > 0;
  const logs = { sets: sets.getEntries(), climbs: climbs.getEntries() };
  statusEl.textContent = problem;
  summaryEl.textContent = hasGoals ? `${active.length} active · ${later.length} later · ${done.length} done` : '';
  emptyEl.hidden = hasGoals;
  emptyEl.textContent = emptyText();
  activeEl.innerHTML = active.map((goal) => describeProgress(goal, logs)).sort(trackedFirst).map(goalHtml).join('');
  renderFold('later', later);
  renderFold('done', done);
  testsEl.innerHTML = strengthTests(tindeq.getRows()).map(testHtml).join('');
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

function renderFold(name, list) {
  document.getElementById(`goals-${name}`).hidden = !list.length;
  document.getElementById(`goals-${name}-count`).textContent = list.length;
  document.getElementById(`goals-${name}-list`).innerHTML = list.map((goal) => goalHtml(describeGoal(goal))).join('');
}

const isTracked = ({ share }) => share !== undefined;

const trackedFirst = (a, b) => isTracked(b) - isTracked(a);

function goalHtml(goal) {
  const { title, value, share, detail, note = '' } = goal;
  const bar = isTracked(goal) ? `<div class="tag-track"><span class="tag-fill" style="width: ${Math.min(100, Math.round(share * 100))}%"></span></div>` : '';
  return `
    <li class="goal">
      <div class="goal-row"><span class="goal-title">${escapeHtml(title)}</span><span class="${isTracked(goal) ? 'goal-value' : 'goal-status'}">${escapeHtml(value)}</span></div>
      ${bar}
      ${detail ? `<div class="goal-row goal-detail"><span>${escapeHtml(detail)}</span><span>${escapeHtml(note)}</span></div>` : ''}
    </li>`;
}

function testHtml({ name, firstDate, lastDate, hands }) {
  const hasChange = hands.some(({ change }) => change !== null);
  const tiles = statTilesHtml(hands.map(({ hand, weight, change }) => [hand, `${weight} kg`, change === null ? '' : formatDelta(change)]));
  const dates = [formatDate(lastDate), hasChange && `change since ${formatDate(firstDate)}`].filter(Boolean).join(', ');
  return sectionHtml(`Tindeq · ${name}`, `${tiles}<p class="chart-meta goal-dates">${dates}</p>`);
}
