import { entryDate } from './entry-log.js';
import { DAY_MS, formatIsoDate } from './format.js';
import { markOf } from './plan-marks.js';
import { variantOf } from './set-history.js';
import { sets } from './store.js';

const STARTS_KEY = 'logger.plan-starts';
const STARTS_KEPT_MS = 60 * DAY_MS;
const UNTRACKED_PHASE = 'notes';

let starts = JSON.parse(localStorage.getItem(STARTS_KEY) ?? '[]');

const nameOf = ({ exercise, variant, what, text }) => (exercise ? [exercise, variant].filter(Boolean).join(', ') : what || text);

export function startLine({ day, training, phase, item }) {
  if (!item) return;
  const now = Date.now();
  const recent = starts.filter(({ at }) => Date.parse(at) > now - STARTS_KEPT_MS);
  starts = [...recent, { day, training, phase, item, at: new Date(now).toISOString() }];
  localStorage.setItem(STARTS_KEY, JSON.stringify(starts));
}

export function trackDay(sessions, date) {
  const day = formatIsoDate(date);
  const daySets = sets.getEntries().filter((set) => formatIsoDate(entryDate(set)) === day);
  const tracked = sessions.map((session) => ({ ...session, lines: trackLines(session, day) }));
  const logged = countSets(tracked.flatMap(({ lines }) => lines).filter(({ mark, exercise }) => mark && exercise), daySets);
  return tracked.map((session) => ({ ...session, lines: session.lines.map((line) => withProgress(line, logged.get(line) ?? 0)) }));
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

const isSetOf = ({ exercise, variant }, set) => set.exercise === exercise && (!variant || variantOf(set) === variant);

const isLineOf = (start) => ({ mark }) => ['day', 'training', 'phase', 'item'].every((key) => mark[key] === start[key]);

function lineStartedFor(set, lines) {
  const own = lines.filter((line) => isSetOf(line, set));
  const start = starts.findLast((candidate) => candidate.at <= set.timestamp && own.some(isLineOf(candidate)));
  return start && own.find(isLineOf(start));
}

function accepts({ mark }, set, isStarted) {
  const { status, timestamp } = markOf(mark) ?? {};
  return !status || (status === 'done' && (isStarted || set.timestamp < timestamp));
}

function countSets(lines, daySets) {
  const counts = new Map(lines.map((line) => [line, 0]));
  daySets.forEach((set) => {
    const started = lineStartedFor(set, lines);
    const line = lines.slice(started ? lines.indexOf(started) : 0)
      .find((next) => isSetOf(next, set) && counts.get(next) < next.sets && accepts(next, set, next === started));
    if (line) counts.set(line, counts.get(line) + 1);
  });
  return counts;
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
