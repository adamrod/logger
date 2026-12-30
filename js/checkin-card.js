import {
  canTrack, checkinOf, noteOf, questionsFor, renameItem, saveNote, toggleScore, trackedItems, trackItem, untrackItem,
} from './checkin.js';
import { notifyChange, onAction } from './events.js';
import { escapeHtml, formatIsoDate } from './format.js';
import { REMOVE_ICON } from './icons.js';
import { markBoxHtml } from './plan-view.js';

const TITLE = 'Check-in';
const SCORES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

const cardEl = document.getElementById('checkin');
const toggleButton = document.getElementById('checkin-toggle');
const markEl = document.getElementById('checkin-mark');
const summaryEl = document.getElementById('checkin-summary');
const bodyEl = document.getElementById('checkin-body');
const rowsEl = document.getElementById('checkin-rows');
const noteInput = document.getElementById('checkin-note');
const addForm = document.getElementById('checkin-add');
const nameInput = document.getElementById('checkin-name');
const addButton = document.getElementById('checkin-add-button');
const editButton = document.getElementById('checkin-edit');

let day = null;
let isOpen = false;
let isEditing = false;
let shownRows = '';

const isToday = () => day === formatIsoDate(new Date());
const isScored = ({ score }) => score !== undefined;
const isDueToday = (questions) => isToday() && !questions.every(isScored);

export const isCheckinOpen = () => isOpen && !cardEl.hidden;

export function initCheckin() {
  onAction([cardEl], {
    toggle: () => {
      isOpen = !isOpen;
      isEditing = false;
      notifyChange();
    },
    score: ({ item, score }) => scoreItem(item, score),
    edit: () => {
      isEditing = !isEditing;
      nameInput.value = '';
      render();
    },
    untrack: ({ id }) => untrackItem(id),
  });
  rowsEl.addEventListener('change', ({ target }) => rename(target));
  rowsEl.addEventListener('keydown', blurOnEnter);
  noteInput.addEventListener('input', () => saveNote(day, noteInput.value));
  noteInput.addEventListener('keydown', blurOnEnter);
  nameInput.addEventListener('input', render);
  addForm.addEventListener('submit', addItem);
}

function scoreItem(item, score) {
  const wasDue = isDueToday(questionsFor(day));
  toggleScore(day, item, score);
  const isFinished = wasDue && !isDueToday(questionsFor(day));
  if (isFinished) isOpen = false;
  notifyChange();
}

function rename({ dataset, value }) {
  renameItem(dataset.id, value);
  shownRows = '';
  render();
}

function addItem(event) {
  event.preventDefault();
  const name = nameInput.value;
  if (!canTrack(name)) return;
  nameInput.value = '';
  nameInput.blur();
  trackItem(name);
}

export function showCheckin(date) {
  const shownDay = date && formatIsoDate(date);
  if (shownDay !== day) startDay(shownDay);
  render();
}

function startDay(nextDay) {
  day = nextDay;
  isOpen = false;
  isEditing = false;
  noteInput.value = day ? noteOf(day) : '';
}

function render() {
  cardEl.hidden = !day || !(isToday() || checkinOf(day));
  if (cardEl.hidden) return;
  const questions = questionsFor(day);
  toggleButton.setAttribute('aria-expanded', isOpen);
  renderMark(questions);
  summaryEl.textContent = isOpen ? TITLE : summaryOf(questions);
  bodyEl.hidden = !isOpen;
  showRows(isEditing ? trackedItems().map(trackedHtml).join('') : questions.map(questionHtml).join(''));
  noteInput.hidden = isEditing;
  if (document.activeElement !== noteInput) noteInput.value = noteOf(day);
  addForm.hidden = !isEditing;
  addButton.disabled = !canTrack(nameInput.value);
  editButton.textContent = isEditing ? 'Done' : 'Edit';
  editButton.classList.toggle('is-editing', isEditing);
  editButton.hidden = !isOpen;
}

function renderMark(questions) {
  const scored = questions.filter(isScored).length;
  const progress = `${scored}/${questions.length}`;
  const status = statusOf(questions, scored);
  markEl.className = `plan-mark is-${status}`;
  markEl.setAttribute('aria-label', status === 'partial' ? `${progress} scored` : status);
  markEl.innerHTML = markBoxHtml(status, progress);
}

function statusOf(questions, scored) {
  if (!scored) return 'open';
  return isDueToday(questions) ? 'partial' : 'done';
}

function summaryOf(questions) {
  const scores = questions.filter(isScored).map(({ item, score }) => `${item} ${score}`);
  return [...scores, noteOf(day)].filter(Boolean).join(' · ') || TITLE;
}

function showRows(html) {
  if (html === shownRows) return;
  shownRows = html;
  rowsEl.innerHTML = html;
}

function questionHtml({ item, score, previous }) {
  const name = escapeHtml(item);
  return `<div class="checkin-question">
    <div class="label-row"><span>${name}</span>${previous ? `<span class="label">${previous.when} ${previous.score}</span>` : ''}</div>
    <div class="checkin-scores" role="group" aria-label="${name}, 0–10">${SCORES.map((option) => `<button type="button" class="checkin-score"
      data-action="score" data-item="${name}" data-score="${option}" aria-pressed="${String(option) === score}">${option}</button>`).join('')}</div>
  </div>`;
}

function trackedHtml({ id, item }) {
  const name = escapeHtml(item);
  return `<div class="checkin-item">
    <input class="checkin-item-name" value="${name}" data-id="${escapeHtml(id)}" aria-label="Rename ${name}" maxlength="30" autocomplete="off" enterkeyhint="done">
    <button type="button" class="icon-button" data-action="untrack" data-id="${escapeHtml(id)}" aria-label="Stop tracking ${name}">${REMOVE_ICON}</button></div>`;
}

function blurOnEnter({ key, target }) {
  if (key === 'Enter') target.blur();
}
