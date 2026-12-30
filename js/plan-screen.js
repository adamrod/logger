import { markPressed } from './chart-controls.js';
import { initCheckin, isCheckinOpen, showCheckin } from './checkin-card.js';
import { notifyChange, onAction } from './events.js';
import { escapeHtml, formatIsoDate, formatLongDay, formatWeekday, isToday, parseDateValue } from './format.js';
import { isConflict, readFile, writeFile } from './github.js';
import { highlight } from './highlight.js';
import { CLOUD_ALERT_ICON, CLOUD_CHECK_ICON, CLOUD_ICON } from './icons.js';
import { addDays, addWeeks, dayPath, formatWeek, parseDay, sameWeekdayIn, weekDays, weekStart } from './plan.js';
import { linkPlan } from './plan-links.js';
import { markNext } from './plan-marks.js';
import { startLine, trackDay } from './plan-progress.js';
import { dayHtml } from './plan-view.js';
import { getSettings, isSyncConfigured } from './settings.js';
import { checkinItems, checkins, planMarks } from './store.js';

const STORAGE_KEY = 'logger.plan-days';
const PLACE_KEY = 'logger.plan-place';
const ISO_DATE = /\d{4}-\d{2}-\d{2}/;
const EMPTY_PLAN = { text: '', draft: null, isConflicted: false };
const SWIPE_SETTLE_MS = 100;
const DAY_SWIPE_PX = 50;
const DAY_LOGS = [planMarks, checkins];

const titleEl = document.getElementById('plan-title');
const stepsEl = document.getElementById('plan-steps');
const dateInput = document.getElementById('plan-date');
const stripEl = document.getElementById('plan-strip');
const headEl = document.getElementById('plan-head');
const dayTitleEl = document.getElementById('plan-day-title');
const todayButton = document.getElementById('plan-today');
const editButton = document.getElementById('plan-edit');
const editActions = document.getElementById('plan-actions');
const cancelButton = document.getElementById('plan-cancel');
const doneButton = document.getElementById('plan-done');
const conflictEl = document.getElementById('plan-conflict');
const versionsEl = document.getElementById('plan-versions');
const sessionsEl = document.getElementById('plan-sessions');
const editorEl = document.getElementById('plan-editor');
const textInput = document.getElementById('plan-text');
const syncEl = document.getElementById('plan-sync');
const syncText = document.getElementById('plan-sync-text');
const syncIcon = document.getElementById('plan-sync-icon');

let plans = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
const readPlace = () => JSON.parse(localStorage.getItem(PLACE_KEY) ?? '{}');
const place = readPlace();
let selected = place.day ? parseDateValue(place.day) : new Date();
let monday = weekStart(selected);
let openSessions = place.sessions ?? null;
let isEditing = false;
let textBeforeEditing = '';
let wantsSync = false;
let syncing = false;
let problem = null;
let swipeTimer = null;
let touchStart = null;
let shownHtml = '';
let shownVersion = 'mine';

const planAt = (path) => ({ ...EMPTY_PLAN, ...plans[path] });
const latestText = ({ text, draft }) => draft ?? text;
const selectedPlan = () => planAt(dayPath(selected));
const selectedText = () => latestText(selectedPlan());
const isChoosing = () => selectedPlan().isConflicted && !isEditing;
const shownText = () => (isChoosing() && shownVersion === 'theirs' ? selectedPlan().text : selectedText());
const conflictedPath = () => Object.keys(plans).find((path) => plans[path].isConflicted);
const openIndexes = (sessions) => openSessions ?? sessions.map((_, index) => index);
const hasDrafts = () => Object.values(plans).some(({ draft }) => draft !== null);
const isSelectedWeekShown = () => weekStart(selected).getTime() === monday.getTime();
const isNewDay = () => readPlace().seenOn !== formatIsoDate(new Date());

export function initPlan(onLogPlanned) {
  initCheckin();
  textInput.addEventListener('input', () => setDraft(textInput.value));
  textInput.addEventListener('change', syncPlan);
  syncEl.addEventListener('click', () => (conflictedPath() ? showConflict() : syncPlan()));
  todayButton.addEventListener('click', () => showDay(new Date()));
  editButton.addEventListener('click', startEditing);
  doneButton.addEventListener('click', () => showDay(selected));
  cancelButton.addEventListener('click', cancelEditing);
  dateInput.addEventListener('change', () => dateInput.value && showDay(parseDateValue(dateInput.value)));
  onAction([stepsEl], { step: ({ step }) => showDay(sameWeekdayIn(addWeeks(monday, Number(step)), selected)) });
  onAction([stripEl], { pick: ({ day }) => showDay(parseDateValue(day)) });
  stripEl.addEventListener('scroll', waitForSwipeToSettle, { passive: true });
  sessionsEl.addEventListener('touchstart', startTouch, { passive: true });
  sessionsEl.addEventListener('touchend', stepDayOnSwipe, { passive: true });
  onAction([sessionsEl], {
    session: ({ index }) => toggleSession(Number(index)), mark: markNext,
    'log-planned': (planned) => {
      startLine(planned);
      onLogPlanned(planned);
    },
  });
  onAction([conflictEl], { version: ({ version }) => showVersion(version), 'keep-version': keepShownVersion });
  document.addEventListener('visibilitychange', refreshOnReturn);
  window.addEventListener('online', syncPlan);
}

