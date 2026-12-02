import { addWeeks, dayPath, formatWeek, linkDay, parseDay, plannedFor, plannedSet, plannedTargets, weekDays, weekStart } from '../js/plan.js';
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

const LOGGED = { 'Edge lifting 25 mm': ['Left', 'Right'], 'Pull ups': ['Bar', 'Rings'], 'Wrist curls': ['Barbell sitting'] };
const linked = (text) => linkDay(parseDay(text), Object.keys(LOGGED), (exercise) => LOGGED[exercise] ?? []);
const linksOf = (text) => linked(text)[0].lines.map(({ exercise = '-', variant = '-' }) => `${exercise}|${variant}`);

test('an item named like a logged exercise, or exercise and variant, links to it', () => {
  assertEqual(linksOf('# Gym\n- Pull ups, Rings: 3 sets of 4 × 40 kg @8\n- pull ups: 3 sets of 5\n- Pull ups, Chin ups: 3 sets of 5\n- Treadmill: 5 min').join(),
    'Pull ups|Rings,Pull ups|,-|-,-|-');
});

test('a sub-step named like a variant links to the exercise above it, other sub-steps link on their own', () => {
  const text = '# Climb\n- Edge lifting 25 mm: rest 3 min\n  - Ramp-up: 1×3 @ 20 kg\n  - Right: 3 sets of 3 × 50 kg @8\n- Elbow rehab\n  - Right: 3 sets of 7\n  - Wrist curls, Barbell sitting: 3 sets of 7 × 56 kg';
  assertEqual(linksOf(text).join(), 'Edge lifting 25 mm|,-|-,Edge lifting 25 mm|Right,-|-,-|-,Wrist curls|Barbell sitting');
});

test('the plan for an exercise is its variant line, or else the line for the exercise as a whole', () => {
  const sessions = linked('# Climb\n- Edge lifting 25 mm: rest 3 min\n  - Right: 3 sets of 3 × 50 kg @8\n\n# Gym\n- Pull ups, Rings: 3 sets of 4 × 40 kg');
  assertEqual(plannedFor(sessions, 'Edge lifting 25 mm', 'Right').text, '3 sets of 3 × 50 kg @8');
  assertEqual(plannedFor(sessions, 'Edge lifting 25 mm', 'Left').text, 'rest 3 min');
  assertEqual(plannedFor(sessions, 'Pull ups', 'Bar'), undefined);
  assertEqual(plannedFor(sessions, 'Wrist curls', ''), undefined);
});

test('the planned sets, reps, weight and RPE are read from the dose', () => {
  const read = (dose) => JSON.stringify(plannedSet(dose));
  assertEqual(read('3 sets of 5 × 80 kg @8, rest 3 min'), JSON.stringify({ sets: 3, reps: 5, weight: 80, rpe: '8' }));
  assertEqual(read('2 sets of 10 × 23 kg @7–8'), JSON.stringify({ sets: 2, reps: 10, weight: 23, rpe: '7–8' }));
  assertEqual(read('set 1 of 3 × 42.5 kg. Sets 2–3 of 3 × 45 kg, if set 1 felt @7'), JSON.stringify({ sets: 1, reps: 3, weight: 42.5, rpe: '' }));
  assertEqual(plannedSet('4 sets of 10 s'), null);
});

test('the planned set shows as targets beside reps, RPE and weight', () => {
  const targets = (dose) => Object.values(plannedTargets(plannedSet(dose))).join('|');
  assertEqual(targets('3 sets of 5 × 80 kg @8'), 'Plan 3 sets of 5|Plan 8|Plan 80 kg');
  assertEqual(targets('set 1 of 3 × 42.5 kg'), 'Plan 3||Plan 42.5 kg');
  assertEqual(Object.values(plannedTargets(null)).join('|'), '||');
});
