import { onChange } from '../js/events.js';
import { formatIsoDate, parseDateValue } from '../js/format.js';
import { enterPlan, initPlan, renderPlan } from '../js/plan-screen.js';
import { addDays, addWeeks, dayPath, weekStart } from '../js/plan.js';
import { sets } from '../js/store.js';
import { assertEqual, test } from './harness.js';
import { element, handleFetch } from './setup.js';

const today = new Date();
const monday = weekStart(today);
const otherDay = addDays(monday, today.getDay() === 4 ? 2 : 3);
const files = {};
const requests = [];
let rejectWrites = false;
let writesInFlight = 0;
let isOffline = false;
let isOpen = false;

const response = (status, body) => ({ status, ok: status < 300, json: async () => body });
const toBase64 = (text) => btoa(String.fromCharCode(...new TextEncoder().encode(text)));
const fromBase64 = (base64) => new TextDecoder().decode(Uint8Array.from(atob(base64), (char) => char.charCodeAt(0)));

const shaOf = (file) => `sha of ${files[file]}`;

async function write(file, content) {
  if (rejectWrites || writesInFlight > 0) return response(409, {});
  writesInFlight += 1;
  await null;
  writesInFlight -= 1;
  files[file] = fromBase64(content);
  return response(200, { content: { sha: shaOf(file) } });
}

function openPlan() {
  requests.length = 0;
  if (isOpen) return;
  isOpen = true;
  handleFetch(async (url, { method = 'GET', body } = {}) => {
    const file = url.split('/contents/')[1];
    requests.push(`${method} ${file}`);
    if (isOffline) throw new TypeError('offline');
    if (method === 'PUT') return write(file, JSON.parse(body).content);
    return file in files ? response(200, { content: toBase64(files[file]), sha: shaOf(file) }) : response(404, {});
  });
  initPlan();
  onChange(renderPlan);
}

async function settle() {
  for (let tick = 0; tick < 100; tick += 1) await null;
}

const click = (id, dataset) => element(id).dispatch('click', { target: { closest: () => ({ dataset }) } });

function pick(date) {
  click('plan-strip', { action: 'pick', day: formatIsoDate(date) });
  return settle();
}

function step(count) {
  click('plan-steps', { action: 'step', step: String(count) });
  return settle();
}

function toggleEditing() {
  element('plan-edit').dispatch('click', {});
  return settle();
}

function type(text) {
  element('plan-text').value = text;
  element('plan-text').dispatch('input', {});
}

const shown = () => element('plan-sessions').innerHTML;
const syncText = () => element('plan-sync-text').textContent;
const writes = () => requests.filter((request) => request.startsWith('PUT'));

test('the plan loads the whole week and opens on today', async () => {
  openPlan();
  files[dayPath(today)] = '# Climb, Murall, 2 h\n- Limit boulders: 4 × 5 min';
  files[dayPath(otherDay)] = '# Gym';
  await enterPlan();
  assertEqual(requests.length, 7, 'one request per day');
  assertEqual(shown().includes('Limit boulders'), true, 'today shown');
  assertEqual(shown().includes('Murall, 2 h'), true, 'details shown');
  assertEqual(element('plan-strip').innerHTML.includes('>Gym<'), true, 'other day named in the strip');
  assertEqual(syncText(), 'Synced');
});

test('picking another day of the week shows it without going to GitHub', async () => {
  openPlan();
  await pick(otherDay);
  assertEqual(shown().includes('Gym'), true);
  assertEqual(requests.length, 0);
});

function swipe(weeks) {
  const strip = element('plan-strip');
  strip.clientWidth = 390;
  strip.scrollLeft = 390 * (1 + weeks);
  strip.dispatch('scroll', {});
  return new Promise((resolve) => { setTimeout(resolve, 150); }).then(settle);
}

