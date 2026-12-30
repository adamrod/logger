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

const scoreText = (item, score) => `${item} ${score}/10`;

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
  const scores = isCleared ? others : [...others, scoreText(item, score)];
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

export const canTrack = (name) => isFreeName(name, trackedItems());

function isFreeName(name, others) {
  const item = cleanName(name);
  return item !== '' && !others.some((other) => isSameName(item)(other.item));
}

function spellingUsed(name, exceptItem) {
  const item = cleanName(name);
  const usedNames = checkins.getEntries().flatMap(scoresOf).map((scored) => scored.item).filter((used) => used !== exceptItem);
  return usedNames.findLast(isSameName(item)) ?? item;
}

export function trackItem(name) {
  if (!canTrack(name)) return;
  checkinItems.add({ item: spellingUsed(name) });
}

export function renameItem(id, name) {
  const tracked = trackedItems();
  const from = tracked.find((item) => item.id === id)?.item;
  if (!from || !isFreeName(name, tracked.filter((item) => item.id !== id))) return;
  const to = spellingUsed(name, from);
  undoable(() => {
    checkinItems.update(id, { item: to });
    checkins.updateEach((checkin) => renamedScores(checkin, from, to));
  });
}

function renamedScores(checkin, from, to) {
  const score = scoreIn(checkin, from);
  if (score === undefined) return {};
  const others = partsOf(checkin).filter((part) => ![from, to].includes(parseScore(part).item));
  return { scores: [...others, scoreText(to, score)].join(SEPARATOR) };
}

export const untrackItem = (id) => checkinItems.remove(id);
