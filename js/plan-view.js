import { escapeHtml } from './format.js';
import { ADD_ICON, CHECK_ICON, CHEVRON_ICON } from './icons.js';
import { doseOf } from './plan.js';

const MARKS = {
  done: { icon: CHECK_ICON, hint: ', done' },
  add: { icon: ADD_ICON, hint: ', add to Sets' },
  open: { icon: CHEVRON_ICON, hint: '' },
};

export function dayHtml(sessions, { open = sessions.map((_, index) => index), isDone = () => false } = {}) {
  if (!sessions.length) return '<p class="empty">Nothing planned</p>';
  const canCollapse = sessions.length > 1;
  return sessions.map((session, index) => sessionHtml(session, index, {
    isOpen: !canCollapse || open.includes(index), canCollapse, isDone,
  })).join('');
}

function sessionHtml({ name, details, lines }, index, { isOpen, canCollapse, isDone }) {
  const title = `<span>${escapeHtml(name)}</span>${details ? `<span class="plan-details">${escapeHtml(details)}</span>` : ''}`;
  const isToggle = canCollapse && name && lines.length;
  const head = isToggle
    ? `<button type="button" class="plan-session-name" data-action="session" data-index="${index}" aria-expanded="${isOpen}">${title}${CHEVRON_ICON}</button>`
    : `<span class="plan-session-name">${title}</span>`;
  const body = (isOpen || !name) && lines.length
    ? `<div class="plan-session-body">${lines.map((line) => lineHtml(line, isDone)).join('')}</div>`
    : '';
  return `<section class="plan-session">${name ? `<h3>${head}</h3>` : ''}${body}</section>`;
}

function lineHtml(line, isDone) {
  if (line.kind === 'phase') return `<h4 class="label plan-phase">${escapeHtml(line.text)}</h4>`;
  if (line.kind === 'text') return `<p class="plan-note">${escapeHtml(line.text)}</p>`;
  return line.exercise ? plannedHtml(line, isDone(line)) : `<p class="${itemClass(line)}">${itemTextHtml(line)}</p>`;
}

function plannedHtml(line, isDone) {
  const { exercise, variant, isNew } = line;
  const { icon, hint } = MARKS[(isDone && 'done') || (isNew && 'add') || 'open'];
  return `<button type="button" class="${itemClass(line)} plan-planned${isDone ? ' is-done' : ''}" data-action="log-planned"
    data-exercise="${escapeHtml(exercise)}" data-variant="${escapeHtml(variant)}" data-dose="${escapeHtml(doseOf(line))}">
    <span>${itemTextHtml(line)}<span class="visually-hidden">${hint}</span></span>${icon}
  </button>`;
}

const itemClass = ({ isNested }) => `plan-item${isNested ? ' is-nested' : ''}`;

const itemTextHtml = ({ what, text }) => (what ? `${escapeHtml(what)} <span class="plan-dose">${escapeHtml(text)}</span>` : escapeHtml(text));
