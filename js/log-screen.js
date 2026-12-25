import { createEntryEditor } from './entry-editor.js';
import { addPlanned, allExercises, allVariants } from './exercises.js';
import { initExerciseNote, renderExerciseNote, showNote } from './exercise-note.js';
import { highlightExercise, initExercisePicker, renderExercisePicker } from './exercise-picker.js';
import { highlightVariants, initVariantPicker, renderVariantPicker } from './variant-picker.js';
import { onAction } from './events.js';
import { escapeHtml, roundValue } from './format.js';
import { arrivingEntries, fadeOutEntries, leavingEntries, revealEntries, revealNewest } from './history.js';
import { onHoldStep } from './hold-step.js';
import { DECIMAL, INTEGER, bindNumberInput, stepInput } from './number-field.js';
import { plannedFor, plannedSet } from './plan.js';
import { todayPlan } from './plan-screen.js';
import { NO_RPE, formatRpe, stepRpe } from './rpe.js';
import { countFields, countOf, unitOf } from './set-count.js';
import { setHistoryHtml, variantOf } from './set-history.js';
import { getSettings, updateSettings } from './settings.js';
import { getChosenVariant, notes, saveChosenVariant, sets } from './store.js';
import { createStopwatch, restartAfterLog } from './stopwatch.js';

const FIELDS = {
  count: { ...INTEGER, step: 1, min: 0 },
  weight: { ...DECIMAL, step: 1, min: 0 },
};
const EMPTY_SET = { reps: 0, weight: 0 };
const UNIT_NAMES = { reps: 'Reps', seconds: 'Seconds' };

const stopwatch = createStopwatch({ id: 'stopwatch', name: 'stopwatch', storageKey: 'logger.v2.stopwatch' });

const controls = document.getElementById('log-controls');
const inputs = { count: document.getElementById('count'), weight: document.getElementById('weight') };
const unitButtons = { reps: document.getElementById('unit-reps'), seconds: document.getElementById('unit-seconds') };
const rpeOutput = document.getElementById('rpe');
const logButton = document.getElementById('log-button');
const saveButton = document.getElementById('save-button');
const historyEl = document.getElementById('history-list');
const allVariantsToggle = document.getElementById('history-all-variants');
const analysisLink = document.getElementById('analysis-link');
const plannedLink = document.getElementById('log-planned');
const plannedText = document.getElementById('log-planned-text');

let selected = sets.getEntries().at(-1)?.exercise;
let selectedVariant = variantFor(selected);
let editedVariant = '';
let unit = 'reps';
let rpe = NO_RPE;

const isEditing = () => editor.editingId() !== null;

const steppers = {
  count: (steps) => stepInput(inputs.count, FIELDS.count, steps),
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
  unit: ({ unit: chosen }) => showUnit(chosen),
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
  const variant = isEditing() ? editedVariant : currentVariant();
  renderVariantPicker(exercise, variant);
  renderPlanned(exercise, variant);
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

function renderPlanned(exercise, variant) {
  const doses = plannedFor(todayPlan(), exercise, variant);
  plannedText.innerHTML = doses.map((dose) => `<span>${escapeHtml(dose)}</span>`).join(' ');
  plannedLink.hidden = !doses.length;
  plannedLink.href = `#plan/${encodeURIComponent(exercise)}`;
}

export function logPlanned(planned) {
  const { exercise, variant } = addPlanned(planned);
  if (variant) saveChosenVariant(exercise, variant);
  chooseExercise(exercise, variant || variantFor(exercise), plannedSet(planned.dose));
}

const withPlanned = (last, planned) => ({ weight: last.weight, rpe: last.rpe, ...planned });

function selectExercise(exercise) {
  chooseExercise(exercise, variantFor(exercise));
}

function chooseExercise(exercise, variant, planned = null) {
  selected = exercise;
  selectedVariant = variant;
  editor.stopEditing();
  const last = lastSetOfVariant(exercise, variant) ?? lastSetOf(exercise) ?? EMPTY_SET;
  fillForm(planned ? withPlanned(last, planned) : last);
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

function fillForm(set) {
  inputs.count.value = countOf(set);
  inputs.weight.value = roundValue(set.weight);
  showUnit(unitOf(set));
  showRpe(set.rpe ?? NO_RPE);
}

function showUnit(chosen) {
  unit = chosen;
  Object.entries(unitButtons).forEach(([name, button]) => button.setAttribute('aria-pressed', name === unit));
  inputs.count.setAttribute('aria-label', UNIT_NAMES[unit]);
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
  const count = FIELDS.count.parse(inputs.count.value);
  const weight = FIELDS.weight.parse(inputs.weight.value);
  return count > 0 && weight >= 0 ? { ...countFields(unit, count), weight, rpe } : null;
}

function readEditedSet() {
  const set = readSet();
  return set && { variant: editedVariant, ...set };
}

function updateSaveButtons() {
  saveButton.disabled = !readSet();
  logButton.disabled = !readSet() || !currentExercise();
}
