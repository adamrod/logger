export const RPE_VALUES = [6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10];
const NO_RPE = '';
const NO_RPE_TEXT = '–';

const button = document.getElementById('rpe-button');
const valueEl = document.getElementById('rpe-value');
const menu = document.getElementById('rpe-menu');

let current = NO_RPE;
let isOpen = false;

export const parseRpe = (text) => (text === NO_RPE ? NO_RPE : Number(text));

export const rpeActions = (onPick) => ({
  'rpe-toggle': () => {
    isOpen = !isOpen;
    render();
  },
  rpe: ({ rpe }) => {
    isOpen = false;
    onPick(parseRpe(rpe));
  },
});

export function initRpePicker() {
  document.addEventListener('click', (event) => {
    const path = event.composedPath();
    if (isOpen && !path.includes(button) && !path.includes(menu)) {
      isOpen = false;
      render();
    }
  });
}

export function renderRpePicker(rpe) {
  current = rpe;
  render();
}

function render() {
  const isEmpty = current === NO_RPE;
  valueEl.textContent = isEmpty ? NO_RPE_TEXT : String(current);
  button.classList.toggle('is-empty', isEmpty);
  button.setAttribute('aria-label', isEmpty ? 'RPE, none' : `RPE ${current}`);
  button.setAttribute('aria-expanded', isOpen);
  menu.hidden = !isOpen;
  menu.innerHTML = [NO_RPE, ...RPE_VALUES].map(optionHtml).join('');
}

function optionHtml(rpe) {
  const isNone = rpe === NO_RPE;
  return `<button type="button" class="rpe-option" data-action="rpe" data-rpe="${rpe}" aria-pressed="${rpe === current}"${
    isNone ? ' aria-label="No RPE"' : ''}>${isNone ? NO_RPE_TEXT : rpe}</button>`;
}
