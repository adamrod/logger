export const isTimed = (set) => Boolean(set.seconds);

export const countOf = (set) => (isTimed(set) ? set.seconds : set.reps);

export const unitOf = (set) => (isTimed(set) ? 'seconds' : 'reps');

export const countFields = (unit, count) => ({ reps: '', seconds: '', [unit]: count });

export const isMostlyTimed = (sets) => sets.filter(isTimed).length > sets.length / 2;
