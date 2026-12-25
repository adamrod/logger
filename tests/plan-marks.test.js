import { parseDay } from '../js/plan.js';
import { linkPlan } from '../js/plan-links.js';
import { markNext, trackDay } from '../js/plan-marks.js';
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

test('sets count for the main work, not also for a warm-up of the same exercise', () => {
  const plan = '# Gym\n## Warm-up\n- Block pulls: 2 sets of 10 s\n## Main\n- Block pulls: 2 sets of 10 s × 0 kg';
  logSet('Block pulls');
  assertEqual(statusesOf(plan), ['open', 'partial']);
  logSet('Block pulls');
  logSet('Block pulls');
  assertEqual(statusesOf(plan), ['open', 'done'], 'an extra set does not reach the warm-up');
  assertEqual(statusesOf('# Gym\n## Warm-up\n- Block pulls: 2 sets of 10 s'), ['done'], 'planned only as a warm-up');
});

test('an exercise planned twice fills the first line before the next', () => {
  const plan = '# Gym\n## Main\n- Ring rows: 2 sets of 5\n## After\n- Ring rows: 2 sets of 15';
  logSet('Ring rows');
  logSet('Ring rows');
  assertEqual(statusesOf(plan), ['done', 'open']);
  logSet('Ring rows');
  assertEqual(statusesOf(plan), ['done', 'partial']);
});

test('tapping a mark goes from done to skipped and back to open', () => {
  const plan = '# Home\n## After\n- Splits, hamstrings';
  const tap = () => markNext(markOf(plan, 'Splits, hamstrings'));
  const seen = [1, 2, 3].map(() => {
    tap();
    return statusOf(plan, 'Splits, hamstrings');
  });
  assertEqual(seen, ['done', 'skipped', 'open']);
  assertEqual(planMarks.getEntries().length, 0, 'nothing left behind');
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
