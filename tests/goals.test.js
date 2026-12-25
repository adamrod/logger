import { describeGoal, describeProgress, groupGoals, strengthTests } from '../js/goals.js';
import { assertEqual, test } from './harness.js';

const EDGE_LIFT = { goal: 'hangboard lift', criteria: '25 mm 60 kg half crimp each hand', status: 'started' };
const KILTER = { goal: 'V9 kilterboard', criteria: '> 40 deg', status: 'started' };

const lift = (day, variant, weight, exercise = 'Edge lifting 25 mm') => ({ timestamp: `${day}T12:00:00.000Z`, exercise, variant, reps: 5, weight });
const bothHands = (day, left, right) => [lift(day, 'Left', left), lift(day, 'Right', right)];
const climb = (grade, tags, { result = 'top', gym = 'Kilter Board' } = {}) => ({ timestamp: '2025-03-10T12:00:00.000Z', gym, style: 'boulder', grade, tags, result });
const progress = (goal, { sets = [], climbs = [] }) => describeProgress(goal, { sets, climbs });

test('goals are grouped by status, latest done first', () => {
  const goal = (name, status, date) => ({ goal: name, status, 'done date': date });
  const { active, later, done } = groupGoals([
    goal('a', 'done', '2020-02-04'), goal('b', 'paused'), goal('c', 'started'), goal('d', 'not started'), goal('e', 'done', '2025-10-06'), goal('f'), {},
  ]);
  const names = (goals) => goals.map((item) => item.goal).join();
  assertEqual([names(active), names(later), names(done)], ['c', 'b,d,f', 'e,a']);
});

test('a goal without logs shows its target and its status or done date', () => {
  assertEqual(describeGoal({ goal: 'front split', criteria: 'no space left', status: 'started' }), { title: 'Front split', value: 'started', detail: 'no space left' });
  assertEqual(describeGoal({ goal: 'squat', status: 'done', 'done date': '2020-02-04' }), { title: 'Squat', value: '4 Feb 2020', detail: '' });
});

test('an edge lift goal for each hand counts the weaker hand on the latest day', () => {
  const sets = [...bothHands('2025-03-10', 52.5, 52.5), lift('2025-03-12', 'Left', 20), ...bothHands('2025-03-12', 45, 50), lift('2025-03-14', 'Right', 58), ...bothHands('2025-03-16', 60, 60).map((set) => ({ ...set, exercise: 'Edge lifting 17 mm' }))];
  assertEqual(progress(EDGE_LIFT, { sets }), {
    title: 'Edge lift 25 mm', value: '45 / 60 kg', share: 0.75, detail: 'Left 45 · Right 50', note: 'best 52.5, 10 Mar 2025',
  });
});

test('an edge lift goal has no best to show when the latest day is the best', () => {
  assertEqual(progress(EDGE_LIFT, { sets: [...bothHands('2025-03-10', 40, 40), ...bothHands('2025-03-12', 45, 45)] }).note, '');
});

test('a Kilter goal counts sends steeper than its angle', () => {
  const climbs = [climb('7A', '45°'), climb('7A', 'Crimps|50°'), climb('6C', '60°'), climb('7B', '40°'), climb('7C', '50°', { result: 'attempt' }), climb('8A', '50°', { gym: 'Other' })];
  assertEqual(progress(KILTER, { climbs }), {
    title: 'Kilter V9, steeper than 40°', value: 'V6 / V9', share: 6 / 9, detail: 'V6 at 45° and 50°', note: 'best V8 at 40°',
  });
});

test('a Kilter goal at an angle counts that angle and steeper', () => {
  const { title, value, detail } = progress({ goal: 'V8 kilterboard', criteria: '40 deg' }, { climbs: [climb('7A+', '40°'), climb('7B', '35°'), climb('7A', '50°')] });
  assertEqual([title, value, detail], ['Kilter V8 at 40°', 'V7 / V8', 'V7 at 40°']);
});

test('a goal that logs could track shows its target until something counts', () => {
  assertEqual(progress(EDGE_LIFT, { sets: [lift('2025-03-10', 'Left', 45)] }), describeGoal(EDGE_LIFT));
  assertEqual(progress(KILTER, { climbs: [climb('7B', '40°'), climb('7B', '')] }), describeGoal(KILTER));
});

test('strength tests show the last result of each hand and the change since the first', () => {
  const pull = (day, hand, weight) => ({ timestamp: `${day}T12:00:00.000Z`, test: 'Pull', hand, weight });
  const [result] = strengthTests([pull('2026-10-22', 'Left', 56.5), pull('2025-11-22', 'Left', 55), pull('2026-10-22', 'Right', 58)]);
  assertEqual(result.hands, [{ hand: 'Left', weight: 56.5, change: 1.5 }, { hand: 'Right', weight: 58, change: null }]);
  assertEqual([result.firstDate.getFullYear(), result.lastDate.getFullYear()], [2025, 2026]);
});
