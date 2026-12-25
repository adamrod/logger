import { entryDate } from './entry-log.js';
import { formatIsoDate } from './format.js';
import { variantOf } from './set-history.js';
import { planMarks, sets } from './store.js';

const UNTRACKED_PHASE = 'notes';
const NEXT_STATUS = { open: 'done', partial: 'done', done: 'skipped', skipped: null };

const nameOf = ({ exercise, variant, what, text }) => (exercise ? [exercise, variant].filter(Boolean).join(', ') : what || text);

const isMarkOf = (key) => (mark) => mark.day === key.day
  && (mark.training ?? '') === key.training
  && (mark.phase ?? '') === key.phase
  && mark.item === key.item;

const markOf = (key) => planMarks.getEntries().findLast(isMarkOf(key));

export function trackDay(sessions, date) {
  const day = formatIsoDate(date);
  const daySets = sets.getEntries().filter((set) => formatIsoDate(entryDate(set)) === day);
  return sessions.map((session) => ({ ...session, lines: trackLines(session, day, daySets) }));
}

export function markNext({ day, training, phase, item, status }) {
  const key = { day, training, phase, item };
  const mark = markOf(key);
  const next = NEXT_STATUS[status];
  if (!next) planMarks.remove(mark.timestamp);
  else if (mark) planMarks.update(mark.timestamp, { status: next });
  else planMarks.add({ ...key, status: next });
}

function trackLines({ name, lines }, day, daySets) {
  let phase = '';
  return lines.map((line, index) => {
    if (line.kind === 'phase') phase = line.text;
    if (line.kind !== 'item' || phase.toLowerCase() === UNTRACKED_PHASE) return line;
    if (!hasOwnMark(line, lines.slice(index + 1))) return { ...line, isIndented: true };
    const key = { day, training: name, phase, item: nameOf(line) };
    return { ...line, mark: { ...key, ...progressOf(line, daySets, markOf(key)?.status) } };
  });
}

function hasOwnMark(line, below) {
  if (line.isNested) return Boolean(line.exercise);
  const end = below.findIndex(({ kind, isNested }) => kind !== 'item' || !isNested);
  return !below.slice(0, end === -1 ? below.length : end).some(({ exercise }) => exercise);
}

function progressOf({ exercise, variant, sets: planned }, daySets, marked) {
  const logged = exercise ? daySets.filter((set) => set.exercise === exercise && (!variant || variantOf(set) === variant)).length : 0;
  return { status: marked ?? statusOf(logged, planned), logged, planned };
}

function statusOf(logged, planned) {
  if (!logged) return 'open';
  return logged >= planned ? 'done' : 'partial';
}
