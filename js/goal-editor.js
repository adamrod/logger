import { markPressed } from './chart-controls.js';
import { onAction } from './events.js';
import { formatIsoDate } from './format.js';
import { statusOf } from './goals.js';
import { goals } from './store.js';

const NEW_GOAL = { goal: '', status: 'started' };

const form = document.getElementById('goal-form');
const nameInput = document.getElementById('goal-name');
const targetInput = document.getElementById('goal-target');
const statusGroup = document.getElementById('goal-statuses');
const doneField = document.getElementById('goal-done-field');
const doneInput = document.getElementById('goal-done');
const formActions = document.getElementById('goal-form-actions');
const deleteActions = document.getElementById('goal-delete-actions');
const deleteButton = document.getElementById('goal-delete');
const saveButton = document.getElementById('goal-save');

let isOpen = false;
let editingId = null;
let status = '';
let isConfirmingDelete = false;
let onClose = () => {};

const findGoal = (id) => goals.getEntries().find(({ timestamp }) => timestamp === id);

export const isGoalEditorOpen = () => isOpen;

export const goalEditorTitle = () => (editingId ? 'Edit goal' : 'New goal');

export function initGoalEditor(closeHandler) {
  onClose = closeHandler;
  onAction([form], {
    status: ({ status: picked }) => {
      status = picked;
      renderGoalEditor();
    },
    cancel: () => close(editingId),
    delete: () => confirmDelete(true),
    'cancel-delete': () => confirmDelete(false),
    'confirm-delete': () => {
      goals.remove(editingId);
      close();
    },
  });
  nameInput.addEventListener('input', renderGoalEditor);
  form.addEventListener('submit', save);
}

export function openGoalEditor(id = null) {
  const goal = findGoal(id) ?? NEW_GOAL;
  const today = formatIsoDate(new Date());
  isOpen = true;
  editingId = id;
  status = statusOf(goal);
  isConfirmingDelete = false;
  nameInput.value = goal.goal;
  targetInput.value = goal.criteria ?? '';
  doneInput.value = goal['done date'] || today;
  doneInput.max = today;
}

export function closeGoalEditor() {
  isOpen = false;
}

export function renderGoalEditor() {
  form.hidden = !isOpen;
  markPressed(statusGroup, 'status', status);
  doneField.hidden = status !== 'done';
  formActions.hidden = isConfirmingDelete;
  deleteActions.hidden = !isConfirmingDelete;
  deleteButton.hidden = !editingId;
  saveButton.disabled = !nameInput.value.trim();
}

function readFields() {
  return {
    goal: nameInput.value.trim(),
    criteria: targetInput.value.trim(),
    status,
    'done date': status === 'done' ? readDoneDate() : '',
  };
}

function readDoneDate() {
  const today = formatIsoDate(new Date());
  return doneInput.value && doneInput.value < today ? doneInput.value : today;
}

function save(event) {
  event.preventDefault();
  const fields = readFields();
  if (!fields.goal) return;
  if (findGoal(editingId)) goals.update(editingId, fields);
  else goals.add(fields);
  close(findGoal(editingId) ? editingId : goals.getEntries().at(-1).timestamp);
}

function confirmDelete(isConfirming) {
  isConfirmingDelete = isConfirming;
  renderGoalEditor();
}

function close(shownId = null) {
  closeGoalEditor();
  document.activeElement?.blur();
  onClose(shownId);
}
