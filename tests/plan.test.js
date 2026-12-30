import { addWeeks, dayPath, formatWeek, linkDay, parseDay, plannedFor, plannedSet, plannedSets, weekDays, weekStart } from '../js/plan.js';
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

test('a week reads as its date range, with the year only when it is another one and far away', () => {
  const today = new Date(2026, 10, 25);
  assertEqual(formatWeek(new Date(2026, 10, 23), today), '23–29 Nov');
  assertEqual(formatWeek(new Date(2026, 10, 30), today), '30 Nov – 6 Dec');
  assertEqual(formatWeek(new Date(2025, 10, 17), today), '17–23 Nov ’25');
  assertEqual(formatWeek(new Date(2025, 11, 29), today), '29 Dec – 4 Jan');
  assertEqual(formatWeek(new Date(2027, 0, 4), today), '4–10 Jan');
  assertEqual(formatWeek(new Date(2027, 5, 28), today), '28 Jun – 4 Jul ’27');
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
  assertEqual(linksOf('# Gym\n- Pull ups, Rings: 3 sets of 4 × 40 kg @8\n- pull ups: 3 sets of 5\n- Pull ups, Chin ups\n- Treadmill: 5 min').join(),
    'Pull ups|Rings,Pull ups|,-|-,-|-');
});

test('a sub-step named like a variant links to the exercise above it, other sub-steps link on their own', () => {
  const text = '# Climb\n- Edge lifting 25 mm: rest 3 min\n  - Ramp-up: 1×3 @ 20 kg\n  - Right: 3 sets of 3 × 50 kg @8\n- Elbow rehab\n  - Right\n  - Wrist curls, Barbell sitting: 3 sets of 7 × 56 kg';
  assertEqual(linksOf(text).join(), 'Edge lifting 25 mm|,-|-,Edge lifting 25 mm|Right,-|-,-|-,Wrist curls|Barbell sitting');
});

const newOf = (text) => linked(text)[0].lines.filter(({ isNew }) => isNew).map(({ exercise, variant }) => `${exercise}|${variant}`);

test('an unknown exercise planned in sets can be added, its variant after the first comma', () => {
  assertEqual(newOf('# Gym\n- Hollow hold: 3 sets of 30 s\n- Front lever, Tuck: 4 sets of 8 s\n- pull ups, Chin ups: 3 sets of 5\n- Pull ups: 3 sets of 5'),
    ['Hollow hold|', 'Front lever|Tuck', 'Pull ups|Chin ups']);
});

test('climbing, cardio and stretching, planned without sets, cannot be added', () => {
  assertEqual(newOf('# Climb\n- Jump rope: 5 min\n- Kilter 40°: 25 min, max 3 tries each\n- Volume: 12 boulders\n- Splits, hamstrings\n3 sets of 5'), []);
});

test('a new Left or Right belongs to the exercise above it, and is never an exercise itself', () => {
  assertEqual(newOf('# Gym\n- Edge lifting 30 mm: rest 3 min\n  - Left: 3 sets of 3 × 40 kg\n  - Right: 3 sets of 3 × 50 kg\n- pull ups\n  - Left: 3 sets of 1'),
    ['Edge lifting 30 mm|Left', 'Edge lifting 30 mm|Right', 'Pull ups|Left']);
  assertEqual(newOf('# Gym\n- Left: 3 sets of 5\n- Pull ups, Rings: rest 3 min\n  - Right: 3 sets of 5'), []);
  assertEqual(newOf('# Gym\n  - Right: 3 sets of 5'), []);
});

test('other sub-steps can be added under a plain heading, but not under an exercise', () => {
  assertEqual(newOf('# Gym\n- Elbow rehab\n  - Pronation, Cable: 3 sets of 12\n- Pull ups\n  - Ramp-up: 2 sets of 3\n- Edge lifting 30 mm: rest 3 min\n  - Ramp-up: 2 sets of 3'),
    ['Pronation|Cable']);
});

test('the planned reps and weight are read from the dose', () => {
  assertEqual(JSON.stringify(plannedSet('3 sets of 5 × 80 kg @8, rest 3 min')), JSON.stringify({ reps: 5, weight: 80 }));
  assertEqual(JSON.stringify(plannedSet('set 1 of 3 × 42.5 kg. Sets 2–3 of 3 × 45 kg')), JSON.stringify({ reps: 3, weight: 42.5 }));
});

