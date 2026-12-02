import { notifyChange, onAction } from './events.js';
import { escapeHtml, formatIsoDate, formatLongDay, formatWeekday, isToday, parseDateValue } from './format.js';
import { isConflict, readFile, writeFile } from './github.js';
import { CHEVRON_ICON } from './icons.js';
import { addWeeks, dayPath, formatWeek, parseDay, sameWeekdayIn, weekDays, weekStart } from './plan.js';
import { getSettings, isSyncConfigured } from './settings.js';

const STORAGE_KEY = 'logger.plan-days';
const PLACE_KEY = 'logger.plan-place';
const EMPTY_PLAN = { text: '', draft: null };
const SWIPE_SETTLE_MS = 100;

const titleEl = document.getElementById('plan-title');
const stepsEl = document.getElementById('plan-steps');
const dateInput = document.getElementById('plan-date');
const stripEl = document.getElementById('plan-strip');
const dayTitleEl = document.getElementById('plan-day-title');
const todayButton = document.getElementById('plan-today');
const editButton = document.getElementById('plan-edit');
const cancelButton = document.getElementById('plan-cancel');
const sessionsEl = document.getElementById('plan-sessions');
const editorEl = document.getElementById('plan-editor');
const textInput = document.getElementById('plan-text');
const syncEl = document.getElementById('plan-sync');
const syncText = document.getElementById('plan-sync-text');
const syncButton = document.getElementById('plan-sync-button');

let plans = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
const readPlace = () => JSON.parse(localStorage.getItem(PLACE_KEY) ?? '{}');
const place = readPlace();
let selected = place.day ? parseDateValue(place.day) : new Date();
let monday = weekStart(selected);
let openSession = place.session ?? null;
let isEditing = false;
let textBeforeEditing = '';
let wantsSync = false;
let syncing = false;
let problem = null;
let swipeTimer = null;

const planAt = (path) => ({ ...EMPTY_PLAN, ...plans[path] });
const latestText = ({ text, draft }) => draft ?? text;
const selectedText = () => latestText(planAt(dayPath(selected)));
const openIndex = (sessions) => openSession ?? sessions.findIndex(({ lines }) => lines.length);
const hasDrafts = () => Object.values(plans).some(({ draft }) => draft !== null);
const isSelectedWeekShown = () => weekStart(selected).getTime() === monday.getTime();
const isNewDay = () => readPlace().seenOn !== formatIsoDate(new Date());

export function initPlan() {
  textInput.addEventListener('input', () => setDraft(textInput.value));
  textInput.addEventListener('change', syncPlan);
  syncButton.addEventListener('click', syncPlan);
  todayButton.addEventListener('click', () => showDay(new Date()));
  editButton.addEventListener('click', () => (isEditing ? showDay(selected) : startEditing()));
  cancelButton.addEventListener('click', cancelEditing);
  dateInput.addEventListener('change', () => dateInput.value && showDay(parseDateValue(dateInput.value)));
  onAction([stepsEl], { step: ({ step }) => showDay(sameWeekdayIn(addWeeks(monday, Number(step)), selected)) });
  onAction([stripEl], { pick: ({ day }) => showDay(parseDateValue(day)) });
  stripEl.addEventListener('scroll', waitForSwipeToSettle, { passive: true });
  onAction([sessionsEl], { session: ({ index }) => toggleSession(Number(index)) });
  document.addEventListener('visibilitychange', showTodayOnNewDay);
}

export function enterPlan() {
  return showDay(isNewDay() ? new Date() : selected, { isEntering: true });
}

export function renderPlan() {
  const { text, isSynced = false, canSync = false } = currentStatus();
  titleEl.textContent = formatWeek(monday, new Date());
  if (document.activeElement !== dateInput) dateInput.value = formatIsoDate(selected);
  renderStrip();
  dayTitleEl.textContent = formatLongDay(selected);
  todayButton.hidden = isEditing || (isToday(selected) && isSelectedWeekShown());
  editButton.textContent = isEditing ? 'Done' : 'Edit';
  cancelButton.hidden = !isEditing;
  sessionsEl.hidden = isEditing;
  sessionsEl.innerHTML = dayHtml(parseDay(selectedText()));
  editorEl.hidden = !isEditing;
  syncEl.hidden = !isSyncConfigured();
  syncEl.classList.toggle('is-synced', isSynced);
  syncEl.classList.toggle('is-failed', Boolean(problem));
  syncText.textContent = text;
  syncButton.hidden = !canSync;
}

