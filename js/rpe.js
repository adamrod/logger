const MIN_RPE = 6;
const MAX_RPE = 10;
export const NO_RPE = '';

export const formatRpe = (rpe) => (rpe === NO_RPE ? '–' : String(rpe));

export function stepRpe(rpe, steps) {
  if (rpe === NO_RPE) return steps > 0 ? MIN_RPE : NO_RPE;
  const next = (steps > 0 ? Math.floor(rpe) : Math.ceil(rpe)) + steps;
  return next < MIN_RPE ? NO_RPE : Math.min(MAX_RPE, next);
}
