import { createEntryEditor } from './entry-editor.js';
import { allExercises, allVariants } from './exercises.js';
import { initExerciseNote, renderExerciseNote, showNote } from './exercise-note.js';
import { initLogPlan, renderLogPlan } from './log-plan.js';
import { highlightExercise, initExercisePicker, renderExercisePicker } from './exercise-picker.js';
import { highlightVariants, initVariantPicker, renderVariantPicker } from './variant-picker.js';
import { onAction } from './events.js';
import { roundValue } from './format.js';
import { arrivingEntries, fadeOutEntries, leavingEntries, revealEntries, revealNewest } from './history.js';
import { onHoldStep } from './hold-step.js';
import { DECIMAL, INTEGER, bindNumberInput, stepInput } from './number-field.js';
import { plannedSet } from './plan.js';
import { NO_RPE, formatRpe, stepRpe } from './rpe.js';
import { setHistoryHtml, variantOf } from './set-history.js';
import { getSettings, updateSettings } from './settings.js';
import { getChosenVariant, notes, saveChosenVariant, sets } from './store.js';
import { createStopwatch, restartAfterLog } from './stopwatch.js';

const FIELDS = {
  reps: { ...INTEGER, step: 1, min: 0 },
  weight: { ...DECIMAL, step: 1, min: 0 },
};
const EMPTY_SET = { reps: 0, weight: 0 };

const stopwatch = createStopwatch({ id: 'stopwatch', name: 'stopwatch', storageKey: 'logger.v2.stopwatch' });

const controls = document.getElementById('log-controls');
const inputs = { reps: document.getElementById('reps'), weight: document.getElementById('weight') };
const rpeOutput = document.getElementById('rpe');
const logButton = document.getElementById('log-button');
const saveButton = document.getElementById('save-button');
const historyEl = document.getElementById('history-list');
const allVariantsToggle = document.getElementById('history-all-variants');
const analysisLink = document.getElementById('analysis-link');

let selected = sets.getEntries().at(-1)?.exercise;
let selectedVariant = variantFor(selected);
let editedVariant = '';
let rpe = NO_RPE;

const isEditing = () => editor.editingId() !== null;

const steppers = {
  reps: (steps) => stepInput(inputs.reps, FIELDS.reps, steps),
  weight: (steps) => stepInput(inputs.weight, FIELDS.weight, steps),
  rpe: (steps) => showRpe(stepRpe(rpe, steps)),
};

const editor = createEntryEditor(sets, {
  logButton,
  editActions: document.getElementById('edit-actions'),
  deleteActions: document.getElementById('delete-actions'),
  whenField: document.getElementById('set-when-field'),
  whenInput: document.getElementById('set-when'),
}, { read: readEditedSet, fill: fillEditedSet, render: renderLog });

const actions = {
  ...editor.actions,
  ...stopwatch.actions,
  step: ({ field, steps }, size = 1) => {
    steppers[field](Number(steps) * size);
    updateSaveButtons();
  },
  log: () => {
    const set = readSet();
    if (!set) return;
    sets.add({ exercise: currentExercise(), variant: currentVariant(), ...set });
    stopwatch.update(restartAfterLog);
    revealNewest(historyEl, sets.getEntries().at(-1));
  },
  day: ({ day }) => { location.hash = `#day/${day}`; },
  'toggle-all-variants': () => updateSettings({ showAllVariants: !getSettings().showAllVariants }),
};

export function initLog() {
  initExercisePicker(selectExercise);
  initVariantPicker(selectVariant);
  initExerciseNote();
  initLogPlan(logPlanned);
  fillForm(lastSetOf(currentExercise()) ?? EMPTY_SET);
  onAction([controls, historyEl, allVariantsToggle], actions);
  onHoldStep(controls, actions.step);
  Object.entries(inputs).forEach(([key, input]) => bindNumberInput(input, FIELDS[key], updateSaveButtons));
  stopwatch.init();
}

