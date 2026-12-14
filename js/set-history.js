import { personalRecords } from './analysis.js';
import { entryDate } from './entry-log.js';
import { dayKey, daysBetween, describeSet, escapeHtml, formatDay, formatIsoDate, roundValue } from './format.js';
import { currentDateAttribute, editAttributes, gapHtml, sinceLastHtml, unsyncedHtml } from './history.js';
import { isTimed } from './set-count.js';

export const variantOf = (entry) => entry?.variant ?? '';

export const variantRows = (entries) => [...Map.groupBy(entries, variantOf)].map(([variant, sets]) => ({ variant, sets }));

const toDay = (dayEntries) => ({ date: entryDate(dayEntries[0]), rows: variantRows(dayEntries) });

const gapSince = (previous, day) => (previous ? daysBetween(previous.date, day.date) : null);

export function historyDays(entries) {
  const days = [...Map.groupBy(entries, (entry) => dayKey(entryDate(entry))).values()].map(toDay);
  return days.map((day, i) => ({ ...day, gap: gapSince(days[i - 1], day) })).toReversed();
}

export const daysSinceLast = (days, today) => Math.max(0, daysBetween(days[0].date, today));

const chipCountHtml = (set) => (isTimed(set) ? `${set.seconds}<span class="set-unit">s</span>` : String(set.reps));

export function setChipText(set) {
  const rounded = roundValue(set.weight);
  return rounded === 0 ? chipCountHtml(set) : `${chipCountHtml(set)}<span class="set-times">×</span>${rounded}`;
}

export function setHistoryHtml(entries, view) {
  const shown = view.variant ? entries.filter((entry) => variantOf(entry) === view.variant) : entries;
  if (!shown.length) return '<p class="empty">No sets logged yet.</p>';
  const days = historyDays(shown);
  const dayView = { ...view, records: personalRecords(shown) };
  return `<div class="set-history">${sinceLastHtml(daysSinceLast(days, new Date()))}${days.map((day) => dayHtml(day, dayView)).join('')}</div>`;
}

function dayHtml({ date, gap, rows }, view) {
  return `
    <section class="history-day"${currentDateAttribute(date)}>
      <button type="button" class="history-date" data-action="day" data-day="${formatIsoDate(date)}">${formatDay(date)}</button>
      ${rows.map((row) => setRowHtml(row, view)).join('')}
      ${gapHtml(gap)}
    </section>`;
}

export function setRowHtml({ variant, sets }, view) {
  return `
    <div class="history-row">
      <span class="set-lead">${view.variant ? '' : escapeHtml(variant)}</span>
      <ul class="set-chips">${sets.map((set) => chipHtml(set, view)).join('')}</ul>
    </div>`;
}

const recordHtml = (isRecord) => (isRecord ? '<span class="set-record">PR</span>' : '');

const rpeHtml = (rpe) => (rpe ? `<span class="set-rpe">@${rpe}</span>` : '');

function chipHtml(set, { isUnsynced, editingId, records }) {
  const isRecord = records.has(set);
  const description = isRecord ? `${describeSet(set)}, personal record` : describeSet(set);
  const content = `${setChipText(set)}${recordHtml(isRecord)}${rpeHtml(set.rpe)}${unsyncedHtml(set, isUnsynced)}`;
  return `
    <li><button type="button" class="set-chip" ${editAttributes(set, description, editingId)}>${content}</button></li>`;
}
