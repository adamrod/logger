import { onAction } from './events.js';
import { formatLongDay } from './format.js';
import { plannedFor, plannedSet, plannedTargets } from './plan.js';
import { loggedTodayIn } from './plan-links.js';
import { syncPlans, todayPlan } from './plan-screen.js';
import { dayHtml } from './plan-view.js';

const planButton = document.getElementById('log-plan');
const targets = {
  reps: document.getElementById('target-reps'),
  rpe: document.getElementById('target-rpe'),
  weight: document.getElementById('target-weight'),
};
const sheetEl = document.getElementById('plan-sheet');
const sheetTitle = document.getElementById('plan-sheet-title');
const sheetSessions = document.getElementById('plan-sheet-sessions');

export function initLogPlan(onLogPlanned) {
  planButton.addEventListener('click', openSheet);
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
  planButton.hidden = !sessions.length;
  const planned = plannedFor(sessions, exercise, variant);
  showTargets(planned ? plannedSet(planned.text) : null);
  if (sheetEl.open) renderSheet(sessions);
}

function showTargets(planned) {
  Object.entries(plannedTargets(planned)).forEach(([field, text]) => { targets[field].textContent = text; });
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