export function enterPlan(exercise = '') {
  sessionsEl.querySelectorAll('.is-changed').forEach(({ classList }) => classList.remove('is-changed'));
  if (exercise) return showTodaysExercise(decodeURIComponent(exercise));
  return showDay(isNewDay() ? new Date() : selected, { isEntering: true });
}

export const todayPlan = () => linkPlan(parseDay(latestText(planAt(dayPath(new Date())))));

export function renderPlan() {
  const { text, icon, isFailed = false } = currentStatus();
  titleEl.textContent = formatWeek(monday, new Date());
  if (document.activeElement !== dateInput) dateInput.value = formatIsoDate(selected);
  renderStrip();
  headEl.hidden = !isEditing && isSelectedWeekShown();
  dayTitleEl.textContent = isSelectedWeekShown() ? '' : formatLongDay(selected);
  editActions.hidden = !isEditing;
  todayButton.hidden = isEditing || (isToday(selected) && isSelectedWeekShown());
  showCheckin(isTracked() && !isEditing ? selected : null);
  editButton.hidden = isEditing || isChoosing() || isCheckinOpen();
  sessionsEl.hidden = isEditing;
  conflictEl.hidden = !isChoosing();
  markPressed(versionsEl, 'version', shownVersion);
  const sessions = linkPlan(parseDay(shownText()));
  showSessions(dayHtml(isTracked() ? trackDay(sessions, selected) : sessions, { open: openIndexes(sessions) }));
  editorEl.hidden = !isEditing;
  syncEl.hidden = !isSyncConfigured();
  syncEl.classList.toggle('is-syncing', syncing);
  syncEl.classList.toggle('is-failed', isFailed);
  syncIcon.innerHTML = icon;
  syncText.textContent = text;
}

const isTracked = () => !isChoosing() && formatIsoDate(selected) <= formatIsoDate(new Date());

function showSessions(html) {
  if (html === shownHtml) return;
  shownHtml = html;
  sessionsEl.innerHTML = html;
}

function showDay(date, { isEntering = false, sessions = dayPath(date) === dayPath(selected) ? openSessions : null } = {}) {
  const isOtherWeek = weekStart(date).getTime() !== monday.getTime();
  const wasEditing = isEditing;
  openSessions = sessions;
  selected = date;
  shownVersion = 'mine';
  monday = weekStart(date);
  isEditing = false;
  savePlace();
  notifyChange();
  return isOtherWeek || isEntering || wasEditing ? syncPlan() : undefined;
}

function showTodaysExercise(name) {
  const synced = showDay(new Date(), { isEntering: true, sessions: null });
  const line = [...sessionsEl.querySelectorAll('[data-exercise]')].find(({ dataset }) => dataset.exercise === name);
  line?.scrollIntoView({ block: 'center' });
  if (line) highlight(line);
  return synced;
}

export function revealDay(step) {
  const isRename = step.parts.some(({ target }) => target === checkinItems);
  const entry = !isRename && step.parts.filter(({ target }) => DAY_LOGS.includes(target)).flatMap(({ from, to }) => [...from, ...to])[0];
  if (entry) showDay(parseDateValue(entry.day));
  step.apply();
}

function refreshOnReturn() {
  if (document.visibilityState !== 'visible') return;
  if (!isEditing && isNewDay()) showDay(new Date(), { isEntering: true });
  else syncPlan();
}

function renderStrip() {
  stripEl.innerHTML = [-1, 0, 1].map((step) => weekHtml(addWeeks(monday, step))).join('');
  if (swipeTimer === null) stripEl.scrollLeft = stripEl.clientWidth;
}

function waitForSwipeToSettle() {
  clearTimeout(swipeTimer);
  swipeTimer = setTimeout(settleSwipe, SWIPE_SETTLE_MS);
}

function settleSwipe() {
  swipeTimer = null;
  const step = Math.round(stripEl.scrollLeft / stripEl.clientWidth) - 1;
  if (step) showWeek(addWeeks(monday, step));
}

function showWeek(weekMonday) {
  monday = weekMonday;
  notifyChange();
  syncPlan();
}

function startTouch({ touches: [touch] }) {
  touchStart = { x: touch.clientX, y: touch.clientY };
}

