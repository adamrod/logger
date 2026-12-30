import { formatIsoDate, formatShortDay, parseDateValue } from './format.js';
import { addDays } from './plan.js';
import { checkinItems, checkins } from './store.js';
import { undoable } from './undo.js';

const SCORE = /^(.+) ([\d.]+)\/(\d+)$/;
const SEPARATOR = '|';

export const SCALES = {
  pain: { range: '0–10', max: 10, options: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
  rating: { range: '1–5', max: 5, options: [1, 2, 3, 4, 5] },
};

export const checkinOf = (day) => checkins.getEntries().findLast((checkin) => checkin.day === day);

export const noteOf = (day) => checkinOf(day)?.note ?? '';

export const trackedItems = () => checkinItems.getEntries()
  .filter(({ item }) => item)
  .map(({ timestamp, item, scale }) => ({ id: timestamp, item, ...(SCALES[scale] ?? SCALES.pain) }));

const partsOf = (checkin) => (checkin?.scores ?? '').split(SEPARATOR).filter(Boolean);

function parseScore(part) {
  const [, item, score, max] = part.match(SCORE) ?? [];
  return { item, score, max: Number(max) };
}

const isSameItem = (a) => (b) => a.item === b.item && a.max === b.max;

const scoresOf = (checkin) => partsOf(checkin).map(parseScore).filter(({ item }) => item);

const scoreIn = (checkin, question) => scoresOf(checkin).find(isSameItem(question))?.score;

export function questionsFor(day) {
  const checkin = checkinOf(day);
  const tracked = trackedItems();
  const untracked = scoresOf(checkin)
    .filter((scored) => !tracked.some(isSameItem(scored)))
    .map(({ item, max }) => ({ ...scaleUpTo(max), item, max }));
  return [...tracked, ...untracked].map((question) => ({
    ...question,
    score: scoreIn(checkin, question),
    previous: previousScore(day, question),
  }));
}

const scaleUpTo = (max) => Object.values(SCALES).find((scale) => scale.max === max) ?? SCALES.pain;

function previousScore(day, question) {
  const last = checkins.getEntries()
    .filter((checkin) => checkin.day < day && scoreIn(checkin, question) !== undefined)
    .reduce((latest, checkin) => (latest?.day > checkin.day ? latest : checkin), null);
  return last && { score: scoreIn(last, question), when: describeDay(last.day, day) };
}

function describeDay(earlier, day) {
  const isDayBefore = earlier === formatIsoDate(addDays(parseDateValue(day), -1));
  return isDayBefore ? 'yesterday' : formatShortDay(parseDateValue(earlier));
}

export function toggleScore(day, question, score) {
  const checkin = checkinOf(day);
  const others = partsOf(checkin).filter((part) => !isSameItem(question)(parseScore(part)));
  const isCleared = scoreIn(checkin, question) === score;
  const scores = isCleared ? others : [...others, `${question.item} ${score}/${question.max}`];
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

export function trackItem(name, scale) {
  if (!canTrack(name)) return;
  const item = cleanName(name);
  const usedNames = checkins.getEntries().flatMap(scoresOf).map((scored) => scored.item);
  checkinItems.add({ item: usedNames.findLast(isSameName(item)) ?? item, scale });
}

export const untrackItem = (id) => checkinItems.remove(id);
