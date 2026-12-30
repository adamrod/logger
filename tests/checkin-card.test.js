import { showCheckin } from '../js/checkin-card.js';
import { checkinOf, saveNote, toggleScore, trackedItems, trackItem } from '../js/checkin.js';
import { onChange } from '../js/events.js';
import { formatIsoDate } from '../js/format.js';
import { addDays } from '../js/plan.js';
import { resetCheckins } from './checkin.test.js';
import { assertEqual, test } from './harness.js';
import { element } from './setup.js';

const today = new Date();
const yesterday = addDays(today, -1);
let isStarted = false;
let shownDate = null;

function open(date, items) {
  if (!isStarted) {
    isStarted = true;
    onChange(() => { if (shownDate) showCheckin(shownDate); });
  }
  shownDate = null;
  showCheckin(null);
  if (items) resetCheckins(items);
  shownDate = date;
  showCheckin(date);
}

const tap = (action, data = {}) => element('checkin').dispatch('click', { target: { closest: () => ({ dataset: { action, ...data } }) } });
const tapScore = (item, score) => tap('score', { item, score: String(score) });
const submitItem = () => element('checkin-add').dispatch('submit', { preventDefault: () => {} });
const isOpen = () => !element('checkin-body').hidden && element('checkin-toggle').getAttribute('aria-expanded') === 'true';
const isShown = () => !element('checkin').hidden;
const summary = () => element('checkin-summary').textContent;
const mark = () => element('checkin-mark').getAttribute('aria-label');
const rows = () => element('checkin-rows').innerHTML;

function type(id, text) {
  element(id).value = text;
  element(id).dispatch('input', {});
}

test('the check-in is one line that opens on a tap and folds after the last score', () => {
  open(today, ['Elbow', 'Energy']);
  assertEqual([isShown(), isOpen(), summary()], [true, false, 'Check-in']);
  tap('toggle');
  tapScore('Elbow', 0);
  assertEqual([isOpen(), summary()], [true, 'Check-in']);
  tapScore('Energy', 4);
  assertEqual([isOpen(), summary()], [false, 'Elbow 0 · Energy 4']);
  shownDate = null;
});

test('a finished check-in stays open while it is corrected', () => {
  open(today, ['Elbow']);
  tapScore('Elbow', 0);
  tap('toggle');
  tapScore('Elbow', 2);
  type('checkin-note', 'slept badly');
  assertEqual(isOpen(), true);
  tap('toggle');
  assertEqual([isOpen(), summary()], [false, 'Elbow 2 · slept badly']);
  shownDate = null;
});

test('the mark shows how much of the check-in is done', () => {
  open(today, ['Elbow', 'Energy']);
  assertEqual(mark(), 'open');
  tapScore('Elbow', 0);
  assertEqual(mark(), '1/2 scored');
  tapScore('Energy', 4);
  assertEqual(mark(), 'done');
  tapScore('Energy', 4);
  assertEqual(mark(), '1/2 scored', 'cleared again');
  shownDate = null;
});

test('a past check-in stays done when a new item is tracked later', () => {
  open(yesterday, ['Elbow']);
  toggleScore(formatIsoDate(yesterday), 'Elbow', '1');
  trackItem('Knee');
  assertEqual([mark(), isOpen()], ['done', false]);
  shownDate = null;
});

test('items can be added and removed on the card', () => {
  open(today, ['Elbow']);
  tapScore('Elbow', 0);
  tap('toggle');
  tap('edit');
  assertEqual([element('checkin-add').hidden, element('checkin-note').hidden, element('checkin-add-button').disabled], [false, true, true]);
  type('checkin-name', 'Shoulder <left>');
  assertEqual(element('checkin-add-button').disabled, false);
  submitItem();
  submitItem();
  tap('untrack', { id: trackedItems()[0].id });
  assertEqual([trackedItems().map(({ item }) => item), element('checkin-name').value, rows().includes('Shoulder &lt;left&gt;')], [['Shoulder <left>'], '', true]);
  tap('edit');
  assertEqual([isOpen(), element('checkin-edit').textContent], [true, 'Edit'], 'the new item is still to be scored');
  shownDate = null;
});

test('an item is renamed on the card, and a refused name is put back', () => {
  open(today, ['Elbow', 'Knee']);
  tap('toggle');
  tap('edit');
  const { id } = trackedItems()[0];
  const enterName = (value) => element('checkin-rows').dispatch('change', { target: { dataset: { id }, value } });
  enterName('Left elbow');
  assertEqual(rows().includes('value="Left elbow"'), true);
  element('checkin-rows').innerHTML = 'typed';
  enterName('Knee');
  assertEqual([trackedItems()[0].item, rows().includes('value="Left elbow"')], ['Left elbow', true]);
  shownDate = null;
});

test('a past day shows its check-in folded, and nothing without one', () => {
  open(yesterday, ['Elbow']);
  assertEqual(isShown(), false);
  saveNote(formatIsoDate(yesterday), 'tired');
  assertEqual([isShown(), isOpen(), summary()], [true, false, 'tired']);
  shownDate = null;
});

test('a note typed on one day does not leak into the next', () => {
  open(yesterday, ['Elbow']);
  saveNote(formatIsoDate(yesterday), 'tired');
  element('checkin-note').focus();
  shownDate = today;
  showCheckin(today);
  assertEqual([element('checkin-note').value, checkinOf(formatIsoDate(today))], ['', undefined]);
  element('checkin-note').blur();
  shownDate = null;
});

test('with nothing tracked the line is still there to add items', () => {
  open(today, []);
  assertEqual([isShown(), summary()], [true, 'Check-in']);
  shownDate = null;
});