test('swiping the strip to the next week shows and loads it, keeping the chosen day', async () => {
  openPlan();
  await enterPlan();
  const strip = element('plan-strip');
  const dayBefore = element('plan-date').value;
  const titleBefore = element('plan-title').textContent;
  const shownBefore = shown();
  assertEqual(strip.innerHTML.includes(`data-day="${formatIsoDate(addWeeks(monday, 1))}"`), true, 'next week waits beside');
  requests.length = 0;
  await swipe(1);
  assertEqual(element('plan-date').value, dayBefore, 'same day chosen');
  assertEqual(shown(), shownBefore, 'same training shown');
  assertEqual(element('plan-title').textContent === titleBefore, false, 'next week titled');
  assertEqual(strip.innerHTML.includes(`data-day="${formatIsoDate(today)}"
    aria-label`), true, 'chosen day still in the strip');
  assertEqual(strip.innerHTML.includes('aria-pressed="true"'), true, 'chosen day still marked');
  assertEqual(requests.length, 8, 'next week loaded, and today kept fresh for the Sets screen');
  assertEqual(strip.scrollLeft, 390, 'back on the middle week');
  delete strip.clientWidth;
  await pick(today);
});

test('after swiping away, the arrows step from the shown week and Today leads back', async () => {
  openPlan();
  await pick(today);
  await swipe(2);
  assertEqual(element('plan-today').hidden, false, 'Today offered');
  await step(1);
  assertEqual(element('plan-date').value, formatIsoDate(addWeeks(today, 3)), 'same weekday a week past the shown one');
  element('plan-today').dispatch('click', {});
  await settle();
  assertEqual([element('plan-date').value, element('plan-today').hidden], [formatIsoDate(today), true], 'back on today');
  delete element('plan-strip').clientWidth;
});

test('a day without a plan says so', async () => {
  openPlan();
  delete files[dayPath(otherDay)];
  await enterPlan();
  await pick(otherDay);
  assertEqual(shown(), '<p class="empty">Nothing planned</p>');
});

test('several trainings in a day all start open, and each folds on its own', async () => {
  openPlan();
  files[dayPath(otherDay)] = '# Run\n\n# Gym, Zdrofit\n- Bench press: 3×5\n\n# Rehab\n- Wrist curls: 3×6';
  await enterPlan();
  await pick(otherDay);
  assertEqual([shown().includes('Bench press'), shown().includes('Wrist curls')], [true, true], 'all open');
  click('plan-sessions', { action: 'session', index: '2' });
  assertEqual(shown().includes('Wrist curls'), false, 'tapped one folds');
  assertEqual(shown().includes('Bench press'), true, 'the other stays open');
  click('plan-sessions', { action: 'session', index: '1' });
  assertEqual(shown().includes('Bench press'), false, 'the other folds too');
  click('plan-sessions', { action: 'session', index: '2' });
  assertEqual(shown().includes('Wrist curls'), true, 'tapping again opens it');
  await pick(today);
  await pick(otherDay);
  assertEqual(shown().includes('Bench press'), true, 'another day starts fresh');
});

test('an edit waits as not synced, then reaches GitHub as that day only', async () => {
  openPlan();
  await pick(today);
  await toggleEditing();
  assertEqual(element('plan-editor').hidden, false, 'editor open');
  assertEqual(element('plan-text').value, files[dayPath(today)], 'editor holds the day');
  type('# Rest');
  assertEqual(syncText(), 'Not synced', 'before sync');
  requests.length = 0;
  await toggleEditing();
  assertEqual(element('plan-editor').hidden, true, 'editor closed');
  assertEqual(writes().join(), `PUT ${dayPath(today)}`, 'one file written');
  assertEqual(files[dayPath(today)], '# Rest', 'remote');
  assertEqual(syncText(), 'Synced', 'after sync');
});

test('cancel puts the day back as it was, even after the edit synced', async () => {
  openPlan();
  files[dayPath(today)] = '# Climb';
  await enterPlan();
  await toggleEditing();
  type('# Gym');
  element('plan-text').dispatch('change', {});
  await settle();
  assertEqual(files[dayPath(today)], '# Gym', 'edit synced on leaving the field');
  element('plan-cancel').dispatch('click', {});
  await settle();
  assertEqual(element('plan-editor').hidden, true, 'editor closed');
  assertEqual(files[dayPath(today)], '# Climb', 'restored remotely');
  assertEqual(shown().includes('Climb'), true, 'restored here');
  assertEqual(syncText(), 'Synced');
});

test('cancel while the edit is still being saved also puts the day back', async () => {
  openPlan();
  await toggleEditing();
  type('# Swim');
  element('plan-text').dispatch('change', {});
  element('plan-cancel').dispatch('click', {});
  await settle();
  assertEqual(files[dayPath(today)], '# Climb', 'restored remotely');
  assertEqual(syncText(), 'Synced');
});

