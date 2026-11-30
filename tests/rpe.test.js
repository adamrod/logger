import { NO_RPE, formatRpe, stepRpe } from '../js/rpe.js';
import { assertEqual, test } from './harness.js';

test('RPE steps up from empty to 6 and stops at 10', () => {
  assertEqual([stepRpe(NO_RPE, 1), stepRpe(9, 1), stepRpe(10, 1), stepRpe(8, 5)], [6, 10, 10, 10]);
});

test('RPE steps down below 6 to empty and stays there', () => {
  assertEqual([stepRpe(7, -1), stepRpe(6, -1), stepRpe(NO_RPE, -1), stepRpe(9, -5)], [6, NO_RPE, NO_RPE, NO_RPE]);
});

test('a half RPE from earlier sets steps to the nearest whole number', () => {
  assertEqual([stepRpe(8.5, 1), stepRpe(8.5, -1)], [9, 8]);
});

test('an empty RPE shows as a dash', () => {
  assertEqual([formatRpe(NO_RPE), formatRpe(8)], ['–', '8']);
});
