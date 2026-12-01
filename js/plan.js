import { formatIsoDate, formatShortDay } from './format.js';

const SESSION = /^#\s+(.*)$/;
const PHASE = /^##\s+(.*)$/;
const ITEM = /^(\s*)[-*]\s+(.*)$/;

export const weekStart = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((date.getDay() + 6) % 7));

export const addDays = (date, count) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + count);

export const addWeeks = (monday, count) => addDays(monday, 7 * count);

export const weekDays = (monday) => Array.from({ length: 7 }, (_, index) => addDays(monday, index));

export const weeksAround = (monday, count) => Array.from({ length: 7 * (2 * count + 1) }, (_, index) => addDays(monday, index - 7 * count));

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
