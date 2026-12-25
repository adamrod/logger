import { isSend, tagsOf } from './climbing.js';
import { byTimestamp, entryDate } from './entry-log.js';
import { dayKey, formatDate, parseDateValue, roundValue } from './format.js';
import { variantOf } from './set-history.js';

const EDGE_LIFT_GOAL = /^hangboard lift, (\d+) mm (\d+) kg/i;
const KILTER_GOAL = /^V(\d+) kilterboard, (> )?(\d+) deg$/i;
const KILTER_GYM = 'Kilter Board';
const ANGLE_TAG = /^\d+°$/;
const V_GRADES = {
  '4A': 0, '4B': 0, '4C': 0, '5A': 1, '5B': 1, '5C': 2, '6A': 3, '6A+': 3, '6B': 4, '6B+': 4, '6C': 5, '6C+': 5,
  '7A': 6, '7A+': 7, '7B': 8, '7B+': 8, '7C': 9, '7C+': 10, '8A': 11, '8A+': 12, '8B': 13, '8B+': 14, '8C': 15,
};
const LIST = new Intl.ListFormat('en-GB');

const textOf = ({ goal, criteria }) => [goal, criteria].filter(Boolean).join(', ');

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

const highest = (items, valueOf) => items.reduce((best, item) => (valueOf(item) > valueOf(best) ? item : best));

export function groupGoals(rows) {
  const goals = rows.filter(({ goal }) => goal);
  return {
    active: goals.filter(({ status }) => status === 'started'),
    later: goals.filter(({ status }) => status !== 'started' && status !== 'done'),
    done: goals.filter(({ status }) => status === 'done').sort((a, b) => doneDateOf(b).localeCompare(doneDateOf(a))),
  };
}

const doneDateOf = (goal) => goal['done date'] ?? '';

export function describeGoal(goal) {
  const doneDate = doneDateOf(goal);
  return {
    title: capitalize(goal.goal),
    value: doneDate ? formatDate(parseDateValue(doneDate)) : goal.status ?? '',
    detail: goal.criteria ?? '',
  };
}

export const describeProgress = (goal, logs) => edgeLiftProgress(goal, logs) ?? kilterProgress(goal, logs) ?? describeGoal(goal);

function edgeLiftProgress(goal, { sets }) {
  const [, size, target] = textOf(goal).match(EDGE_LIFT_GOAL) ?? [];
  const days = bothHandDays(sets.filter(({ exercise }) => exercise === `Edge lifting ${size} mm`));
  if (!days.length) return null;
  const latest = days.at(-1);
  const best = highest(days, ({ weaker }) => weaker);
  return {
    title: `Edge lift ${size} mm`,
    value: `${roundValue(latest.weaker)} / ${target} kg`,
    share: latest.weaker / target,
    detail: `Left ${roundValue(latest.left)} · Right ${roundValue(latest.right)}`,
    note: best.weaker > latest.weaker ? `best ${roundValue(best.weaker)}, ${formatDate(best.date)}` : '',
  };
}

function bothHandDays(sets) {
  return [...Map.groupBy(sets, (set) => dayKey(entryDate(set))).values()].map((daySets) => {
    const [left, right] = ['Left', 'Right'].map((hand) => heaviest(daySets.filter((set) => variantOf(set) === hand)));
    return { date: entryDate(daySets[0]), left, right, weaker: Math.min(left, right) };
  }).filter(({ weaker }) => weaker > 0);
}

const heaviest = (sets) => Math.max(0, ...sets.map(({ weight }) => weight ?? 0));

function kilterProgress(goal, { climbs }) {
  const [, target, isSteeper, angle] = textOf(goal).match(KILTER_GOAL) ?? [];
  const sends = climbs.filter((climb) => climb.gym === KILTER_GYM && climb.grade in V_GRADES && isSend(climb))
    .map((climb) => ({ grade: V_GRADES[climb.grade], angle: angleOf(climb) }));
  const counted = sends.filter((send) => (isSteeper ? send.angle > angle : send.angle >= angle));
  if (!counted.length) return null;
  const hardest = highest(counted, ({ grade }) => grade);
  const best = highest(sends, ({ grade }) => grade);
  return {
    title: `Kilter V${target}${isSteeper ? ', steeper than' : ' at'} ${angle}°`,
    value: `V${hardest.grade} / V${target}`,
    share: hardest.grade / target,
    detail: sentAt(hardest.grade, counted),
    note: best.grade > hardest.grade ? `best ${sentAt(best.grade, sends)}` : '',
  };
}

const angleOf = (climb) => Number.parseInt(tagsOf(climb).find((tag) => ANGLE_TAG.test(tag)), 10);

function sentAt(grade, sends) {
  const angles = new Set(sends.filter((send) => send.grade === grade && send.angle >= 0).map(({ angle }) => angle));
  const list = LIST.format([...angles].sort((a, b) => a - b).map((angle) => `${angle}°`));
  return list ? `V${grade} at ${list}` : `V${grade}`;
}

export function strengthTests(rows) {
  const byTest = Map.groupBy(rows.toSorted(byTimestamp), ({ test }) => test);
  return [...byTest].map(([name, results]) => ({
    name,
    firstDate: entryDate(results[0]),
    lastDate: entryDate(results.at(-1)),
    hands: [...Map.groupBy(results, ({ hand }) => hand)].map(([hand, pulls]) => ({
      hand,
      weight: pulls.at(-1).weight,
      change: pulls.length > 1 ? pulls.at(-1).weight - pulls[0].weight : null,
    })),
  }));
}
