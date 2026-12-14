import { entryDate } from './entry-log.js';
import { dayKey, roundToTenth, roundValue } from './format.js';
import { countOf, isTimed } from './set-count.js';

const MAX_ESTIMATED_REPS = 10;
const FAILURE_RPE = 10;

const COMPARE = {
  weight: (a, b) => a.weight - b.weight || countOf(a) - countOf(b),
  count: (a, b) => countOf(a) - countOf(b) || a.weight - b.weight,
};

const byDay = (sets) => [...Map.groupBy(sets, (set) => dayKey(entryDate(set))).values()];

const topSet = (day, metric) => day.reduce((top, set) => (COMPARE[metric](set, top) > 0 ? set : top));

const volume = (day) => roundValue(day.reduce((sum, set) => sum + countOf(set) * set.weight, 0));

const isMostlyUnweighted = (sets) => sets.filter((set) => set.weight === 0).length > sets.length / 2;

export const defaultMetric = (sets) => (isMostlyUnweighted(sets) ? 'count' : 'weight');

const repsToFailure = ({ reps, rpe }) => (rpe ? reps + FAILURE_RPE - rpe : reps);

export const isEstimable = (set) => !isTimed(set) && set.weight > 0 && repsToFailure(set) <= MAX_ESTIMATED_REPS;

function estimatedMax(set) {
  const reps = repsToFailure(set);
  return reps === 1 ? set.weight : set.weight * (1 + reps / 30);
}

export function dailySeries(sets, metric, weighIns = []) {
  const counted = metric === 'estimated' ? sets.filter(isEstimable) : sets;
  return byDay(counted).map((day) => {
    if (metric === 'volume') return { date: entryDate(day[0]), value: volume(day) };
    if (metric === 'relative') return relativePoint(topSet(day, 'weight'), weighIns);
    if (metric === 'estimated') return estimatedPoint(day);
    const set = topSet(day, metric);
    return { set, date: entryDate(set), value: metric === 'count' ? countOf(set) : set.weight };
  });
}

export function bestDayIndex(daily, metric) {
  const compare = COMPARE[metric] ? (a, b) => COMPARE[metric](a.set, b.set) : (a, b) => a.value - b.value;
  return daily.reduce((best, day, index) => (compare(day, daily[best]) > 0 ? index : best), 0);
}

function estimatedPoint(day) {
  const set = day.reduce((best, candidate) => (estimatedMax(candidate) > estimatedMax(best) ? candidate : best));
  return { set, date: entryDate(set), value: roundToTenth(estimatedMax(set)), isEstimate: true };
}

function relativePoint(set, weighIns) {
  const date = entryDate(set);
  const bodyWeight = roundToTenth(bodyWeightAt(weighIns, date));
  return { set, date, bodyWeight, value: Math.round((set.weight / bodyWeight) * 100) };
}

export function bodyWeightAt(weighIns, date) {
  const time = date.getTime();
  const nextIndex = weighIns.findIndex((entry) => entryDate(entry).getTime() >= time);
  if (nextIndex === -1) return weighIns.at(-1).weight;
  if (nextIndex === 0) return weighIns[0].weight;
  const before = weighIns[nextIndex - 1];
  const after = weighIns[nextIndex];
  const start = entryDate(before).getTime();
  const share = (time - start) / (entryDate(after).getTime() - start);
  return before.weight + share * (after.weight - before.weight);
}

export function bestByWeight(sets) {
  return [...Map.groupBy(sets, (set) => roundValue(set.weight)).values()]
    .map((sameWeight) => sameWeight.reduce((best, set) => (countOf(set) > countOf(best) ? set : best)))
    .sort((a, b) => b.weight - a.weight);
}

const covers = (a, b) => isTimed(a) === isTimed(b) && a.weight >= b.weight && countOf(a) >= countOf(b);

const outdoes = (a, b) => covers(a, b) && !covers(b, a);

const bestOfDay = (day) => day.filter((set, i) => !day.some((other, j) => (j < i ? covers(other, set) : outdoes(other, set))));

const unbeaten = (sets, earlier) => sets.filter((set) => !earlier.some((other) => covers(other, set)));

function variantRecords(sets) {
  const days = byDay(sets);
  return days.flatMap((day, i) => (i === 0 ? [] : unbeaten(bestOfDay(day), days.slice(0, i).flat())));
}

export function personalRecords(sets) {
  const variants = Map.groupBy(sets, (set) => set.variant ?? '');
  return new Set([...variants.values()].flatMap(variantRecords));
}
