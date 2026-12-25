import { enterGoals, renderGoals } from '../js/goals-screen.js';
import { assertEqual, test } from './harness.js';
import { element, handleFetch } from './setup.js';

const FILES = {
  'data/goals.csv': 'goal,criteria,status,done date\nsleep <7>,,started,\nwheelie,50 m,paused,\nsquat,120 kg,done,2020-02-04\n',
  'data/tindeq.csv': 'timestamp,test,hand,weight\n2025-11-22T18:59:52.000Z,Pull,Left,55.0\n2026-10-22T14:56:16.000Z,Pull,Left,56.5\n',
};
const GITHUB = {
  works: async (url) => ({ ok: true, status: 200, json: async () => ({ content: btoa(FILES[url.split('/contents/')[1]]), sha: 'sha' }) }),
  isMissing: async () => ({ ok: false, status: 404 }),
  fails: async () => { throw new TypeError('offline'); },
};

async function openGoals(github) {
  handleFetch(GITHUB[github]);
  await enterGoals();
  renderGoals();
}

const counts = () => ['started', 'paused', 'not-started', 'done'].map((status) => element(`goals-${status}-count`).textContent).join();

test('goals that never loaded say so', async () => {
  await openGoals('fails');
  assertEqual([element('goals-status').textContent, element('goals-empty').hidden, counts()], ['Sync failed', false, '0,0,0,0']);
});

test('goals and strength tests are read from the repo', async () => {
  await openGoals('works');
  assertEqual([element('goals-status').textContent, element('goals-empty').hidden, counts()], ['', true, '1,1,0,1']);
  assertEqual(element('goals-started-list').innerHTML.includes('Sleep &lt;7&gt;'), true, 'escaped');
  assertEqual(element('goals-done-list').innerHTML.includes('4 Feb 2020'), true, 'done date');
  assertEqual(element('goals-tests').innerHTML.includes('+1.5'), true, 'change');
});

test('goals stay on screen when a later load fails', async () => {
  await openGoals('fails');
  assertEqual([element('goals-status').textContent, counts()], ['Sync failed', '1,1,0,1']);
  await openGoals('isMissing');
  assertEqual(counts(), '1,1,0,1');
});
