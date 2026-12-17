import { escapeHtml } from '../utils.js';
import { icon, refreshIcons } from '../icons.js';
import { animateCountUp, countUpAttributes } from './count-up.js';

function summaryCardMarkup(card, containerKey) {
  const tone = card.tone || 'primary';
  const metaIcon = card.metaIcon ? icon(card.metaIcon) : '';
  const countAttrs = countUpAttributes({
    value: card.countTo,
    key: `${containerKey}:${card.countKey || card.label}`
  });
  const link = card.href
    ? `<a class="stat-card-link" href="${escapeHtml(card.href)}" aria-label="${escapeHtml(
        card.linkLabel || card.label
      )}"></a>`
    : '';

  return `
    <article class="glass-card stat-card stat-tone-${escapeHtml(tone)}">
      <div class="stat-top">
        <span class="stat-label">${escapeHtml(card.label)}</span>
        <span class="stat-icon">${icon(card.iconName || 'wallet')}</span>
      </div>
      <strong class="stat-value"${countAttrs}>${escapeHtml(card.value)}</strong>
      ${
        card.meta
          ? `<p class="stat-meta">${metaIcon}<span>${escapeHtml(card.meta)}</span></p>`
          : ''
      }
      ${link}
    </article>
  `;
}

export function renderSummaryCards(container, cards) {
  if (!container) {
    return;
  }

  const containerKey = container.id || 'summary';

  container.innerHTML = cards
    .map((card) => summaryCardMarkup(card, containerKey))
    .join('');
  refreshIcons();
  animateCountUp(container);
}

export function summaryLoading(container, count = 4) {
  if (!container) {
    return;
  }

  container.innerHTML = Array.from(
    { length: count },
    () => `
      <div class="glass-card stat-card" aria-hidden="true">
        <div class="stat-top">
          <span class="skeleton skeleton-text" style="--skeleton-width: 48%"></span>
          <span class="skeleton skeleton-circle"></span>
        </div>
        <span class="skeleton skeleton-title" style="--skeleton-title-width: 72%; --skeleton-title-height: 22px; --skeleton-title-margin-top: 0"></span>
        <span class="skeleton skeleton-text" style="--skeleton-width: 62%"></span>
      </div>
    `
  ).join('');
}
