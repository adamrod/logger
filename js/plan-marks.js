import { entryDate } from './entry-log.js';
import { formatIsoDate } from './format.js';
import { variantOf } from './set-history.js';
import { planMarks, sets } from './store.js';

const UNTRACKED_PHASE = 'notes';
const WARM_UP_PHASE = 'warm-up';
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
  const tracked = sessions.map((session) => ({ ...session, lines: trackLines(session, day) }));
  const logged = countSets(tracked.flatMap(({ lines }) => lines).filter(({ mark, exercise }) => mark && exercise), daySets);
  return tracked.map((session) => ({ ...session, lines: session.lines.map((line) => withProgress(line, logged.get(line) ?? 0)) }));
}

export function markNext({ day, training, phase, item, status }) {
  const key = { day, training, phase, item };
  const mark = markOf(key);
  const next = NEXT_STATUS[status];
  if (!next) planMarks.remove(mark.timestamp);
  else if (mark) planMarks.update(mark.timestamp, { status: next });
  else planMarks.add({ ...key, status: next });
}

function trackLines({ name, lines }, day) {
  let phase = '';
  return lines.map((line, index) => {
    if (line.kind === 'phase') phase = line.text;
    if (line.kind !== 'item' || phase.toLowerCase() === UNTRACKED_PHASE) return line;
    if (!hasOwnMark(line, lines.slice(index + 1))) return { ...line, isIndented: true };
    return { ...line, mark: { day, training: name, phase, item: nameOf(line) } };
  });
}

function hasOwnMark(line, below) {
  if (line.isNested) return Boolean(line.exercise);
  const end = below.findIndex(({ kind, isNested }) => kind !== 'item' || !isNested);
  return !below.slice(0, end === -1 ? below.length : end).some(({ exercise }) => exercise);
}

const isWarmUp = ({ mark }) => mark.phase.toLowerCase() === WARM_UP_PHASE;

const isSameWork = (a, b) => a.exercise === b.exercise && (!a.variant || !b.variant || a.variant === b.variant);

const isSetOf = ({ exercise, variant }) => (set) => set.exercise === exercise && (!variant || variantOf(set) === variant);

function countSets(lines, daySets) {
  const work = lines.filter((line) => !isWarmUp(line));
  const counted = lines.filter((line) => !isWarmUp(line) || !work.some((other) => isSameWork(line, other)));
  let left = daySets;
  return new Map(counted.map((line) => {
    const own = left.filter(isSetOf(line)).slice(0, line.sets);
    left = left.filter((set) => !own.includes(set));
    return [line, own.length];
  }));
}

function withProgress(line, logged) {
  if (!line.mark) return line;
  const { sets: planned } = line;
  return { ...line, mark: { ...line.mark, status: markOf(line.mark)?.status ?? statusOf(logged, planned), logged, planned } };
}

function statusOf(logged, planned) {
  if (!logged) return 'open';
  return logged >= planned ? 'done' : 'partial';
}
