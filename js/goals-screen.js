import { onAction } from './events.js';
import { escapeHtml } from './format.js';
import {
  closeGoalEditor, goalEditorTitle, initGoalEditor, isGoalEditorOpen, openGoalEditor, renderGoalEditor,
} from './goal-editor.js';
import { describeGoal, groupGoals, statusOf } from './goals.js';
import { highlight } from './highlight.js';
import { climbs, goals, sets } from './store.js';

const scrollEl = document.getElementById('goals-scroll');
const titleEl = document.getElementById('goals-title');
const addButton = document.getElementById('goals-add');
const listEl = document.getElementById('goals-list');
const emptyEl = document.getElementById('goals-empty');

const groupId = (status) => `goals-${status.replace(' ', '-')}`;

export function initGoals() {
  initGoalEditor(showGoal);
  addButton.addEventListener('click', () => {
    edit();
    document.getElementById('goal-name').focus();
  });
  onAction([listEl], { edit: ({ id }) => edit(id) });
}

export function renderGoals() {
  const isEditing = isGoalEditorOpen();
  const groups = groupGoals(goals.getEntries());
  const logs = { sets: sets.getEntries(), climbs: climbs.getEntries() };
  titleEl.textContent = isEditing ? goalEditorTitle() : 'Goals';
  addButton.hidden = isEditing;
  listEl.hidden = isEditing;
  emptyEl.hidden = groups.some((group) => group.goals.length);
  groups.forEach((group) => renderGroup(group, logs));
  renderGoalEditor();
}

export function revealGoals(step) {
  closeGoalEditor();
  step.apply();
  showGoal(step.parts.flatMap(({ to }) => to).at(-1)?.timestamp);
}

function edit(id) {
  openGoalEditor(id);
  renderGoals();
  scrollEl.scrollTop = 0;
}

function showGoal(id) {
  renderGoals();
  const goal = goals.getEntries().find(({ timestamp }) => timestamp === id);
  if (!goal) return;
  document.getElementById(groupId(statusOf(goal))).open = true;
  const row = listEl.querySelector(`[data-id="${id}"]`);
  row.scrollIntoView({ block: 'nearest' });
  highlight(row);
}

function renderGroup({ status, goals: list }, logs) {
  const id = groupId(status);
  document.getElementById(id).hidden = !list.length;
  document.getElementById(`${id}-count`).textContent = list.length;
  document.getElementById(`${id}-list`).innerHTML = list
    .map((goal) => ({ id: goal.timestamp, ...describeGoal(goal, logs) }))
    .sort(trackedFirst)
    .map(goalHtml)
    .join('');
}

const isTracked = ({ share }) => share !== undefined;

const trackedFirst = (a, b) => isTracked(b) - isTracked(a);

function goalHtml(goal) {
  const { id, title, target, value } = goal;
  return `
    <li><button type="button" class="goal" data-action="edit" data-id="${escapeHtml(id)}">
      <span class="goal-row">
        <span>${escapeHtml(title)}${target ? ` <span class="goal-target">${escapeHtml(target)}</span>` : ''}</span>
        <span class="${isTracked(goal) ? 'goal-value' : 'goal-date'}">${escapeHtml(value)}</span>
      </span>
      ${isTracked(goal) ? progressHtml(goal) : ''}
    </button></li>`;
}

const progressHtml = ({ share, best, last = '' }) => `
  <span class="tag-track"><span class="tag-fill" style="width: ${Math.min(100, Math.round(share * 100))}%"></span></span>
  <span class="goal-row goal-detail"><span>${escapeHtml(best)}</span><span>${escapeHtml(last)}</span></span>`;