test('planned reps are read without a weight too, the top of a range, but not minutes', () => {
  assertEqual(plannedSet('3 sets of 5 @6, rest 2 min'), { reps: 5 });
  assertEqual(plannedSet('1 set of 10–12, rest 90 s'), { reps: 12 });
  assertEqual(plannedSet('2 sets of 15 min'), null);
  assertEqual(plannedSet('half crimp, rest 3 min'), null);
});

test('the number of planned sets is read from the dose, the low end of a range', () => {
  assertEqual(['3 sets of 5 × 80 kg', '1 set of 5', '3–4 sets of 10 s', 'set 1 of 3 × 42.5 kg', 'rest 3 min'].map(plannedSets), [3, 1, 3, 0, 0]);
});

test('a variant without its own dose is planned for the sets of the line above', () => {
  const [{ lines }] = linked('# Gym\n- Edge lifting 25 mm: 3 sets of 3\n  - Left\n  - Right: 2 sets of 3\n- Pull ups');
  assertEqual(lines.map(({ sets }) => sets), [3, 3, 2, 1]);
});

test('a planned hold is read in seconds, with its weight when it has one', () => {
  assertEqual(JSON.stringify(plannedSet('5 sets of 10 s @7, full bodyweight, rest 2 min')), JSON.stringify({ seconds: 10 }));
  assertEqual(JSON.stringify(plannedSet('3 sets of 7 s × 12.5 kg')), JSON.stringify({ seconds: 7, weight: 12.5 }));
});

test('the plan for an exercise is its line as written, with the line above a variant sub-step', () => {
  const day = linked('# Gym\n- Pull ups, Rings: 4 sets of 2 × 45 kg @8, rest 3 min\n- Edge lifting 25 mm: half crimp, rest 3 min\n  - Left: 3 sets of 3 × 47.5 kg @8\n  - Right\n- Wrist curls: 3 sets of 12 each arm, with straps');
  assertEqual(plannedFor(day, 'Pull ups', 'Rings'), ['4 sets of 2 × 45 kg @8, rest 3 min']);
  assertEqual(plannedFor(day, 'Edge lifting 25 mm', 'Left'), ['3 sets of 3 × 47.5 kg @8 · half crimp, rest 3 min']);
  assertEqual(plannedFor(day, 'Edge lifting 25 mm', 'Right'), ['half crimp, rest 3 min']);
  assertEqual(plannedFor(day, 'Wrist curls', 'Barbell sitting'), ['3 sets of 12 each arm, with straps']);
});

test('a planned exercise in another variant names that variant, and an unplanned one has no plan', () => {
  const day = linked('# Gym\n- Pull ups, Rings: 4 sets of 2 × 45 kg @8\n- Edge lifting 25 mm');
  assertEqual(plannedFor(day, 'Pull ups', 'Bar'), ['Rings: 4 sets of 2 × 45 kg @8']);
  assertEqual(plannedFor(day, 'Edge lifting 25 mm', ''), []);
  assertEqual(plannedFor(day, 'Wrist curls', ''), []);
});

test('a sub-step with no line above it is planned on its own', () => {
  const day = linked('# Rehab\n  - Wrist curls, Barbell sitting: 3 sets of 6 × 56 kg');
  assertEqual(plannedFor(day, 'Wrist curls', 'Barbell sitting'), ['3 sets of 6 × 56 kg']);
});

test('an exercise planned more than once a day lists every dose in plan order', () => {
  const day = linked('# Strength\n## Warm-up\n- Pull ups: 2 easy sets\n## Main\n- Pull ups, Rings: 4 sets of 2\n# Evening\n- Pull ups: 3 sets of 5');
  assertEqual(plannedFor(day, 'Pull ups', 'Rings'), ['2 easy sets', '4 sets of 2', '3 sets of 5']);
  assertEqual(plannedFor(day, 'Pull ups', ''), ['2 easy sets', '3 sets of 5']);
});

test('an exercise planned only in other variants lists each of them by name', () => {
  const day = linked('# Gym\n- Pull ups, Rings: 4 sets of 2\n- Pull ups, Bar: 3 sets of 5');
  assertEqual(plannedFor(day, 'Pull ups', ''), ['Rings: 4 sets of 2', 'Bar: 3 sets of 5']);
});
