import { allExercises, allVariants } from './exercises.js';
import { isToday } from './format.js';
import { linkDay } from './plan.js';
import { variantOf } from './set-history.js';
import { sets } from './store.js';

export const linkPlan = (sessions) => linkDay(sessions, allExercises(), allVariants);

export function loggedTodayIn(sessions) {
  const plannedVariants = sessions.flatMap(({ lines }) => lines).filter(({ variant }) => variant);
  return (line) => {
    const parts = line.variant ? [line] : plannedVariants.filter(({ exercise }) => exercise === line.exercise);
    return (parts.length ? parts : [line]).every(isLoggedToday);
  };
}

const isLoggedToday = ({ exercise, variant }) => sets.getEntries().some((entry) => entry.exercise === exercise
  && (!variant || variantOf(entry) === variant)
  && isToday(new Date(entry.timestamp)));
