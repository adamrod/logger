import { monthValue } from './calendar.js';
import { allLoggedDays } from './day-screen.js';
import { daySummary, daySummaryText, loggedDays } from './day-summary.js';
import { entryDate } from './entry-log.js';
import { countText, formatIsoDate } from './format.js';
import { createMonthCalendar } from './month-calendar.js';
import { bodyWeights, sets } from './store.js';

const dayEntry = (monthSets, monthWeights) => (day) => {
  const summary = daySummary(day, monthSets, monthWeights);
  const names = summary.exercises.map(({ exercise }) => exercise);
  return {
    date: day,
    href: `#day/${formatIsoDate(day)}`,
    title: names.join(', ') || 'Body weight',
    meta: daySummaryText(summary),
  };
};

function entriesIn(month) {
  const shown = monthValue(month);
  const inMonth = (entry) => monthValue(entryDate(entry)) === shown;
  const monthSets = sets.getEntries().filter(inMonth);
  const monthWeights = bodyWeights.getEntries().filter(inMonth);
  return loggedDays(monthSets, monthWeights).map(dayEntry(monthSets, monthWeights));
}

const calendar = createMonthCalendar('calendar', {
  entriesIn,
  latestDate: () => allLoggedDays().at(-1) ?? null,
  summary: (entries) => (entries.length ? countText(entries.length, 'day') : 'Nothing logged'),
});

export const initDayCalendar = calendar.init;
export const enterDayCalendar = calendar.enter;
export const renderDayCalendar = calendar.render;
