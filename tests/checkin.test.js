import { canTrack, checkinOf, noteOf, questionsFor, saveNote, toggleScore, trackedItems, trackItem, untrackItem } from '../js/checkin.js';
import { checkinItems, checkins } from '../js/store.js';
import { nextUndo } from '../js/undo.js';
import { assertEqual, test } from './harness.js';

const DAY = '2025-03-10';
const NEXT_DAY = '2025-03-11';
const LATER = '2025-03-14';

export function resetCheckins(items = []) {
  [checkins, checkinItems].forEach((log) => log.getEntries().forEach(({ timestamp }) => log.remove(timestamp)));
  items.forEach(trackItem);
}

const score = (day, item, value) => toggleScore(day, item, String(value));
const untrack = (name) => untrackItem(trackedItems().find(({ item }) => item === name).id);
const names = () => trackedItems().map(({ item }) => item);
const previousOf = (day, name) => questionsFor(day).find(({ item }) => item === name).previous;

test('a day keeps all its scores and the note in one row', () => {
  resetCheckins(['Elbow', 'Energy']);
  score(DAY, 'Elbow', 0);
  score(DAY, 'Energy', 4);
  saveNote(DAY, 'tight, narrow grip ');
  score(DAY, 'Elbow', 2);
  assertEqual(checkins.getEntries().map(({ day, scores, note }) => [day, scores, note]), [[DAY, 'Energy 4/10|Elbow 2/10', 'tight, narrow grip']]);
});

test('tapping a score again clears it, and an empty check-in is removed', () => {
  resetCheckins(['Elbow']);
  score(DAY, 'Elbow', 3);
  score(DAY, 'Elbow', 3);
  assertEqual(checkinOf(DAY), undefined);
  saveNote(DAY, 'ill');
  assertEqual(noteOf(DAY), 'ill', 'a note alone is kept');
  saveNote(DAY, ' ');
  assertEqual(checkinOf(DAY), undefined);
});

test('a healed item is no longer asked, but its old scores stay', () => {
  resetCheckins(['Elbow', 'Energy']);
  score(DAY, 'Elbow', 1);
  untrack('Elbow');
  assertEqual(questionsFor(DAY).map(({ item, score: value }) => `${item} ${value}`), ['Energy undefined', 'Elbow 1']);
  assertEqual(questionsFor(NEXT_DAY).map(({ item }) => item), ['Energy']);
});

test('a new item is asked from now on, and an old one comes back under its old name', () => {
  resetCheckins(['Elbow']);
  score(DAY, 'Elbow', 1);
  untrack('Elbow');
  trackItem('  left | shoulder ');
  trackItem('elbow');
  assertEqual(names(), ['left shoulder', 'Elbow']);
  assertEqual(previousOf(NEXT_DAY, 'Elbow'), { score: '1', when: 'yesterday' });
});

test('a name must be given and be new', () => {
  resetCheckins(['Elbow']);
  assertEqual(['', ' | ', 'ELBOW ', 'Knee'].map(canTrack), [false, false, false, true]);
  trackItem('elbow');
  assertEqual(names(), ['Elbow']);
});

test('the previous score is the last one given, whenever that was', () => {
  resetCheckins(['Knee']);
  score(LATER, 'Knee', 5);
  score(DAY, 'Knee', 2);
  saveNote(NEXT_DAY, 'no score');
  assertEqual(previousOf(DAY, 'Knee'), null);
  assertEqual(previousOf('2025-03-13', 'Knee'), { score: '2', when: '10 Mar' });
  assertEqual(previousOf('2025-03-15', 'Knee'), { score: '5', when: 'yesterday' });
});

test('text written by hand in the scores survives a tap', () => {
  resetCheckins(['Elbow']);
  checkins.add({ day: DAY, scores: 'Fingers good|Elbow 1/10' });
  score(DAY, 'Elbow', 2);
  assertEqual(checkinOf(DAY).scores, 'Fingers good|Elbow 2/10');
});

test('rows added by hand need no timestamp', () => {
  assertEqual(checkinItems.parse('timestamp,item\n,Knee\n').map(({ item, timestamp }) => [item, Boolean(timestamp)]), [['Knee', true]]);
  assertEqual(checkins.parse(`timestamp,day,scores,note\n,${DAY},Knee 1/10,\n`).map(({ day, timestamp }) => [day, Boolean(timestamp)]), [[DAY, true]]);
});

test('a typed note is one undo step', () => {
  resetCheckins();
  ['s', 'so', 'sore'].forEach((text) => saveNote(DAY, text));
  nextUndo().apply();
  assertEqual(checkinOf(DAY), undefined);
});
