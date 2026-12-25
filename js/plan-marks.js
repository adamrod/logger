import { planMarks } from './store.js';

const NEXT_STATUS = { open: 'done', partial: 'done', done: 'skipped', skipped: null };

const isMarkOf = (key) => (mark) => mark.day === key.day
  && (mark.training ?? '') === key.training
  && (mark.phase ?? '') === key.phase
  && mark.item === key.item;

export const markOf = (key) => planMarks.getEntries().findLast(isMarkOf(key));

export function markNext({ day, training, phase, item, status }) {
  const key = { day, training, phase, item };
  const mark = markOf(key);
  const next = NEXT_STATUS[status];
  if (!next) planMarks.remove(mark.timestamp);
  else if (mark) planMarks.update(mark.timestamp, { status: next });
  else planMarks.add({ ...key, status: next });
}
