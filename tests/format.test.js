import { describeSet, formatSet, formatDateTimeSecondsValue, formatDateTimeValue, formatDay, formatDuration, formatIsoDate, parseDateTimeValue, parseDateValue } from '../js/format.js';
import { readSecondsValue, readWhen, showWhen } from '../js/when-field.js';
import { assertEqual, test } from './harness.js';

const MINUTE = 60000;

test('days show the date with a two-letter weekday', () => {
  assertEqual(formatDay(new Date(2026, 9, 30)), '2026-10-30 Fr');
  assertEqual(formatDay(new Date(2026, 10, 1)), '2026-11-01 Su');
});

test('durations show minutes and padded seconds', () => {
  assertEqual(formatDuration(0), '0:00');
  assertEqual(formatDuration(161999), '2:41');
  assertEqual(formatDuration(29 * MINUTE + 59000), '29:59');
});

test('date-time values round-trip in local time', () => {
  const date = new Date(2026, 9, 30, 7, 4);
  assertEqual(formatDateTimeValue(date), '2026-10-30T07:04');
  assertEqual(parseDateTimeValue('2026-10-30T07:04').getTime(), date.getTime());
});

test('date-time values with seconds round-trip in local time, and an untouched one keeps the exact timestamp', () => {
  const date = new Date(2026, 9, 30, 7, 4, 9);
  assertEqual(formatDateTimeSecondsValue(date), '2026-10-30T07:04:09');
  assertEqual(parseDateTimeValue('2026-10-30T07:04:09').getTime(), date.getTime());
  const timestamp = new Date(2026, 9, 30, 7, 4, 9, 123).toISOString();
  assertEqual(readSecondsValue(timestamp, '2026-10-30T07:04:09'), timestamp);
  assertEqual(readSecondsValue(timestamp, '2026-10-29T07:04:09'), new Date(2026, 9, 29, 7, 4, 9).toISOString());
});

test('an untouched date field keeps the exact timestamp', () => {
  const input = {};
  showWhen(input, '2026-10-30T06:04:31.123Z');
  assertEqual(readWhen(input, '2026-10-30T06:04:31.123Z'), '2026-10-30T06:04:31.123Z');
  input.value = '';
  assertEqual(readWhen(input, '2026-10-30T06:04:31.123Z'), '2026-10-30T06:04:31.123Z');
});

test('a changed date field gives the chosen local time, never the future', () => {
  const input = { value: '2026-10-29T07:00' };
  assertEqual(readWhen(input, '2026-10-30T06:04:31.123Z'), new Date(2026, 9, 29, 7, 0).toISOString());
  input.value = '2999-01-01T00:00';
  const read = Date.parse(readWhen(input, '2026-10-30T06:04:31.123Z'));
  assertEqual(Math.abs(read - Date.now()) < MINUTE, true);
});

test('a date input value reads back as that local day', () => {
  assertEqual(formatIsoDate(parseDateValue('2026-03-09')), '2026-03-09');
});

test('a set reads with its RPE after it, and its spoken label names the RPE', () => {
  assertEqual([formatSet({ reps: 5, weight: 100, rpe: 8 }), formatSet({ reps: 5, weight: 100 })], ['5 × 100 @8', '5 × 100']);
  assertEqual(describeSet({ variant: 'Paused', reps: 5, weight: 100, rpe: 8 }), 'Paused · 5 × 100 · RPE 8');
});

test('a timed set reads in seconds', () => {
  assertEqual(formatSet({ reps: '', seconds: 10, weight: 5, rpe: 7 }), '10 s × 5 @7');
  assertEqual(describeSet({ variant: 'Half crimp', seconds: 10, weight: 0 }), 'Half crimp · 10 s × 0');
});
