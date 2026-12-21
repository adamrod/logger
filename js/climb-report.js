import { isTop } from './climbing.js';
import { escapeHtml } from './format.js';

const PYRAMID_PARTS = ['is-flashed', 'is-sent', 'is-open'];

const percent = (part, whole) => `${Math.round((part / whole) * 100)}%`;

export const sectionHtml = (title, content, legend = '') => (content ? `
  <section class="analysis-section">
    <div class="section-head"><h2 class="label">${escapeHtml(title)}</h2>${legend}</div>
    ${content}
  </section>` : '');

export function statTilesHtml(tiles) {
  const tileHtml = ([label, value, detail = '']) => `
    <div class="stat">
      <span class="stat-value">${escapeHtml(value ?? '—')}${detail ? ` <span class="stat-detail">${escapeHtml(detail)}</span>` : ''}</span>
      <span class="stat-label">${escapeHtml(label)}</span>
    </div>`;
  return `<div class="stats">${tiles.map(tileHtml).join('')}</div>`;
}

export const topsDetail = (tops, attempts) => (attempts ? percent(tops, attempts) : '');

export const flashRateText = (rate) => (rate === null ? null : percent(rate, 1));

export const DOTS_LEGEND = '<span class="legend"><span class="dot is-top"></span>top<span class="dot"></span>attempt</span>';

export const PYRAMID_LEGEND = `<span class="legend">${['flash', 'sent', 'not yet']
  .map((label, i) => `<span class="pyramid-key ${PYRAMID_PARTS[i]}"></span>${label}`).join('')}</span>`;

const dotsHtml = (attempts) => `<span class="dots">${attempts.map((attempt) => `<span class="dot${isTop(attempt) ? ' is-top' : ''}"></span>`).join('')}</span>`;

export function attemptRowsHtml(byGrade) {
  const rowHtml = ({ grade, attempts }) => `
    <li class="grade-row">
      <span class="climb-grade">${escapeHtml(grade)}</span>${dotsHtml(attempts)}
      <span class="grade-count">${attempts.filter(isTop).length}/${attempts.length}</span>
    </li>`;
  return byGrade.length ? `<ul class="grade-rows">${byGrade.map(rowHtml).join('')}</ul>` : '';
}

export function pyramidHtml(pyramid) {
  const widest = Math.max(...pyramid.map(({ total }) => total));
  const partHtml = (count, i) => (count ? `<span class="pyramid-part ${PYRAMID_PARTS[i]}" style="flex-grow: ${count}"></span>` : '');
  const rowHtml = ({ grade, flashed, sent, total }) => `
    <li class="pyramid-row${total ? '' : ' is-empty'}">
      <span class="pyramid-grade">${escapeHtml(grade)}</span>
      <span class="pyramid-bar" role="img" aria-label="${flashed} flashed, ${sent - flashed} sent later, ${total - sent} not yet"
        style="width: ${percent(total, widest)}">${[flashed, sent - flashed, total - sent].map(partHtml).join('')}</span>
      <span class="grade-count">${total ? `${sent} of ${total}` : '—'}</span>
    </li>`;
  return pyramid.length ? `<ul class="pyramid">${pyramid.map(rowHtml).join('')}</ul>` : '';
}

export function tagBarsHtml(counts) {
  const rowHtml = ({ tag, sent, total }) => `
    <li class="tag-bar">
      <span class="tag-name">${escapeHtml(tag)}</span>
      <span class="tag-track"><span class="tag-fill" style="width: ${percent(sent, total)}"></span></span>
      <span class="grade-count">${sent} of ${total}</span>
    </li>`;
  return counts.length ? `<ul class="tag-bars">${counts.map(rowHtml).join('')}</ul>` : '';
}
