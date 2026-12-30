import {
  canTrack, checkinOf, noteOf, questionsFor, saveNote, toggleScore, trackedItems, trackItem, untrackItem,
} from './checkin.js';
import { onAction } from './events.js';
import { escapeHtml, formatIsoDate } from './format.js';
import { REMOVE_ICON } from './icons.js';

const cardEl = document.getElementById('checkin');
const toggleButton = document.getElementById('checkin-toggle');
const summaryEl = document.getElementById('checkin-summary');
const bodyEl = document.getElementById('checkin-body');
const rowsEl = document.getElementById('checkin-rows');
const noteInput = document.getElementById('checkin-note');
const addEl = document.getElementById('checkin-add');
const nameInput = document.getElementById('checkin-name');
const scaleButtons = [document.getElementById('checkin-add-pain'), document.getElementById('checkin-add-rating')];
const editButton = document.getElementById('checkin-edit');

let day = null;
let openedByHand = null;
let isEditing = false;
let shownRows = '';

const isDueToday = (questions) => day === formatIsoDate(new Date()) && questions.some(({ score }) => score === undefined);
const isOpen = () => openedByHand ?? isDueToday(questionsFor(day));

export function initCheckin() {
  onAction([cardEl], {
    toggle: () => {
      openedByHand = !isOpen();
      render();
    },
    score: ({ item, max, score }) => toggleScore(day, { item, max: Number(max) }, score),
    edit: () => {
      isEditing = !isEditing;
      openedByHand = isEditing || null;
      nameInput.value = '';
      render();
    },
    track: ({ scale }) => {
      const name = nameInput.value;
      nameInput.value = '';
      trackItem(name, scale);
    },
    untrack: ({ id }) => untrackItem(id),
  });
  noteInput.addEventListener('input', () => saveNote(day, noteInput.value));
  noteInput.addEventListener('keydown', blurOnEnter);
  nameInput.addEventListener('input', render);
  nameInput.addEventListener('keydown', blurOnEnter);
}

export function showCheckin(date) {
  const shownDay = date && formatIsoDate(date);
  if (shownDay !== day) startDay(shownDay);
  render();
}

function startDay(nextDay) {
  day = nextDay;
  openedByHand = null;
  isEditing = false;
  noteInput.value = day ? noteOf(day) : '';
}

function render() {
  const isToday = day === formatIsoDate(new Date());
  cardEl.hidden = !day || !(isToday || checkinOf(day));
  if (cardEl.hidden) return;
  const questions = questionsFor(day);
  toggleButton.setAttribute('aria-expanded', isOpen());
  summaryEl.textContent = summaryOf(questions);
  bodyEl.hidden = !isOpen();
  showRows(isEditing ? trackedItems().map(trackedHtml).join('') : questions.map(questionHtml).join(''));
  noteInput.hidden = isEditing;
  if (document.activeElement !== noteInput) noteInput.value = noteOf(day);
  addEl.hidden = !isEditing;
  scaleButtons.forEach((button) => { button.disabled = !canTrack(nameInput.value); });
  editButton.textContent = isEditing ? 'Done' : 'Edit items';
}

function summaryOf(questions) {
  const scores = questions.filter(({ score }) => score !== undefined).map(({ item, score }) => `${item} ${score}`);
  return [...scores, noteOf(day)].filter(Boolean).join(' · ') || 'How do you feel?';
}

function showRows(html) {
  if (html === shownRows) return;
  shownRows = html;
  rowsEl.innerHTML = html;
}

function questionHtml({ item, max, range, options, score, previous }) {
  const name = escapeHtml(item);
  return `<div class="checkin-question">
    <div class="label-row"><span>${name}</span>${previous ? `<span class="label">${previous.when} ${previous.score}</span>` : ''}</div>
    <div class="checkin-scores" role="group" aria-label="${name}, ${range}">${options.map((option) => `<button type="button" class="checkin-score"
      data-action="score" data-item="${name}" data-max="${max}" data-score="${option}" aria-pressed="${String(option) === score}">${option}</button>`).join('')}</div>
  </div>`;
}

function trackedHtml({ id, item, range }) {
  const name = escapeHtml(item);
  return `<div class="checkin-item"><span>${name} <span class="label">${range}</span></span>
    <button type="button" class="icon-button" data-action="untrack" data-id="${escapeHtml(id)}" aria-label="Stop tracking ${name}">${REMOVE_ICON}</button></div>`;
}

function blurOnEnter({ key, target }) {
  if (key === 'Enter') target.blur();
}
