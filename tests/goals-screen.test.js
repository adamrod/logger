import { onChange } from '../js/events.js';
import { formatIsoDate } from '../js/format.js';
import { initGoals, renderGoals, revealGoals } from '../js/goals-screen.js';
import { goals } from '../js/store.js';
import { sync } from '../js/sync.js';
import { nextUndo } from '../js/undo.js';
import { assertEqual, test } from './harness.js';
import { element, handleFetch } from './setup.js';

const today = formatIsoDate(new Date());
let isOpen = false;

function openGoals() {
  goals.getEntries().forEach(({ timestamp }) => goals.remove(timestamp));
  if (!isOpen) {
    isOpen = true;
    element('goals-list').querySelector = () => element('goal-row');
    initGoals();
    onChange(renderGoals);
  }
  renderGoals();
}

const click = (id, dataset) => element(id).dispatch('click', { target: { closest: () => ({ dataset }) } });
const tapAdd = () => element('goals-add').dispatch('click', {});
const tapGoal = (name) => click('goals-list', { action: 'edit', id: idOf(name) });
const tapForm = (action, data = {}) => click('goal-form', { action, ...data });
const pickStatus = (status) => tapForm('status', { status });
const submit = () => element('goal-form').dispatch('submit', { preventDefault: () => {} });
const idOf = (name) => goals.getEntries().find(({ goal }) => goal === name).timestamp;
const isFormShown = () => !element('goal-form').hidden;
const saved = () => goals.getEntries().map((goal) => [goal.goal, goal.criteria ?? '', goal.status, goal['done date'] ?? ''].join('|'));

function type(id, text) {
  element(id).value = text;
  element(id).dispatch('input', {});
}

function addGoal(name, { target = '', status = 'started', done } = {}) {
  tapAdd();
  type('goal-name', name);
  type('goal-target', target);
  pickStatus(status);
  if (done !== undefined) element('goal-done').value = done;
  submit();
}

test('a goal can be added, and is shown in its status', () => {
  openGoals();
  assertEqual([element('goals-empty').hidden, isFormShown()], [false, false], 'empty');
  tapAdd();
  assertEqual([element('goals-title').textContent, element('goal-save').disabled, element('goal-delete').hidden, element('goals-list').hidden], ['New goal', true, true, true]);
  addGoal('  side split ', { target: ' no space left ' });
  assertEqual(saved(), ['side split|no space left|started|']);
  assertEqual([element('goals-title').textContent, isFormShown(), element('goals-started-count').textContent, element('goals-empty').hidden], ['Goals', false, 1, true]);
});

test('a goal without a name is not saved', () => {
  openGoals();
  addGoal('   ', { target: '5 m' });
  assertEqual([saved(), isFormShown(), element('goal-save').disabled], [[], true, true]);
  tapForm('cancel');
  assertEqual(isFormShown(), false);
});

test('changing the status moves a goal, and a done goal gets a date', () => {
  openGoals();
  addGoal('front lever');
  tapGoal('front lever');
  assertEqual([element('goals-title').textContent, element('goal-name').value, element('goal-done-field').hidden], ['Edit goal', 'front lever', true]);
  pickStatus('done');
  assertEqual([element('goal-done-field').hidden, element('goal-done').value], [false, today], 'today offered');
  submit();
  assertEqual(saved(), [`front lever||done|${today}`]);
  assertEqual([element('goals-done').open, element('goals-started').hidden], [true, true], 'its new group is unfolded');
  tapGoal('front lever');
  pickStatus('not started');
  submit();
  assertEqual(saved(), ['front lever||not started|'], 'date removed');
});

test('a done date is kept, and is never in the future or missing', () => {
  openGoals();
  addGoal('a', { status: 'done', done: '2025-01-31' });
  addGoal('b', { status: 'done', done: '2999-01-01' });
  addGoal('c', { status: 'done', done: '' });
  assertEqual(saved(), ['a||done|2025-01-31', `b||done|${today}`, `c||done|${today}`]);
  tapGoal('a');
  assertEqual(element('goal-done').value, '2025-01-31');
});

test('cancel leaves a goal as it was', () => {
  openGoals();
  addGoal('wheelie', { target: '50 m' });
  tapGoal('wheelie');
  type('goal-name', 'other');
  pickStatus('done');
  tapForm('cancel');
  assertEqual([saved(), isFormShown()], [['wheelie|50 m|started|'], false]);
});

test('deleting asks first and can be undone', () => {
  openGoals();
  addGoal('backflip');
  tapGoal('backflip');
  tapForm('delete');
  assertEqual([element('goal-form-actions').hidden, element('goal-delete-actions').hidden, saved().length], [true, false, 1], 'asked');
  tapForm('cancel-delete');
  assertEqual([element('goal-form-actions').hidden, saved().length], [false, 1], 'kept');
  tapForm('delete');
  tapForm('confirm-delete');
  assertEqual([saved(), isFormShown()], [[], false]);
  revealGoals(nextUndo());
  assertEqual(saved(), ['backflip||started|']);
});

test('undo closes an open form and restores the goal', () => {
  openGoals();
  addGoal('sleep', { target: '7 h' });
  tapGoal('sleep');
  type('goal-target', '8 h');
  submit();
  tapGoal('sleep');
  revealGoals(nextUndo());
  assertEqual([saved(), isFormShown()], [['sleep|7 h|started|'], false]);
});

test('a goal deleted elsewhere while it is edited is saved as a goal again', () => {
  openGoals();
  addGoal('handstand');
  tapGoal('handstand');
  goals.remove(idOf('handstand'));
  type('goal-target', '10 s');
  submit();
  assertEqual(saved(), ['handstand|10 s|started|']);
});

test('goals written by hand without a timestamp are kept by a sync', async () => {
  openGoals();
  const files = { 'data/goals.csv': 'goal,criteria,status,done date\nsquat,120 kg,done,2020-02-04\none arm pull up,"5x both hands, straight",paused,\nsleep,,started,' };
  handleFetch(async (url, { method = 'GET', body } = {}) => {
    const path = url.split('/contents/')[1];
    if (method === 'PUT') files[path] = atob(JSON.parse(body).content);
    return path in files ? { ok: true, status: 200, json: async () => ({ content: btoa(files[path]), sha: 'sha' }) } : { ok: false, status: 404 };
  });
  await sync();
  assertEqual(saved(), ['squat|120 kg|done|2020-02-04', 'one arm pull up|5x both hands, straight|paused|', 'sleep||started|']);
  assertEqual(new Set(goals.getEntries().map(({ timestamp }) => timestamp)).size, 3, 'each has its own id');
  files['data/goals.csv'] += ',front lever,,not started,\n';
  tapGoal('squat');
  tapForm('confirm-delete');
  await sync();
  assertEqual(saved().toSorted(), ['front lever||not started|', 'one arm pull up|5x both hands, straight|paused|', 'sleep||started|'], 'a later one too, and the deleted one stays deleted');
  assertEqual([files['data/goals.csv'].includes('squat'), files['data/goals.csv'].trim().split('\n').length], [false, 4], 'in the repo');
});