test('typing while a save is under way is kept and saved next', async () => {
  openPlan();
  await toggleEditing();
  type('# Run');
  element('plan-text').dispatch('change', {});
  type('# Run, 30 min');
  await toggleEditing();
  assertEqual(files[dayPath(today)], '# Run, 30 min', 'latest text saved');
  assertEqual(syncText(), 'Synced');
});

test('an edit rejected because the day changed elsewhere gives way to the newer plan', async () => {
  openPlan();
  files[dayPath(today)] = '# Newer';
  rejectWrites = true;
  await toggleEditing();
  type('# Mine');
  await toggleEditing();
  rejectWrites = false;
  assertEqual(shown().includes('Newer'), true, 'newer shown');
  assertEqual(syncText(), 'Changed elsewhere');
});

test('an edit rejected while the day itself is unchanged is kept and saved next time', async () => {
  openPlan();
  await enterPlan();
  rejectWrites = true;
  await toggleEditing();
  type('# Still mine');
  await toggleEditing();
  rejectWrites = false;
  assertEqual([shown().includes('Still mine'), syncText()], [true, 'Sync failed'], 'kept');
  await enterPlan();
  assertEqual([files[dayPath(today)], syncText()], ['# Still mine', 'Synced'], 'saved');
});

test('edits to several days made offline all reach GitHub, which takes one write at a time', async () => {
  openPlan();
  isOffline = true;
  for (const [date, text] of [[today, '# First'], [otherDay, '# Second']]) {
    await pick(date);
    await toggleEditing();
    type(text);
    await toggleEditing();
  }
  isOffline = false;
  await enterPlan();
  assertEqual([files[dayPath(today)], files[dayPath(otherDay)]], ['# First', '# Second']);
  assertEqual(syncText(), 'Synced');
  await pick(today);
});

test('an edit left unsynced in another week is saved when any week syncs', async () => {
  openPlan();
  isOffline = true;
  await step(-1);
  await toggleEditing();
  type('# Swim');
  await toggleEditing();
  await step(1);
  assertEqual(files[dayPath(addWeeks(today, -1))], undefined, 'not saved yet');
  assertEqual(syncText(), 'Sync failed', 'offline');
  isOffline = false;
  await enterPlan();
  assertEqual(files[dayPath(addWeeks(today, -1))], '# Swim', 'saved from this week');
  assertEqual(syncText(), 'Synced');
});

test('stepping weeks keeps the weekday, and the calendar picks any day', async () => {
  openPlan();
  await step(-1);
  assertEqual(element('plan-date').value, formatIsoDate(addWeeks(today, -1)), 'same weekday last week');
  element('plan-date').value = formatIsoDate(addDays(monday, 9));
  element('plan-date').dispatch('change', {});
  await settle();
  assertEqual(element('plan-title').textContent.length > 0, true, 'week shown');
  assertEqual(element('plan-day-title').textContent.length > 0, true, 'day shown');
  assertEqual(element('plan-date').value, formatIsoDate(addDays(monday, 9)), 'that day selected');
});

test('coming back to the plan shows the day and training left open', async () => {
  openPlan();
  files[dayPath(otherDay)] = '# Run\n- Easy: 5 km\n\n# Rehab\n- Wrist curls: 3×6';
  await enterPlan();
  await pick(otherDay);
  click('plan-sessions', { action: 'session', index: '1' });
  await enterPlan();
  assertEqual(element('plan-date').value, formatIsoDate(otherDay), 'same day');
  assertEqual(shown().includes('Easy'), true, 'open training still open');
  assertEqual(shown().includes('Wrist curls'), false, 'folded training still folded');
  assertEqual(JSON.parse(localStorage.getItem('logger.plan-place')), { day: formatIsoDate(otherDay), sessions: [0], seenOn: formatIsoDate(today) }, 'kept for next launch');
});

