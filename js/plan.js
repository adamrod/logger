import { formatIsoDate, formatShortDay } from './format.js';

const SESSION = /^#\s+(.*)$/;
const PHASE = /^##\s+(.*)$/;
const ITEM = /^(\s*)[-*]\s+(.*)$/;
const PLANNED_SET = /(?:(\d+) sets of )?(\d+) × (\d+(?:\.\d+)?) kg(?: @(\d+(?:–\d+)?))?/;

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

export function plannedFor(sessions, exercise, variant) {
  const items = sessions.flatMap(({ lines }) => lines).filter((line) => line.exercise === exercise);
  return items.find((line) => line.variant === variant) ?? items.find((line) => !line.variant);
}

export function plannedSet(dose) {
  const match = dose.match(PLANNED_SET);
  if (!match) return null;
  const [, sets, reps, weight, rpe = ''] = match;
  return { sets: Number(sets ?? 1), reps: Number(reps), weight: Number(weight), rpe };
}

export function plannedTargets(planned) {
  if (!planned) return { reps: '', rpe: '', weight: '' };
  const { sets, reps, weight, rpe } = planned;
  return {
    reps: `Plan ${sets > 1 ? `${sets} sets of ${reps}` : reps}`,
    rpe: rpe && `Plan ${rpe}`,
    weight: `Plan ${weight} kg`,
  };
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
  const [base, ...variant] = name.split(',');
  const named = knownName(exercises, base.trim());
  return named ? variantLink(variant.join(',').trim(), { exercise: named, variant: '' }, variantsOf) : null;
}

const knownName = (names, name) => names.find((known) => known.toLowerCase() === name.toLowerCase());
