import { formatIsoDate, formatShortDay, parseDateValue } from './format.js';
import { addDays } from './plan.js';
import { checkinItems, checkins } from './store.js';
import { undoable } from './undo.js';

const SCORE = /^(.+) ([\d.]+)\/10$/;
const SEPARATOR = '|';

export const checkinOf = (day) => checkins.getEntries().findLast((checkin) => checkin.day === day);

export const noteOf = (day) => checkinOf(day)?.note ?? '';

export const trackedItems = () => checkinItems.getEntries()
  .filter(({ item }) => item)
  .map(({ timestamp, item }) => ({ id: timestamp, item }));

const partsOf = (checkin) => (checkin?.scores ?? '').split(SEPARATOR).filter(Boolean);

function parseScore(part) {
  const [, item, score] = part.match(SCORE) ?? [];
  return { item, score };
}

const scoresOf = (checkin) => partsOf(checkin).map(parseScore).filter(({ item }) => item);

const scoreIn = (checkin, item) => scoresOf(checkin).find((scored) => scored.item === item)?.score;

export function questionsFor(day) {
  const checkin = checkinOf(day);
  const items = new Set([...trackedItems(), ...scoresOf(checkin)].map(({ item }) => item));
  return [...items].map((item) => ({ item, score: scoreIn(checkin, item), previous: previousScore(day, item) }));
}

function previousScore(day, item) {
  const last = checkins.getEntries()
    .filter((checkin) => checkin.day < day && scoreIn(checkin, item) !== undefined)
    .reduce((latest, checkin) => (latest?.day > checkin.day ? latest : checkin), null);
  return last && { score: scoreIn(last, item), when: describeDay(last.day, day) };
}

function describeDay(earlier, day) {
  const isDayBefore = earlier === formatIsoDate(addDays(parseDateValue(day), -1));
  return isDayBefore ? 'yesterday' : formatShortDay(parseDateValue(earlier));
}

export function toggleScore(day, item, score) {
  const checkin = checkinOf(day);
  const others = partsOf(checkin).filter((part) => parseScore(part).item !== item);
  const isCleared = scoreIn(checkin, item) === score;
  const scores = isCleared ? others : [...others, `${item} ${score}/10`];
  saveCheckin(day, { scores: scores.join(SEPARATOR) });
}

export const saveNote = (day, note) => undoable(() => saveCheckin(day, { note: note.trim() }), `checkin-note:${day}`);

function saveCheckin(day, changes) {
  const checkin = checkinOf(day);
  const { scores = '', note = '' } = { ...checkin, ...changes };
  const isEmpty = !scores && !note;
  if (checkin && isEmpty) checkins.remove(checkin.timestamp);
  else if (checkin) checkins.update(checkin.timestamp, changes);
  else if (!isEmpty) checkins.add({ day, scores, note });
}

const cleanName = (name) => name.replaceAll(SEPARATOR, ' ').replace(/\s+/g, ' ').trim();

const isSameName = (name) => (other) => other.toLowerCase() === name.toLowerCase();

export function canTrack(name) {
  const item = cleanName(name);
  return item !== '' && !trackedItems().some((tracked) => isSameName(item)(tracked.item));
}

export function trackItem(name) {
  if (!canTrack(name)) return;
  const item = cleanName(name);
  const usedNames = checkins.getEntries().flatMap(scoresOf).map((scored) => scored.item);
  checkinItems.add({ item: usedNames.findLast(isSameName(item)) ?? item });
}

export const untrackItem = (id) => checkinItems.remove(id);
