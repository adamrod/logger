import { onAction } from './events.js';
import { formatLongDay } from './format.js';
import { plannedFor } from './plan.js';
import { loggedTodayIn } from './plan-links.js';
import { syncPlans, todayPlan } from './plan-screen.js';
import { dayHtml } from './plan-view.js';

const rowEl = document.getElementById('log-plan');
const rowText = document.getElementById('log-plan-text');
const sheetEl = document.getElementById('plan-sheet');
const sheetTitle = document.getElementById('plan-sheet-title');
const sheetSessions = document.getElementById('plan-sheet-sessions');

export function initLogPlan(onLogPlanned) {
  rowEl.addEventListener('click', openSheet);
  document.getElementById('plan-sheet-close').addEventListener('click', () => sheetEl.close());
  sheetEl.addEventListener('click', (event) => event.target === sheetEl && sheetEl.close());
  onAction([sheetSessions], {
    'log-planned': (planned) => {
      sheetEl.close();
      onLogPlanned(planned);
    },
  });
}

export function renderLogPlan(exercise, variant) {
  const sessions = todayPlan();
  rowEl.hidden = !sessions.length;
  rowText.textContent = plannedFor(sessions, exercise, variant)?.text ?? sessionNames(sessions);
  if (sheetEl.open) renderSheet(sessions);
}

function openSheet() {
  renderSheet(todayPlan());
  sheetEl.showModal();
  syncPlans();
}

function renderSheet(sessions) {
  sheetTitle.textContent = formatLongDay(new Date());
  sheetSessions.innerHTML = dayHtml(sessions, { isDone: loggedTodayIn(sessions) });
}

const sessionNames = (sessions) => sessions.map(({ name }) => name).filter(Boolean).join(' · ');