function stepDayOnSwipe({ changedTouches: [touch] }) {
  const dx = touch.clientX - touchStart.x;
  const dy = touch.clientY - touchStart.y;
  if (Math.abs(dx) < DAY_SWIPE_PX || Math.abs(dx) < 2 * Math.abs(dy)) return;
  const step = dx < 0 ? 1 : -1;
  showDay(addDays(selected, step));
  sessionsEl.animate([{ transform: `translateX(${step * 40}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 180, easing: 'ease-out' });
}

function toggleSession(index) {
  const open = openIndexes(parseDay(shownText()));
  openSessions = open.includes(index) ? open.filter((openIndex) => openIndex !== index) : [...open, index];
  savePlace();
  notifyChange();
}

function savePlace() {
  localStorage.setItem(PLACE_KEY, JSON.stringify({ day: formatIsoDate(selected), sessions: openSessions, seenOn: formatIsoDate(new Date()) }));
}

function startEditing() {
  isEditing = true;
  textBeforeEditing = selectedText();
  textInput.value = textBeforeEditing;
  notifyChange();
  textInput.focus();
}

function cancelEditing() {
  if (selectedPlan().isConflicted) keepTheirs();
  else setDraft(textBeforeEditing);
  showDay(selected);
}

function setDraft(text) {
  const path = dayPath(selected);
  const plan = planAt(path);
  keep(path, withDraft(plan, text));
}

function withDraft(plan, text) {
  return text === plan.text ? { ...plan, draft: null, isConflicted: false } : { ...plan, draft: text };
}

function showConflict() {
  const [day] = conflictedPath().match(ISO_DATE);
  showDay(parseDateValue(day));
}

function showVersion(version) {
  shownVersion = version;
  openSessions = null;
  notifyChange();
}

function keepShownVersion() {
  if (shownVersion === 'theirs') keepTheirs();
  else keep(dayPath(selected), { ...selectedPlan(), isConflicted: false });
  shownVersion = 'mine';
  return syncPlan();
}

function keepTheirs() {
  const { text } = selectedPlan();
  setDraft(text);
}

function currentStatus() {
  if (syncing) return { text: 'Syncing…', icon: CLOUD_ICON };
  if (conflictedPath()) return { text: '2 versions', icon: CLOUD_ALERT_ICON, isFailed: true };
  if (problem) return { text: problem, icon: CLOUD_ALERT_ICON, isFailed: true };
  if (hasDrafts()) return { text: 'Not synced', icon: CLOUD_ICON };
  return { text: 'Synced', icon: CLOUD_CHECK_ICON };
}

export async function syncPlan() {
  if (!isSyncConfigured()) return;
  wantsSync = true;
  if (syncing) return;
  syncing = true;
  notifyChange();
  while (wantsSync) {
    wantsSync = false;
    problem = null;
    const days = await Promise.allSettled(pathsToSync().map(syncDay));
    if (days.some(({ status }) => status === 'rejected')) problem = navigator.onLine ? 'Sync failed' : 'Offline';
  }
  syncing = false;
  if (isEditing && textInput.value !== selectedText()) textInput.value = selectedText();
  notifyChange();
}

function pathsToSync() {
  const drafted = Object.keys(plans).filter((path) => plans[path].draft !== null);
  return [...new Set([...weekDays(monday).map(dayPath), dayPath(new Date()), ...drafted])];
}

async function syncDay(path) {
  const { draft, sha, isConflicted } = planAt(path);
  if (draft === null || isConflicted) return load(path);
  try {
    const response = await writeFile(getSettings(), path, draft, sha);
    keep(path, withDraft({ ...EMPTY_PLAN, text: draft, sha: response.content.sha }, latestText(planAt(path))));
  } catch (error) {
    if (!isConflict(error)) throw error;
    const file = await readFile(getSettings(), path);
    if (file?.sha === sha) throw error;
    keepBoth(path, file);
  }
}

async function load(path) {
  const file = await readFile(getSettings(), path);
  const { draft, isConflicted } = planAt(path);
  if (draft === null || isConflicted) keepBoth(path, file);
}

function keepBoth(path, file) {
  const theirs = { ...EMPTY_PLAN, text: file?.text ?? '', sha: file?.sha };
  const { draft } = planAt(path);
  keep(path, draft === null ? theirs : withDraft({ ...theirs, isConflicted: true }, draft));
}

function keep(path, plan) {
  plans = { ...plans, [path]: plan };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(plans));
  notifyChange();
}

function weekHtml(weekMonday) {
  return `<div class="plan-week">${weekDays(weekMonday).map(dayButtonHtml).join('')}</div>`;
}

function dayButtonHtml(date) {
  const name = parseDay(latestText(planAt(dayPath(date)))).find((session) => session.name)?.name ?? '';
  const label = [formatLongDay(date), name].filter(Boolean).join(', ');
  return `<button type="button" class="plan-day" data-action="pick" data-day="${formatIsoDate(date)}"
    aria-label="${escapeHtml(label)}" aria-pressed="${dayPath(date) === dayPath(selected)}"${isToday(date) ? ' aria-current="date"' : ''}>
    <span class="plan-day-weekday">${formatWeekday(date)}</span>
    <span class="plan-day-date">${date.getDate()}</span>
    <span class="plan-day-name">${escapeHtml(name)}</span>
  </button>`;
}
