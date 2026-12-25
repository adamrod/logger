import { parseDay } from '../js/plan.js';
import { linkPlan } from '../js/plan-links.js';
import { markNext } from '../js/plan-marks.js';
import { startLine, trackDay } from '../js/plan-progress.js';
import { planMarks, sets } from '../js/store.js';
import { assertEqual, test } from './harness.js';

const DAY = new Date(2025, 2, 10);
const NEXT_DAY = new Date(2025, 2, 11);

const linesOf = (text, date = DAY) => trackDay(linkPlan(parseDay(text)), date)[0].lines;
const markOf = (text, item, date) => linesOf(text, date).map(({ mark }) => mark).find((mark) => mark?.item === item);
const statusOf = (...args) => markOf(...args).status;
const logSet = (exercise, variant = '') => sets.add({ exercise, variant, reps: 5, weight: 10, timestamp: new Date(2025, 2, 10, 9, 0, sets.getEntries().length % 60).toISOString() });

test('a planned exercise counts its sets that day and is done once all are logged', () => {
  const plan = '# Gym\n- Zercher squat: 3 sets of 5 × 10 kg';
  assertEqual(statusOf(plan, 'Zercher squat'), 'open');
  logSet('Zercher squat');
  const { status, logged, planned } = markOf(plan, 'Zercher squat');
  assertEqual([status, logged, planned], ['partial', 1, 3]);
  logSet('Zercher squat');
  logSet('Zercher squat');
  assertEqual(statusOf(plan, 'Zercher squat'), 'done');
  assertEqual(statusOf(plan, 'Zercher squat', NEXT_DAY), 'open', 'another day starts fresh');
});

test('an exercise split into variants is tracked by its variants', () => {
  const plan = '# Gym\n- Finger pulls: 1 set of 5 × 10 kg\n  - Left: 1 set of 5\n  - Right: 1 set of 5';
  logSet('Finger pulls', 'Left');
  logSet('Finger pulls', 'Right');
  logSet('Finger pulls', 'Right');
  assertEqual(linesOf(plan).map(({ mark }) => mark?.item ?? '-'), ['-', 'Finger pulls, Left', 'Finger pulls, Right']);
  assertEqual(statusOf(plan, 'Finger pulls, Left'), 'done');
});

const statusesOf = (text) => linesOf(text).flatMap(({ mark }) => (mark ? [mark.status] : []));

const planTwice = (exercise) => `# Gym\n## Warm-up\n- ${exercise}: 3 sets of 10 s\n## Main\n- ${exercise}: 3 sets of 10 s × 0 kg`;
const progressOf = (text) => linesOf(text).flatMap(({ mark }) => (mark ? [`${mark.logged}/${mark.planned} ${mark.status}`] : []));
const tapFirst = (text) => markNext(linesOf(text).find(({ mark }) => mark).mark);

test('an exercise planned twice fills its lines in plan order, each set counted once', () => {
  const plan = planTwice('Block pulls');
  [1, 2, 3].forEach(() => logSet('Block pulls'));
  assertEqual(progressOf(plan), ['3/3 done', '0/3 open']);
  logSet('Block pulls');
  logSet('Block pulls');
  assertEqual(progressOf(plan), ['3/3 done', '2/3 partial']);
  logSet('Block pulls');
  assertEqual(progressOf(plan), ['3/3 done', '3/3 done']);
});

test('a warm-up marked done without logging leaves the sets to the main work', () => {
  const plan = planTwice('Ring rows');
  planMarks.add({ day: '2025-03-10', training: 'Gym', phase: 'Warm-up', item: 'Ring rows', status: 'done', timestamp: new Date(2025, 2, 10, 8).toISOString() });
  logSet('Ring rows');
  assertEqual(progressOf(plan), ['0/3 done', '1/3 partial']);
});

test('a warm-up cut short and marked done keeps the sets logged before', () => {
  const plan = planTwice('Bar hangs');
  logSet('Bar hangs');
  tapFirst(plan);
  assertEqual(progressOf(plan), ['1/3 done', '0/3 open']);
});

const counts = (text) => linesOf(text).flatMap(({ mark }) => (mark ? [`${mark.logged}/${mark.planned}`] : []));
let clock = new Date(2025, 2, 10, 12).getTime();

function tick() {
  clock += 1000;
  return clock;
}

function logNow(exercise) {
  sets.add({ exercise, variant: '', seconds: 10, weight: 0, timestamp: new Date(tick()).toISOString() });
}

function logFrom(plan, line, exercise, count) {
  const realNow = Date.now;
  Date.now = tick;
  startLine(linesOf(plan).filter(({ mark }) => mark)[line].mark);
  Date.now = realNow;
  for (let i = 0; i < count; i += 1) logNow(exercise);
}

test('sets logged from the main line count there, and the warm-up stays open', () => {
  const plan = planTwice('Sloper hangs');
  logFrom(plan, 1, 'Sloper hangs', 3);
  assertEqual(counts(plan), ['0/3', '3/3']);
  logFrom(plan, 1, 'Sloper hangs', 1);
  assertEqual(counts(plan), ['0/3', '3/3'], 'an extra main set is not a warm-up');
});

test('sets logged from the warm-up line count there, and any more go on to the main work', () => {
  const plan = planTwice('Pinch hangs');
  logFrom(plan, 0, 'Pinch hangs', 2);
  assertEqual(counts(plan), ['2/3', '0/3']);
  logNow('Pinch hangs');
  logNow('Pinch hangs');
  assertEqual(counts(plan), ['3/3', '1/3']);
});

test('each line keeps its own sets when switching between them', () => {
  const plan = planTwice('Jug hangs');
  logFrom(plan, 0, 'Jug hangs', 1);
  logFrom(plan, 1, 'Jug hangs', 2);
  assertEqual(counts(plan), ['1/3', '2/3']);
});

test('a skipped line passes its sets on', () => {
  const plan = planTwice('Towel hangs');
  [1, 2, 3].forEach(() => logSet('Towel hangs'));
  tapFirst(plan);
  assertEqual(progressOf(plan), ['0/3 skipped', '3/3 done']);
});

test('tapping a mark goes from done to skipped and back to open', () => {
  const plan = '# Home\n## After\n- Splits, hamstrings';
  const before = planMarks.getEntries().length;
  const tap = () => markNext(markOf(plan, 'Splits, hamstrings'));
  const seen = [1, 2, 3].map(() => {
    tap();
    return statusOf(plan, 'Splits, hamstrings');
  });
  assertEqual(seen, ['done', 'skipped', 'open']);
  assertEqual(planMarks.getEntries().length, before, 'nothing left behind');
});

test('a mark belongs to its training and phase, and outlives a changed dose', () => {
  markNext(markOf('# Gym\n## Warm-up\n- Hangs: 3 sets of 10 s\n## Main\n- Hangs: 3 sets of 10 s', 'Hangs'));
  const statuses = linesOf('# Gym\n## Warm-up\n- Hangs: 2 sets of 10 s\n## Main\n- Hangs: 3 sets of 10 s')
    .flatMap(({ mark }) => (mark ? [mark.status] : []));
  assertEqual(statuses, ['done', 'open']);
});

test('notes and plain sub-steps have nothing to mark', () => {
  assertEqual(linesOf('# Climb\n- Boulders: 4 problems\n  - Rest long\n## Notes\n- Stop if it hurts').map(({ mark }) => Boolean(mark)),
    [true, false, false, false]);
});
