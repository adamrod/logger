import { isSend, tagsOf } from './climbing.js';
import { byTimestamp, entryDate } from './entry-log.js';
import { dayKey, formatDate, formatShortDay, parseDateValue, roundValue } from './format.js';
import { variantOf } from './set-history.js';

const STATUSES = ['started', 'paused', 'not started', 'done'];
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

const statusOf = ({ status }) => (STATUSES.includes(status) ? status : 'not started');

const doneDateOf = (goal) => goal['done date'] ?? '';

const latestDoneFirst = (a, b) => doneDateOf(b).localeCompare(doneDateOf(a));

export function groupGoals(rows) {
  const goals = rows.filter(({ goal }) => goal).sort(latestDoneFirst);
  return STATUSES.map((status) => ({ status, goals: goals.filter((goal) => statusOf(goal) === status) }));
}

export function describeGoal(goal, logs) {
  const progress = goal.status === 'started' ? edgeLiftProgress(goal, logs) ?? kilterProgress(goal, logs) : null;
  const doneDate = doneDateOf(goal);
  return progress ?? {
    title: capitalize(goal.goal),
    value: doneDate && formatDate(parseDateValue(doneDate)),
    detail: goal.criteria ?? '',
  };
}

function edgeLiftProgress(goal, { sets }) {
  const [, size, target] = textOf(goal).match(EDGE_LIFT_GOAL) ?? [];
  const days = bothHandDays(sets.filter(({ exercise }) => exercise === `Edge lifting ${size} mm`));
  if (!days.length) return null;
  const latest = days.at(-1);
  const best = highest(days, ({ weaker }) => weaker);
  return {
    title: `Edge lift ${size} mm, each hand`,
    value: `${roundValue(best.weaker)} / ${target} kg`,
    share: best.weaker / target,
    detail: `best on ${formatDate(best.date)}`,
    note: best.weaker > latest.weaker ? `last ${roundValue(latest.weaker)} kg on ${formatShortDay(latest.date)}` : '',
  };
}

function bothHandDays(sets) {
  return [...Map.groupBy(sets, (set) => dayKey(entryDate(set))).values()].map((daySets) => {
    const [left, right] = ['Left', 'Right'].map((hand) => heaviest(daySets.filter((set) => variantOf(set) === hand)));
    return { date: entryDate(daySets[0]), weaker: Math.min(left, right) };
  }).filter(({ weaker }) => weaker > 0);
}

const heaviest = (sets) => Math.max(0, ...sets.map(({ weight }) => weight ?? 0));

function kilterProgress(goal, { climbs }) {
  const [, target, isSteeper, angle] = textOf(goal).match(KILTER_GOAL) ?? [];
  const sends = climbs.filter((climb) => climb.gym === KILTER_GYM && climb.grade in V_GRADES && isSend(climb))
    .map((climb) => ({ grade: V_GRADES[climb.grade], angle: angleOf(climb) }))
    .filter((send) => (isSteeper ? send.angle > angle : send.angle >= angle));
  if (!sends.length) return null;
  const best = Math.max(...sends.map(({ grade }) => grade));
  return {
    title: `Kilter V${target}${isSteeper ? ', steeper than' : ' at'} ${angle}°`,
    value: `V${best} / V${target}`,
    share: best / target,
    detail: `best at ${anglesText(sends.filter(({ grade }) => grade === best))}`,
  };
}

const angleOf = (climb) => Number.parseInt(tagsOf(climb).find((tag) => ANGLE_TAG.test(tag)), 10);

function anglesText(sends) {
  const angles = [...new Set(sends.map(({ angle }) => angle))].sort((a, b) => a - b);
  return LIST.format(angles.map((angle) => `${angle}°`));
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
