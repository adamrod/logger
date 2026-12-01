import { addWeeks, dayPath, formatWeek, parseDay, weekDays, weeksAround, weekStart } from '../js/plan.js';
import { assertEqual, test } from './harness.js';

const DAY = `# Climb, Murall, 2 h
No Kilter.

## Warm-up
- Easy run: 5 min
- Boulders grade 1–3

## Main
- Edge lifts: rest 3 min
  - Right: 3×3 @ 50 kg
- Bouldering, 1.5 h: limit, rest 3: 4 min

# Rehab
- Wrist curls: 3×6 @ 56 kg
`;

test('each day is its own file, named by its date', () => {
  assertEqual(dayPath(new Date(2026, 11, 3)), 'plans/2026-12-03.md');
});

test('the weeks around a week start that many weeks before and end that many after', () => {
  const days = weeksAround(new Date(2026, 10, 30), 2);
  assertEqual(days.length, 35);
  assertEqual(dayPath(days[0]), 'plans/2026-11-16.md');
  assertEqual(dayPath(days.at(-1)), 'plans/2026-12-20.md');
});

test('a week runs Monday to Sunday and steps by seven days', () => {
  assertEqual(weekStart(new Date(2026, 10, 29)).getTime(), new Date(2026, 10, 23).getTime());
  assertEqual(addWeeks(new Date(2026, 10, 23), -1).getTime(), new Date(2026, 10, 16).getTime());
  assertEqual(addWeeks(new Date(2026, 11, 28), 1).getTime(), new Date(2027, 0, 4).getTime());
  assertEqual(weekDays(new Date(2026, 10, 30)).map(dayPath).join(), [
    'plans/2026-11-30.md', 'plans/2026-12-01.md', 'plans/2026-12-02.md', 'plans/2026-12-03.md',
    'plans/2026-12-04.md', 'plans/2026-12-05.md', 'plans/2026-12-06.md',
  ].join());
});

test('a week reads as its date range, with the year only outside this year', () => {
  const today = new Date(2026, 10, 25);
  assertEqual(formatWeek(new Date(2026, 10, 23), today), '23–29 Nov');
  assertEqual(formatWeek(new Date(2026, 10, 30), today), '30 Nov – 6 Dec');
  assertEqual(formatWeek(new Date(2025, 10, 17), today), '17–23 Nov 2025');
  assertEqual(formatWeek(new Date(2025, 11, 29), today), '29 Dec – 4 Jan');
});

test('each top heading starts a session, its name before the first comma', () => {
  const sessions = parseDay(DAY);
  assertEqual(sessions.map(({ name }) => name).join(), 'Climb,Rehab');
  assertEqual(sessions[0].details, 'Murall, 2 h');
  assertEqual(sessions[1].details, '');
});

test('a session holds its text, phases and items in order', () => {
  const [climb] = parseDay(DAY);
  assertEqual(climb.lines.map(({ kind }) => kind).join(), 'text,phase,item,item,phase,item,item,item');
  assertEqual(climb.lines[0].text, 'No Kilter.');
  assertEqual(climb.lines[1].text, 'Warm-up');
});

test('an item splits into what and dose at the first colon followed by a space', () => {
  const lines = parseDay(DAY)[0].lines;
  assertEqual(JSON.stringify(lines[2]), JSON.stringify({ kind: 'item', isNested: false, what: 'Easy run', text: '5 min' }));
  assertEqual(JSON.stringify(lines[3]), JSON.stringify({ kind: 'item', isNested: false, what: '', text: 'Boulders grade 1–3' }));
  assertEqual(lines[7].what, 'Bouldering, 1.5 h');
  assertEqual(lines[7].text, 'limit, rest 3: 4 min');
});

test('an indented item is a sub-step', () => {
  const lines = parseDay(DAY)[0].lines;
  assertEqual(lines[6].isNested, true);
  assertEqual(lines[6].what, 'Right');
});

test('text before any heading belongs to a session without a name', () => {
  const [session] = parseDay('Rest day\n- Walk: 30 min');
  assertEqual(session.name, '');
  assertEqual(session.lines.length, 2);
});

test('an empty day has no sessions', () => {
  assertEqual(parseDay('').length, 0);
  assertEqual(parseDay('\n  \n').length, 0);
});
