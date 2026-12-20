import { highlight } from '../js/highlight.js';
import { assertEqual, test } from './harness.js';

function fakeLine() {
  const classes = new Set();
  const listeners = {};
  return {
    classes,
    classList: { add: (name) => classes.add(name), remove: (name) => classes.delete(name) },
    addEventListener: (type, listener) => { listeners[type] = listener; },
    fire: (type) => listeners[type](),
  };
}

test('a highlight clears when its flash ends', () => {
  const line = fakeLine();
  highlight(line);
  assertEqual(line.classes.has('is-changed'), true, 'flashing');
  line.fire('animationend');
  assertEqual(line.classes.has('is-changed'), false, 'cleared');
});

test('a highlight clears when its flash is cut short by leaving the screen', () => {
  const line = fakeLine();
  highlight(line);
  line.fire('animationcancel');
  assertEqual(line.classes.has('is-changed'), false);
});