test('coming from Sets with an exercise opens today with every training open', async () => {
  openPlan();
  sets.add({ exercise: 'Wrist curls', variant: '', reps: 6, weight: 20 });
  files[dayPath(today)] = '# Run\n- Easy: 5 km\n\n# Rehab\n- Wrist curls: 3×6';
  await enterPlan();
  await pick(today);
  click('plan-sessions', { action: 'session', index: '1' });
  await pick(otherDay);
  await enterPlan(encodeURIComponent('Wrist curls'));
  assertEqual(element('plan-date').value, formatIsoDate(today), 'today');
  assertEqual(shown().includes('Wrist curls'), true, 'its training open, even after folding it');
  assertEqual(shown().includes('Easy'), true, 'the others open too');
});

test('a planned exercise not yet in Sets offers to be added', async () => {
  openPlan();
  files[dayPath(today)] = '# Gym\n- Copenhagen plank: 3 sets of 20 s\n- Treadmill: 5 min';
  await enterPlan();
  await pick(today);
  assertEqual(shown().includes('data-exercise="Copenhagen plank"'), true, 'tappable');
  assertEqual(shown().match(/, add to Sets/g).length, 1, 'only the one in sets');
});

test('the first visit on a new day opens today, also when coming back to the app', async () => {
  openPlan();
  await pick(otherDay);
  const yesterday = formatIsoDate(addDays(today, -1));
  localStorage.setItem('logger.plan-place', JSON.stringify({ day: formatIsoDate(otherDay), sessions: null, seenOn: yesterday }));
  await enterPlan();
  assertEqual(element('plan-date').value, formatIsoDate(today), 'today on entering');
  await pick(otherDay);
  localStorage.setItem('logger.plan-place', JSON.stringify({ day: formatIsoDate(otherDay), sessions: null, seenOn: yesterday }));
  document.dispatch('visibilitychange', {});
  await settle();
  assertEqual(element('plan-date').value, formatIsoDate(today), 'today on coming back');
  await pick(otherDay);
  document.dispatch('visibilitychange', {});
  await settle();
  assertEqual(element('plan-date').value, formatIsoDate(otherDay), 'later the same day the chosen day stays');
});

test('coming back to the app loads the plan changed meanwhile', async () => {
  openPlan();
  await pick(today);
  files[dayPath(today)] = '# Changed by the coach';
  document.dispatch('visibilitychange', {});
  await settle();
  assertEqual(shown().includes('Changed by the coach'), true);
});

function swipeDay(dx, dy = 0) {
  element('plan-sessions').dispatch('touchstart', { touches: [{ clientX: 200, clientY: 300 }] });
  element('plan-sessions').dispatch('touchend', { changedTouches: [{ clientX: 200 + dx, clientY: 300 + dy }] });
  return settle();
}

test('swiping the day left shows the next day, right the previous one, across weeks too', async () => {
  openPlan();
  const sunday = addDays(monday, 6);
  files[dayPath(addDays(sunday, 1))] = '# Next Monday';
  await pick(sunday);
  await swipeDay(-120);
  assertEqual(element('plan-date').value, formatIsoDate(addDays(sunday, 1)), 'next day');
  assertEqual(shown().includes('Next Monday'), true, 'next week loaded');
  await swipeDay(120);
  await swipeDay(120);
  assertEqual(element('plan-date').value, formatIsoDate(addDays(sunday, -1)), 'two days back');
  await swipeDay(30);
  await swipeDay(-80, 120);
  assertEqual(element('plan-date').value, formatIsoDate(addDays(sunday, -1)), 'short or mostly vertical moves keep the day');
  await pick(today);
});

test('today is one tap away from any other day', async () => {
  openPlan();
  await step(2);
  assertEqual(element('plan-today').hidden, false, 'offered away from today');
  await toggleEditing();
  assertEqual(element('plan-today').hidden, true, 'not while editing');
  await toggleEditing();
  element('plan-today').dispatch('click', {});
  await settle();
  assertEqual(element('plan-date').value, formatIsoDate(today), 'back on today');
  assertEqual(element('plan-today').hidden, true, 'not needed on today');
});

test('tapping the sync status reloads the plan from GitHub, also when synced', async () => {
  openPlan();
  await enterPlan();
  files[dayPath(today)] = '# Changed elsewhere';
  requests.length = 0;
  element('plan-sync').dispatch('click', {});
  await settle();
  assertEqual(requests.length, 7, 'whole week fetched');
  assertEqual(shown().includes('Changed elsewhere'), true, 'new text shown');
  assertEqual(syncText(), 'Synced');
});
