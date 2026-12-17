// FINORA — COUNT-UP MOTION
// Animasi angka saldo dari nilai sebelumnya ke nilai baru memakai satu loop
// requestAnimationFrame. Nilai final tetap dirender di markup agar aman tanpa
// animasi (prefers-reduced-motion) dan tetap terbaca pembaca layar.

import { escapeHtml, formatCurrency } from '../utils.js';

const DURATION = 760;
const STAGGER = 55;
const MAX_STAGGER_STEPS = 4;
const numberFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 2
});

const FORMATTERS = {
  currency: (value) => formatCurrency(value),
  number: (value) => numberFormatter.format(value)
};

const previousValues = new Map();
const handledElements = new WeakSet();
const pending = [];
const active = [];
let rafId = 0;

function prefersReducedMotion() {
  return Boolean(
    globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );
}

function routeIsLoading() {
  return (
    typeof document !== 'undefined' &&
    document.documentElement.classList.contains('is-route-loading')
  );
}

export function countUpAttributes({ value, format = 'currency', key = '' }) {
  if (value === null || value === undefined || value === '') {
    return '';
  }

  const numeric = Number(value);

  if (!Number.isFinite(numeric)) {
    return '';
  }

  const attrs = [
    `data-count-to="${numeric}"`,
    `data-count-format="${escapeHtml(format)}"`
  ];

  if (key) {
    attrs.push(`data-count-key="${escapeHtml(key)}"`);
  }

  return ` ${attrs.join(' ')}`;
}

function parseCounter(element) {
  const raw = element.dataset.countTo;

  if (raw === undefined || raw === '') {
    return null;
  }

  const to = Number(raw);

  if (!Number.isFinite(to)) {
    return null;
  }

  const formatName = element.dataset.countFormat || 'currency';
  const formatter = FORMATTERS[formatName] || FORMATTERS.currency;
  const key = element.dataset.countKey || '';
  const previous = key ? previousValues.get(key) : undefined;
  const from = Number.isFinite(previous) ? previous : 0;

  return {
    element,
    to,
    from,
    formatter,
    key,
    finalText: formatter(to),
    hasFraction: Math.abs(to - Math.round(to)) > 1e-9
  };
}

function formatFrame(value, hasFraction) {
  if (!hasFraction) {
    return Math.round(value);
  }

  return Math.round(value * 100) / 100;
}

function finishEntry(entry) {
  if (entry.done) {
    return;
  }

  entry.done = true;

  if (entry.element?.isConnected) {
    entry.element.textContent = entry.finalText;
  }
}

function startEntry(entry) {
  const visual = document.createElement('span');
  visual.className = 'count-up-value';
  visual.setAttribute('aria-hidden', 'true');
  visual.textContent = entry.formatter(
    formatFrame(entry.from, entry.hasFraction)
  );

  const accessible = document.createElement('span');
  accessible.className = 'sr-only';
  accessible.textContent = entry.finalText;

  entry.element.textContent = '';
  entry.element.append(visual, accessible);
  entry.visual = visual;
}

function tick(now) {
  rafId = 0;

  if (prefersReducedMotion() || document.hidden) {
    const remaining = active.splice(0);
    remaining.forEach(finishEntry);
    return;
  }

  for (let index = active.length - 1; index >= 0; index -= 1) {
    const entry = active[index];

    if (!entry.element.isConnected) {
      active.splice(index, 1);
      continue;
    }

    if (now < entry.startAt) {
      continue;
    }

    const progress = Math.min(1, (now - entry.startAt) / DURATION);

    if (progress >= 1) {
      finishEntry(entry);
      active.splice(index, 1);
      continue;
    }

    const eased = 1 - Math.pow(1 - progress, 3);
    const value = entry.from + (entry.to - entry.from) * eased;
    entry.visual.textContent = entry.formatter(
      formatFrame(value, entry.hasFraction)
    );
  }

  if (active.length) {
    ensureLoop();
  }
}

function ensureLoop() {
  if (rafId || !active.length) {
    return;
  }

  rafId = requestAnimationFrame(tick);
}

function flushPending() {
  if (!pending.length || routeIsLoading()) {
    return;
  }

  const batch = pending.splice(0);
  const now = performance.now();

  for (const entry of batch) {
    if (!entry.element.isConnected) {
      continue;
    }

    if (prefersReducedMotion() || document.hidden) {
      finishEntry(entry);
      continue;
    }

    startEntry(entry);
    entry.startAt = now + entry.delay;
    active.push(entry);
  }

  ensureLoop();
}

export function animateCountUp(root) {
  if (!root || typeof document === 'undefined') {
    return;
  }

  const elements = [];

  if (root.matches?.('[data-count-to]')) {
    elements.push(root);
  }

  elements.push(...root.querySelectorAll('[data-count-to]'));

  if (!elements.length) {
    return;
  }

  let order = 0;

  for (const element of elements) {
    if (handledElements.has(element)) {
      continue;
    }

    handledElements.add(element);
    const entry = parseCounter(element);

    if (!entry) {
      continue;
    }

    if (entry.key) {
      previousValues.set(entry.key, entry.to);
    }

    if (
      prefersReducedMotion() ||
      entry.from === entry.to ||
      !Number.isFinite(entry.from)
    ) {
      if (element.textContent !== entry.finalText) {
        element.textContent = entry.finalText;
      }
      continue;
    }

    entry.delay = Math.min(order, MAX_STAGGER_STEPS) * STAGGER;
    order += 1;
    pending.push(entry);
  }

  if (pending.length && !routeIsLoading()) {
    flushPending();
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('finora:route-idle', flushPending);
}

if (typeof globalThis.matchMedia === 'function') {
  const motionQuery = globalThis.matchMedia('(prefers-reduced-motion: reduce)');

  motionQuery.addEventListener?.('change', (event) => {
    if (!event.matches) {
      return;
    }

    pending.splice(0).forEach(finishEntry);
    active.splice(0).forEach(finishEntry);

    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  });
}