function showDay(date, { isEntering = false } = {}) {
  const isOtherWeek = weekStart(date).getTime() !== monday.getTime();
  const wasEditing = isEditing;
  if (dayPath(date) !== dayPath(selected)) openSession = null;
  selected = date;
  monday = weekStart(date);
  isEditing = false;
  savePlace();
  notifyChange();
  return isOtherWeek || isEntering || wasEditing ? syncPlan() : undefined;
}

function showTodayOnNewDay() {
  if (document.visibilityState === 'visible' && !isEditing && isNewDay()) showDay(new Date());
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

function toggleSession(index) {
  openSession = index === openIndex(parseDay(selectedText())) ? -1 : index;
  savePlace();
  notifyChange();
}

function savePlace() {
  localStorage.setItem(PLACE_KEY, JSON.stringify({ day: formatIsoDate(selected), session: openSession, seenOn: formatIsoDate(new Date()) }));
}

function startEditing() {
  isEditing = true;
  textBeforeEditing = selectedText();
  textInput.value = textBeforeEditing;
  notifyChange();
  textInput.focus();
}

function cancelEditing() {
  setDraft(textBeforeEditing);
  showDay(selected);
}

function setDraft(text) {
  const path = dayPath(selected);
  const plan = planAt(path);
  keep(path, { ...plan, draft: text === plan.text ? null : text });
}

function currentStatus() {
  if (syncing) return { text: 'Syncing…' };
  if (problem) return { text: problem, canSync: true };
  if (hasDrafts()) return { text: 'Not synced', canSync: true };
  return { text: 'Synced', isSynced: true };
}

async function syncPlan() {
  if (!isSyncConfigured()) return;
  wantsSync = true;
  if (syncing) return;
  syncing = true;
  notifyChange();
  while (wantsSync) {
    wantsSync = false;
    problem = null;
    try {
      await Promise.all(pathsToSync().map(syncDay));
    } catch {
      problem = navigator.onLine ? 'Sync failed' : 'Offline';
    }
  }
  syncing = false;
  if (isEditing && textInput.value !== selectedText()) textInput.value = selectedText();
  notifyChange();
}

function pathsToSync() {
  const drafted = Object.keys(plans).filter((path) => plans[path].draft !== null);
  return [...new Set([...weekDays(monday).map(dayPath), ...drafted])];
}

async function syncDay(path) {
  const { draft, sha } = planAt(path);
  if (draft === null) return load(path);
  try {
    const response = await writeFile(getSettings(), path, draft, sha);
    const latest = latestText(planAt(path));
    keep(path, { text: draft, sha: response.content.sha, draft: latest === draft ? null : latest });
  } catch (error) {
    if (!isConflict(error)) throw error;
    keep(path, { ...planAt(path), draft: null });
    await load(path);
    problem = 'Changed elsewhere';
  }
}

async function load(path) {
  const file = await readFile(getSettings(), path);
  if (planAt(path).draft !== null) return;
  keep(path, { text: file?.text ?? '', sha: file?.sha, draft: null });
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

function dayHtml(sessions) {
  if (!sessions.length) return '<p class="empty">Nothing planned</p>';
  const open = openIndex(sessions);
  const canCollapse = sessions.length > 1;
  return sessions.map((session, index) => sessionHtml(session, index, { isOpen: !canCollapse || index === open, canCollapse })).join('');
}

function sessionHtml({ name, details, lines }, index, { isOpen, canCollapse }) {
  const title = `<span>${escapeHtml(name)}</span>${details ? `<span class="plan-details">${escapeHtml(details)}</span>` : ''}`;
  const isToggle = canCollapse && name && lines.length;
  const head = isToggle
    ? `<button type="button" class="plan-session-name" data-action="session" data-index="${index}" aria-expanded="${isOpen}">${title}${CHEVRON_ICON}</button>`
    : `<span class="plan-session-name">${title}</span>`;
  const body = (isOpen || !name) && lines.length ? `<div class="plan-session-body">${lines.map(lineHtml).join('')}</div>` : '';
  return `<section class="plan-session">${name ? `<h3>${head}</h3>` : ''}${body}</section>`;
}

function lineHtml({ kind, what, text, isNested }) {
  if (kind === 'phase') return `<h4 class="label plan-phase">${escapeHtml(text)}</h4>`;
  if (kind === 'text') return `<p class="plan-note">${escapeHtml(text)}</p>`;
  const dose = `<span class="plan-dose">${escapeHtml(text)}</span>`;
  return `<p class="plan-item${isNested ? ' is-nested' : ''}">${what ? `${escapeHtml(what)} ${dose}` : escapeHtml(text)}</p>`;
}