export function renderLog() {
  const exercise = currentExercise();
  renderExercisePicker(exercise);
  renderExerciseNote(exercise);
  renderVariantPicker(exercise, isEditing() ? editedVariant : currentVariant());
  renderLogPlan(exercise, isEditing() ? editedVariant : currentVariant());
  editor.render();
  updateSaveButtons();
  const exerciseSets = sets.getEntries().filter((entry) => entry.exercise === exercise);
  analysisLink.hidden = exerciseSets.length === 0;
  const { showAllVariants } = getSettings();
  allVariantsToggle.hidden = !currentVariant();
  allVariantsToggle.setAttribute('aria-pressed', showAllVariants);
  historyEl.innerHTML = setHistoryHtml(exerciseSets, {
    variant: showAllVariants ? '' : currentVariant(),
    isUnsynced: sets.isUnsynced,
    editingId: editor.editingId(),
  });
}

export async function revealSets(step) {
  const { exercise } = step.place;
  showExercise(exercise);
  await fadeOutEntries(historyEl, leavingEntries(step, sets));
  const exercisesBefore = allExercises();
  const variantsBefore = allVariants(exercise);
  step.apply();
  revealEntries(historyEl, arrivingEntries(step, sets));
  if (allExercises().join('\n') !== exercisesBefore.join('\n')) highlightExercise();
  highlightVariants(allVariants(exercise).filter((name) => !variantsBefore.includes(name)));
  if (step.parts.every(({ target }) => target === notes)) showNote();
}

export function currentExercise() {
  return allExercises().includes(selected) ? selected : allExercises()[0];
}

export function currentVariant() {
  return allVariants(currentExercise()).includes(selectedVariant) ? selectedVariant : '';
}

export function editSet(id) {
  const set = sets.getEntries().find((entry) => entry.timestamp === id);
  selected = set.exercise;
  selectedVariant = variantOf(set);
  editor.actions.edit({ id });
}

export function showExercise(exercise) {
  if (exercise !== currentExercise()) selectExercise(exercise);
  else {
    editor.stopEditing();
    renderLog();
  }
}

export function logPlanned({ exercise, variant, dose }) {
  if (variant) saveChosenVariant(exercise, variant);
  const planned = plannedSet(dose);
  chooseExercise(exercise, variant || variantFor(exercise), planned && { reps: planned.reps, weight: planned.weight });
}

function selectExercise(exercise) {
  chooseExercise(exercise, variantFor(exercise));
}

function chooseExercise(exercise, variant, plannedWork = null) {
  selected = exercise;
  selectedVariant = variant;
  editor.stopEditing();
  fillForm({ ...(lastSetOfVariant(exercise, variant) ?? lastSetOf(exercise) ?? EMPTY_SET), ...plannedWork });
  renderLog();
}

function selectVariant(variant) {
  if (isEditing()) editedVariant = variant;
  else {
    selectedVariant = variant;
    saveChosenVariant(currentExercise(), variant);
    const last = lastSetOfVariant(currentExercise(), variant);
    if (last) fillForm(last);
  }
  renderLog();
}

function variantFor(exercise) {
  const chosen = getChosenVariant(exercise);
  return allVariants(exercise).includes(chosen) ? chosen : variantOf(lastSetOf(exercise));
}

function lastSetOf(exercise) {
  return sets.getEntries().findLast((entry) => entry.exercise === exercise);
}

function lastSetOfVariant(exercise, variant) {
  return sets.getEntries().findLast((entry) => entry.exercise === exercise && variantOf(entry) === variant);
}

function fillForm({ reps, weight, rpe: setRpe = NO_RPE }) {
  inputs.reps.value = reps;
  inputs.weight.value = roundValue(weight);
  showRpe(setRpe);
}

function showRpe(value) {
  rpe = value;
  rpeOutput.textContent = formatRpe(rpe);
  rpeOutput.classList.toggle('is-empty', rpe === NO_RPE);
}

function fillEditedSet(entry) {
  editedVariant = variantOf(entry);
  fillForm(entry);
}

function readSet() {
  const reps = FIELDS.reps.parse(inputs.reps.value);
  const weight = FIELDS.weight.parse(inputs.weight.value);
  return reps > 0 && weight >= 0 ? { reps, weight, rpe } : null;
}

function readEditedSet() {
  const set = readSet();
  return set && { variant: editedVariant, ...set };
}

function updateSaveButtons() {
  saveButton.disabled = !readSet();
  logButton.disabled = !readSet() || !currentExercise();
}
