// Reusable TV-screen building blocks.
import { avatarSvg } from './avatars.js';
import { esc, timerHtml } from './util.js';

export const gamePill = (def, extra = '') =>
  `<span class="pill h-gamepill" style="background:${def.color}">${esc(def.name)}${extra ? ` · ${esc(extra)}` : ''}</span>`;

export const hostTimer = (ms, size = 120) => (ms == null ? '' : `<div class="h-timer">${timerHtml(ms, size)}</div>`);

// Avatars of everyone who still owes an answer (dim) vs. is done (check).
export function doneRow(players, isDone, size = 96) {
  return `<div class="done-row">${players
    .map((p) => `<div class="done-av ${isDone(p.id) ? 'ok' : 'wait'}" title="${esc(p.name)}">${avatarSvg(p.avatar, size, isDone(p.id) ? 'bob' : '')}</div>`)
    .join('')}</div>`;
}

export const nameTag = (p, big = false) => (p ? `<span class="tag ${big ? 'big' : ''}">${esc(p.name)}</span>` : '');

export const byline = (p, size = 64) =>
  p ? `<span class="byline">${avatarSvg(p.avatar, size)}<span>${esc(p.name)}</span></span>` : '';
