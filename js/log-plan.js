import { onAction } from './events.js';
import { formatLongDay } from './format.js';
import { plannedFor } from './plan.js';
import { loggedTodayIn } from './plan-links.js';
import { syncPlan, todayPlan } from './plan-screen.js';
import { dayHtml } from './plan-view.js';

const planButton = document.getElementById('log-plan');
const plannedEl = document.getElementById('log-planned');
const plannedText = document.getElementById('log-planned-text');
const sheetEl = document.getElementById('plan-sheet');
const sheetTitle = document.getElementById('plan-sheet-title');
const sheetSessions = document.getElementById('plan-sheet-sessions');

export function initLogPlan(onLogPlanned) {
  planButton.addEventListener('click', openSheet);
  plannedEl.addEventListener('click', openSheet);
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
  plannedText.textContent = plannedFor(sessions, exercise, variant);
  plannedEl.hidden = !plannedText.textContent;
  if (sheetEl.open) renderSheet(sessions);
}

function openSheet() {
  renderSheet(todayPlan());
  sheetEl.showModal();
  syncPlan();
}

function renderSheet(sessions) {
  sheetTitle.textContent = formatLongDay(new Date());
  sheetSessions.innerHTML = dayHtml(sessions, { isDone: loggedTodayIn(sessions) });
}
