import { allExercises, allVariants } from './exercises.js';
import { linkDay } from './plan.js';

export const linkPlan = (sessions) => linkDay(sessions, allExercises(), allVariants);
