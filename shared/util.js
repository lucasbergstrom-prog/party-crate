export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
export const sample = (arr, n) => shuffle(arr).slice(0, n);
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const cleanText = (s, max = 80) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

// Deadline-based timers: any element with data-deadline="<epoch ms>" counts down by itself.
export function timerHtml(ms, size = 56) {
  if (ms == null) return '';
  const end = Date.now() + ms;
  return `<span class="timer" data-deadline="${end}" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.45)}px">${Math.ceil(ms / 1000)}</span>`;
}

const tickHooks = [];
export const onLowTick = (f) => tickHooks.push(f);
let lastLow = -1;
setInterval(() => {
  const now = Date.now();
  let lowest = Infinity;
  for (const el of document.querySelectorAll('[data-deadline]')) {
    const s = Math.max(0, Math.ceil((+el.dataset.deadline - now) / 1000));
    if (el.textContent !== String(s)) el.textContent = s;
    el.classList.toggle('low', s <= 5);
    lowest = Math.min(lowest, s);
  }
  if (lowest <= 5 && lowest > 0 && lowest !== lastLow) tickHooks.forEach((f) => f(lowest));
  lastLow = lowest;
}, 200);

// Shrink text inside el until it fits its box.
export function fitText(el, min = 14) {
  if (!el) return;
  let size = parseFloat(getComputedStyle(el).fontSize);
  let guard = 40;
  // tight line-heights let glyphs poke a few px out of the box; only shrink on real overflow
  const over = () => el.scrollHeight > el.clientHeight + size * 0.25 || el.scrollWidth > el.clientWidth + 2;
  while (over() && size > min && guard--) {
    size -= 2;
    el.style.fontSize = size + 'px';
  }
}
export const fitAll = (root) => root.querySelectorAll('[data-fit]').forEach((el) => fitText(el, +el.dataset.fit || 14));

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
