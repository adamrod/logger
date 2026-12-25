import { formatIsoDate, formatShortDay } from './format.js';

const SESSION = /^#\s+(.*)$/;
const PHASE = /^##\s+(.*)$/;
const ITEM = /^(\s*)[-*]\s+(.*)$/;
const PLANNED_SET = /(\d+)( s)? × (\d+(?:\.\d+)?) kg/;
const PLANNED_COUNT = /\bsets? of (?:\d+–)?(\d+)\b(?! min)( s\b)?/;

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
  return sunday.getFullYear() === today.getFullYear() ? range : `${range} ${sunday.getFullYear()}`;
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
    const name = line.what || line.text;
    const link = (line.isNested && variantLink(name, parent, variantsOf)) || exerciseLink(name, exercises, variantsOf);
    if (!line.isNested) parent = link;
    return link ? { ...line, ...link } : line;
  });
}

function variantLink(name, parent, variantsOf) {
  const variant = parent && !parent.variant && knownName(variantsOf(parent.exercise), name);
  return variant ? { exercise: parent.exercise, variant } : null;
}

function exerciseLink(name, exercises, variantsOf) {
  const exercise = knownName(exercises, name);
  if (exercise) return { exercise, variant: '' };
  const [base, ...rest] = name.split(',');
  const named = knownName(exercises, base.trim());
  const variant = named && knownName(variantsOf(named), rest.join(',').trim());
  return variant ? { exercise: named, variant } : null;
}

const knownName = (names, name) => names.find((known) => known.toLowerCase() === name.toLowerCase());
