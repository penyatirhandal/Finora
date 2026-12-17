// FINORA — SMOOTH SCROLL
// Inersia gulir roda mouse/trackpad agar perpindahan halaman terasa mengalir.
// Perangkat sentuh tetap memakai momentum bawaan sistem, dan pengguna dengan
// prefers-reduced-motion tidak dipaksa mengikuti animasi ini.

const SMOOTHING_TAU = 95;
const SETTLE_EPSILON = 0.45;
const EXTERNAL_SCROLL_EPSILON = 2.5;
const MAX_WHEEL_STEP = 320;
const SCROLL_KEYS = new Set([
  'ArrowDown',
  'ArrowUp',
  'PageDown',
  'PageUp',
  'Home',
  'End',
  ' '
]);
const NATIVE_SCROLL_SELECTOR =
  'textarea, select, input, [contenteditable="true"], [data-smooth-scroll="off"]';

let initialized = false;
let rafId = 0;
let target = 0;
let current = 0;
let lastFrameTime = 0;
let lastAppliedY = 0;
let motionQuery = null;

function prefersReducedMotion() {
  return Boolean(motionQuery?.matches);
}

function getScroller() {
  return document.scrollingElement || document.documentElement;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function normalizeDelta(event) {
  let delta = Number(event.deltaY) || 0;

  if (event.deltaMode === 1) {
    delta *= 16;
  } else if (event.deltaMode === 2) {
    delta *= globalThis.innerHeight * 0.9;
  }

  return clamp(delta, -MAX_WHEEL_STEP, MAX_WHEEL_STEP);
}

function hasNestedScrollable(targetNode) {
  if (!(targetNode instanceof Element)) {
    return false;
  }

  if (targetNode.closest(NATIVE_SCROLL_SELECTOR)) {
    return true;
  }

  let node = targetNode;

  while (node && node !== document.body && node !== document.documentElement) {
    if (node.scrollHeight > node.clientHeight + 1) {
      const overflowY = getComputedStyle(node).overflowY;

      if (
        overflowY === 'auto' ||
        overflowY === 'scroll' ||
        overflowY === 'overlay'
      ) {
        return true;
      }
    }

    node = node.parentElement;
  }

  return false;
}

function stopLoop() {
  if (rafId) {
    globalThis.cancelAnimationFrame(rafId);
    rafId = 0;
  }

  document.documentElement.classList.remove('is-smooth-scrolling');
  lastAppliedY = globalThis.scrollY;
}

function step(now) {
  rafId = 0;

  const scroller = getScroller();
  const maxScroll = Math.max(
    0,
    scroller.scrollHeight - globalThis.innerHeight
  );
  const actualY = globalThis.scrollY;

  // Pengguna menggulir lewat keyboard, scrollbar, atau sentuhan: lepaskan
  // kendali agar gulir native tidak dilawan oleh animasi inersia.
  if (Math.abs(actualY - lastAppliedY) > EXTERNAL_SCROLL_EPSILON) {
    stopLoop();
    return;
  }

  target = clamp(target, 0, maxScroll);
  current = clamp(current, 0, maxScroll);

  const dt = Math.min(Math.max(now - lastFrameTime, 1), 50);
  const easing = 1 - Math.exp(-dt / SMOOTHING_TAU);
  current += (target - current) * easing;

  if (Math.abs(target - current) <= SETTLE_EPSILON) {
    current = target;
    globalThis.scrollTo(0, current);
    lastAppliedY = globalThis.scrollY;
    stopLoop();
    return;
  }

  globalThis.scrollTo(0, current);
  lastAppliedY = globalThis.scrollY;
  lastFrameTime = now;
  rafId = globalThis.requestAnimationFrame(step);
}

function startLoop() {
  if (rafId) {
    return;
  }

  lastFrameTime = performance.now();
  document.documentElement.classList.add('is-smooth-scrolling');
  rafId = globalThis.requestAnimationFrame(step);
}

function handleWheel(event) {
  if (
    event.defaultPrevented ||
    event.cancelable === false ||
    event.ctrlKey ||
    event.metaKey ||
    prefersReducedMotion()
  ) {
    return;
  }

  if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
    return;
  }

  const delta = normalizeDelta(event);

  if (!delta) {
    return;
  }

  if (
    document.body.classList.contains('modal-open') ||
    document.documentElement.classList.contains('is-route-loading') ||
    hasNestedScrollable(event.target)
  ) {
    return;
  }

  const scroller = getScroller();
  const maxScroll = scroller.scrollHeight - globalThis.innerHeight;

  if (maxScroll <= 0) {
    return;
  }

  event.preventDefault();

  const actualY = globalThis.scrollY;

  if (!rafId) {
    target = actualY;
    current = actualY;
    lastAppliedY = actualY;
  } else if (Math.abs(actualY - lastAppliedY) > EXTERNAL_SCROLL_EPSILON) {
    target = actualY;
    current = actualY;
    lastAppliedY = actualY;
  }

  target = clamp(target + delta, 0, maxScroll);
  startLoop();
}

function handleKeydown(event) {
  if (SCROLL_KEYS.has(event.key)) {
    stopLoop();
  }
}

function handleInterrupt() {
  stopLoop();
}

function handleVisibilityChange() {
  if (document.hidden) {
    stopLoop();
  }
}

export function initSmoothScroll() {
  if (
    initialized ||
    typeof window === 'undefined' ||
    typeof document === 'undefined'
  ) {
    return;
  }

  initialized = true;
  motionQuery = globalThis.matchMedia?.(
    '(prefers-reduced-motion: reduce)'
  ) || null;

  // Sentuhan sudah memiliki momentum native yang paling mulus di perangkat.
  if (
    prefersReducedMotion() ||
    globalThis.matchMedia?.('(hover: none) and (pointer: coarse)').matches
  ) {
    return;
  }

  globalThis.addEventListener('wheel', handleWheel, { passive: false });
  globalThis.addEventListener('keydown', handleKeydown, { passive: true });
  globalThis.addEventListener('pointerdown', handleInterrupt, {
    passive: true
  });
  globalThis.addEventListener('touchstart', handleInterrupt, {
    passive: true
  });
  globalThis.addEventListener('pagehide', stopLoop);
  document.addEventListener('visibilitychange', handleVisibilityChange);
  motionQuery?.addEventListener?.('change', (event) => {
    if (event.matches) {
      stopLoop();
    }
  });
}
