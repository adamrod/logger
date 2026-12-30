import { escapeHtml } from './format.js';
import { ADD_ICON, CHECK_ICON, CHEVRON_ICON, SKIP_ICON } from './icons.js';
import { doseOf } from './plan.js';

const MARK_ICONS = { done: CHECK_ICON, skipped: SKIP_ICON };

export const markBoxHtml = (status, progress) => `<span class="plan-mark-box">${status === 'partial' ? progress : MARK_ICONS[status] ?? ''}</span>`;

export function dayHtml(sessions, { open = sessions.map((_, index) => index) } = {}) {
  if (!sessions.length) return '<p class="empty">Nothing planned</p>';
  const canCollapse = sessions.length > 1;
  return sessions.map((session, index) => sessionHtml(session, index, { isOpen: !canCollapse || open.includes(index), canCollapse })).join('');
}

function sessionHtml({ name, details, lines }, index, { isOpen, canCollapse }) {
  const title = `<span>${escapeHtml(name)}</span>${details ? `<span class="plan-details">${escapeHtml(details)}</span>` : ''}`;
  const isToggle = canCollapse && name && lines.length;
  const head = isToggle
    ? `<button type="button" class="plan-session-name" data-action="session" data-index="${index}" aria-expanded="${isOpen}">${title}${CHEVRON_ICON}</button>`
    : `<span class="plan-session-name">${title}</span>`;
  const body = (isOpen || !name) && lines.length
    ? `<div class="plan-session-body">${lines.map(lineHtml).join('')}</div>`
    : '';
  return `<section class="plan-session">${name ? `<h3>${head}</h3>` : ''}${body}</section>`;
}

function lineHtml(line) {
  if (line.kind === 'phase') return `<h4 class="label plan-phase">${escapeHtml(line.text)}</h4>`;
  if (line.kind === 'text') return `<p class="plan-note">${escapeHtml(line.text)}</p>`;
  return `<div class="${itemClass(line)}">${line.mark ? markHtml(line.mark) : ''}${line.exercise ? plannedHtml(line) : `<p>${itemTextHtml(line)}</p>`}</div>`;
}

const placeAttributes = (place) => ['day', 'training', 'phase', 'item'].map((key) => `data-${key}="${escapeHtml(place[key])}"`).join(' ');

function markHtml({ day, training, phase, item, status, logged, planned }) {
  const progress = `${logged}/${planned}`;
  const state = status === 'partial' ? `${progress} sets` : status;
  return `<button type="button" class="plan-mark is-${status}" data-action="mark" ${placeAttributes({ day, training, phase, item })} data-status="${status}" aria-label="${escapeHtml(item)}: ${state}">
    ${markBoxHtml(status, progress)}
  </button>`;
}

function plannedHtml(line) {
  const { exercise, variant, isNew, mark } = line;
  return `<button type="button" class="plan-planned" data-action="log-planned"
    data-exercise="${escapeHtml(exercise)}" data-variant="${escapeHtml(variant)}" data-dose="${escapeHtml(doseOf(line))}"${mark ? ` ${placeAttributes(mark)}` : ''}>
    <span>${itemTextHtml(line)}${isNew ? '<span class="visually-hidden">, add to Sets</span>' : ''}</span>${isNew ? ADD_ICON : CHEVRON_ICON}
  </button>`;
}

function itemClass({ isNested, isIndented, mark }) {
  const isSettled = mark?.status === 'done' || mark?.status === 'skipped';
  return ['plan-item', isNested && 'is-nested', isIndented && 'is-indented', isSettled && 'is-settled'].filter(Boolean).join(' ');
}

const itemTextHtml = ({ what, text }) => (what ? `${escapeHtml(what)} <span class="plan-dose">${escapeHtml(text)}</span>` : escapeHtml(text));
