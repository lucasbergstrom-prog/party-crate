// Reusable phone screens so every game looks and behaves the same way.
import { avatarSvg } from './avatars.js';
import { esc, timerHtml } from './util.js';

export function head(ctx, t) {
  return `<div class="ph-head">
    <span class="pill" style="background:${ctx.game.color}">${esc(ctx.game.name)}</span>
    ${t != null ? timerHtml(t, 46) : ''}
  </div>`;
}

export function waitView(el, ctx, { title, sub = '', mood = 'bob', t = null }) {
  el.innerHTML = `${head(ctx, t)}
    <div class="ph-center">
      <div class="pop">${avatarSvg(ctx.me.avatar, 150, mood)}</div>
      <div class="d ph-title rise">${esc(title)}</div>
      ${sub ? `<div class="ph-sub rise d1">${esc(sub)}</div>` : ''}
    </div>`;
}

// fields: [{ label, ph, max, multiline, optional }]
export function textForm(el, ctx, { t, title, promptHtml = '', fields, button = 'Send it', onSubmit, afterTitle = 'Locked in', afterSub = 'Watch the big screen' }) {
  el.innerHTML = `${head(ctx, t)}
    <div class="ph-body">
      ${title ? `<div class="lbl">${esc(title)}</div>` : ''}
      ${promptHtml ? `<div class="sticker ph-prompt rise">${promptHtml}</div>` : ''}
      ${fields.map((f, i) => `
        <label class="ph-field">
          ${f.label ? `<span class="lbl">${esc(f.label)}</span>` : ''}
          ${f.multiline
            ? `<textarea class="field" maxlength="${f.max || 80}" placeholder="${esc(f.ph || '')}" data-i="${i}"></textarea>`
            : `<input class="field" maxlength="${f.max || 60}" placeholder="${esc(f.ph || '')}" data-i="${i}" autocomplete="off" enterkeyhint="next">`}
        </label>`).join('')}
      <div class="err" role="alert"></div>
      <button class="btn ph-cta">${esc(button)}</button>
    </div>`;
  const inputs = [...el.querySelectorAll('[data-i]')];
  const err = el.querySelector('.err');
  inputs.forEach((inp, i) => {
    inp.addEventListener('input', () => (err.textContent = ''));
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && inp.tagName === 'INPUT') { e.preventDefault(); (inputs[i + 1] || el.querySelector('.ph-cta')).focus(); }
    });
  });
  el.querySelector('.ph-cta').onclick = () => {
    const vals = inputs.map((x) => x.value.trim());
    const missing = vals.findIndex((v, i) => !v && !fields[i].optional);
    if (missing >= 0) { err.textContent = 'Fill this in first'; inputs[missing].focus(); return; }
    onSubmit(vals);
    waitView(el, ctx, { title: afterTitle, sub: afterSub, mood: 'cheer' });
  };
  setTimeout(() => inputs[0]?.focus(), 60);
}

// options: [{ id, html, disabled }]
export function choiceView(el, ctx, { t, title, promptHtml = '', options, onPick, afterTitle = 'Vote locked', afterSub = 'Fingers crossed' }) {
  el.innerHTML = `${head(ctx, t)}
    <div class="ph-body">
      <div class="lbl">${esc(title)}</div>
      ${promptHtml ? `<div class="sticker ph-prompt">${promptHtml}</div>` : ''}
      <div class="ph-choices">
        ${options.map((o, i) => `<button class="ph-choice rise d${Math.min(i + 1, 8)}" data-id="${esc(o.id)}" ${o.disabled ? 'disabled' : ''}>${o.html}</button>`).join('')}
      </div>
    </div>`;
  el.querySelectorAll('.ph-choice').forEach((b) => {
    b.onclick = () => {
      if (b.disabled) return;
      onPick(b.dataset.id);
      waitView(el, ctx, { title: afterTitle, sub: afterSub, mood: 'cheer' });
    };
  });
}
