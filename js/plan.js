import { DAY_MS, formatIsoDate, formatShortDay } from './format.js';

const SESSION = /^#\s+(.*)$/;
const PHASE = /^##\s+(.*)$/;
const ITEM = /^(\s*)[-*]\s+(.*)$/;
const PLANNED_SET = /(\d+)( s)? × (\d+(?:\.\d+)?) kg/;
const PLANNED_COUNT = /\bsets? of (?:\d+–)?(\d+)\b(?! min)( s\b)?/;
const PLANNED_SETS = /(\d+)(?:–\d+)? sets? of\b/;
const HALF_YEAR_MS = 182 * DAY_MS;
const SIDE = /^(left|right)$/i;

export const weekStart = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((date.getDay() + 6) % 7));

export const addDays = (date, count) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + count);

export const addWeeks = (monday, count) => addDays(monday, 7 * count);

export const weekDays = (monday) => Array.from({ length: 7 }, (_, index) => addDays(monday, index));

export const sameWeekdayIn = (monday, date) => addDays(monday, (date.getDay() + 6) % 7);

export const dayPath = (date) => `plans/${formatIsoDate(date)}.md`;

export function formatWeek(monday, today) {
  const sunday = addDays(monday, 6);
  const range = monday.getMonth() === sunday.getMonth()
    ? `${monday.getDate()}–${formatShortDay(sunday)}`
    : `${formatShortDay(monday)} – ${formatShortDay(sunday)}`;
  const isNear = Math.abs(sunday - today) < HALF_YEAR_MS;
  return isNear || sunday.getFullYear() === today.getFullYear() ? range : `${range} ’${String(sunday.getFullYear()).slice(-2)}`;
}

export function parseDay(text) {
  const sessions = [];
  text.split(/\r?\n/).filter((line) => line.trim()).forEach((line) => {
    const heading = line.match(SESSION);
    if (heading) sessions.push(sessionOf(heading[1]));
    else lastSession(sessions).lines.push(lineOf(line));
  });
  return sessions;
}

function sessionOf(heading) {
  const [name, ...details] = heading.split(',');
  return { name: name.trim(), details: details.join(',').trim(), lines: [] };
}

function lastSession(sessions) {
  if (!sessions.length) sessions.push(sessionOf(''));
  return sessions.at(-1);
}

function lineOf(line) {
  const phase = line.match(PHASE);
  if (phase) return { kind: 'phase', text: phase[1].trim() };
  const item = line.match(ITEM);
  if (!item) return { kind: 'text', text: line.trim() };
  const [what, ...dose] = item[2].split(': ');
  const isNested = item[1].length > 0;
  if (!dose.length) return { kind: 'item', isNested, what: '', text: what.trim() };
  return { kind: 'item', isNested, what: what.trim(), text: dose.join(': ').trim() };
}

export function linkDay(sessions, exercises, variantsOf) {
  return sessions.map((session) => ({ ...session, lines: linkLines(session.lines, exercises, variantsOf) }));
}

export function plannedSet(dose) {
  const set = dose.match(PLANNED_SET);
  if (set) return { ...plannedCount(set), weight: Number(set[3]) };
  const count = dose.match(PLANNED_COUNT);
  return count && plannedCount(count);
}

const plannedCount = ([, count, isTimed]) => ({ [isTimed ? 'seconds' : 'reps']: Number(count) });

export const plannedSets = (dose) => Number(dose.match(PLANNED_SETS)?.[1] ?? 0);

export const doseOf = ({ what, text }) => (what ? text : '');

export function plannedFor(sessions, exercise, variant) {
  const steps = sessions.flatMap(({ lines }) => plannedSteps(lines))
    .map((step) => step.filter((line) => line.exercise === exercise));
  const matches = steps.flatMap((step) => linesForVariant(step, variant));
  if (matches.length) return matches.map(({ dose }) => dose);
  return steps.flat().map((line) => `${line.variant}: ${line.dose}`);
}

function linesForVariant(step, variant) {
  const own = step.filter((line) => line.variant === variant);
  return own.length ? own : step.filter((line) => !line.variant);
}

function plannedSteps(lines) {
  const steps = [];
  lines.filter(({ kind }) => kind === 'item').forEach((line) => {
    if (line.isNested && steps.length) steps.at(-1).push(line);
    else steps.push([line]);
  });
  return steps.map(withDoses);
}

function withDoses([first, ...nested]) {
  const withParentDose = (line) => [doseOf(line), first.exercise === line.exercise && doseOf(first)].filter(Boolean).join(' · ');
  return [{ ...first, dose: doseOf(first) }, ...nested.map((line) => ({ ...line, dose: withParentDose(line) }))]
    .filter(({ exercise, dose }) => exercise && dose);
}

function linkLines(lines, exercises, variantsOf) {
  let parent = null;
  return lines.map((line) => {
    if (line.kind !== 'item') return line;
    const above = line.isNested ? parent : null;
    const link = variantLink(line, above, variantsOf) || exerciseLink(line, exercises, variantsOf) || newLink(line, above, exercises);
    const linked = { ...line, ...link };
    if (linked.exercise) linked.sets = plannedSets(doseOf(line)) || (above?.exercise === linked.exercise && above.sets) || 1;
    if (!line.isNested) parent = linked;
    return linked;
  });
}

function variantLink(line, above, variantsOf) {
  const variant = above?.exercise && !above.variant && knownName(variantsOf(above.exercise), nameOf(line));
  return variant ? { exercise: above.exercise, variant } : null;
}

function exerciseLink(line, exercises, variantsOf) {
  const exercise = knownName(exercises, nameOf(line));
  if (exercise) return { exercise, variant: '' };
  const named = splitName(nameOf(line));
  const base = knownName(exercises, named.exercise);
  const variant = base && knownName(variantsOf(base), named.variant);
  return variant ? { exercise: base, variant } : null;
}

function newLink(line, above, exercises) {
  if (!plannedSet(doseOf(line))) return null;
  const named = SIDE.test(line.what) ? sideOf(above, line.what) : ownName(line, above);
  return named && { ...named, exercise: knownName(exercises, named.exercise) ?? named.exercise, isNew: true };
}

function sideOf(above, side) {
  if (!above) return null;
  const { exercise, variant } = splitName(nameOf(above));
  return variant ? null : { exercise, variant: side };
}

const ownName = (line, above) => (!above || isGroup(above) ? splitName(line.what) : null);

const isGroup = ({ what, exercise }) => !what && !exercise;

const nameOf = ({ what, text }) => what || text;

function splitName(name) {
  const [exercise, ...variant] = name.split(',');
  return { exercise: exercise.trim(), variant: variant.join(',').trim() };
}

const knownName = (names, name) => names.find((known) => known.toLowerCase() === name.toLowerCase());
