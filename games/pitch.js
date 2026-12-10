// PITCH PANIC: mash two random words into a product, draw its logo, pitch it out loud, then invest.
import { THINGS, TWISTS } from '../content/words.js';
import { avatarSvg } from '../shared/avatars.js';
import { esc, sample, shuffle, cleanText } from '../shared/util.js';
import { gamePill, hostTimer, doneRow } from '../shared/hostkit.js';
import { head, waitView } from '../shared/phonekit.js';
import { createPad, safeImg } from '../shared/canvas.js';

const MAKE_MS = 150000;
const PITCH_MS = 40000;
const INVEST_MS = 50000;
const RESULT_MS = 12000;
const BUDGET = 1000;
const STEP = 100;

const css = `<style>
.pp-card { position:absolute; left:310px; right:310px; top:150px; transform:rotate(-1deg); display:flex; gap:50px; align-items:center; padding:40px 50px; }
.pp-logo { width:420px; height:420px; border:5px solid var(--ink); border-radius:24px; background:#fff; flex:none; object-fit:contain; }
.pp-name { font-size:92px; line-height:1; }
.pp-slogan { font-size:42px; font-weight:900; font-style:italic; margin-top:18px; line-height:1.2; }
.pp-words { display:flex; gap:10px; margin-top:24px; }
.pp-words span { background:var(--amber); border:3px solid var(--ink); border-radius:10px; padding:4px 14px; font:400 28px var(--display); }
.pp-maker { position:absolute; left:0; right:0; bottom:70px; display:flex; align-items:center; justify-content:center; gap:22px; font-size:44px; }
.pp-grid { position:absolute; left:110px; right:110px; top:210px; display:flex; flex-wrap:wrap; gap:26px; justify-content:center; }
.pp-mini { width:380px; background:var(--cream); color:var(--ink); border:4px solid var(--ink); border-radius:20px; box-shadow:0 6px 0 var(--ink); padding:14px; display:flex; flex-direction:column; gap:8px; }
.pp-mini img { width:100%; aspect-ratio:1.6; object-fit:contain; background:#fff; border:3px solid var(--ink); border-radius:12px; }
.pp-mini .n { font:400 32px var(--display); line-height:1.05; }
.pp-mini .by { display:flex; align-items:center; gap:8px; font-weight:900; font-size:20px; }
.pp-bars { position:absolute; left:160px; right:160px; top:220px; display:flex; flex-direction:column; gap:18px; }
.pp-bar { display:flex; align-items:center; gap:18px; }
.pp-bar img { width:90px; height:90px; border:3px solid var(--ink); border-radius:12px; background:#fff; }
.pp-bar .lab { width:420px; font:400 34px var(--display); line-height:1.05; }
.pp-bar .lab small { display:block; font:900 20px var(--body); color:var(--soft); }
.pp-track { flex:1; height:64px; background:var(--ink); border-radius:14px; overflow:hidden; border:4px solid var(--ink); }
.pp-fill { height:100%; width:0; background:var(--amber); border-radius:10px; transition:width 1.6s cubic-bezier(.2,.9,.3,1); }
.pp-amt { width:220px; font:400 44px var(--display); color:var(--amber); }
</style>`;

const blankLogo = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#fff"/></svg>')}`;

export default {
  id: 'pitch',
  name: 'Pitch Panic',
  tag: 'Invent a ridiculous product and sell it to the room',
  color: '#FFB21E',
  min: 2,
  max: 8,

  create(ctx) {
    const ps = ctx.players();
    const things = sample(THINGS, ps.length);
    const twists = sample(TWISTS, ps.length);
    const words = Object.fromEntries(ps.map((p, i) => [p.id, [things[i], twists[i]]]));
    const made = {};
    let order = [];
    let pi = 0;
    let phase = 'make';
    let invest = {};
    let raised = {};

    function startPitches() {
      if (phase !== 'make') return;
      ctx.clear();
      order = shuffle(Object.keys(made));
      if (!order.length) return ctx.end();
      phase = 'pitch';
      pi = 0;
      pitchOne();
    }
    function pitchOne() {
      ctx.timer(PITCH_MS, nextPitch);
      ctx.update();
    }
    function nextPitch() {
      pi++;
      if (pi < order.length) pitchOne();
      else if (order.length < 2) results();
      else { phase = 'invest'; ctx.timer(INVEST_MS, results); ctx.update(); }
    }
    function results() {
      ctx.clear();
      phase = 'results';
      raised = Object.fromEntries(order.map((id) => [id, 0]));
      for (const alloc of Object.values(invest)) for (const [id, amt] of Object.entries(alloc)) if (id in raised) raised[id] += amt;
      for (const id of order) ctx.award(id, raised[id] + 150);
      ctx.sfx.coin();
      ctx.timer(RESULT_MS, () => ctx.end());
      ctx.update();
    }

    return {
      start() { ctx.timer(MAKE_MS, startPitches); ctx.update(); },

      onLeave(id) {
        if (phase === 'pitch' && order[pi] === id) nextPitch();
      },

      input(id, d) {
        if (phase === 'make' && !made[id]) {
          const name = cleanText(d.name, 30);
          if (!name) return;
          made[id] = { name, slogan: cleanText(d.slogan, 70), logo: safeImg(d.logo) };
          ctx.sfx.pop();
          if (ctx.players().filter((p) => p.online).every((p) => made[p.id])) startPitches();
        } else if (phase === 'pitch' && order[pi] === id && d.done) {
          ctx.clear();
          nextPitch();
        } else if (phase === 'invest' && !invest[id] && d.alloc && typeof d.alloc === 'object') {
          let total = 0;
          const clean = {};
          for (const [k, v] of Object.entries(d.alloc)) {
            const amt = Math.max(0, Math.floor(Number(v) / STEP) * STEP);
            if (k === id || !made[k] || !amt) continue;
            if (total + amt > BUDGET) break;
            clean[k] = amt;
            total += amt;
          }
          invest[id] = clean;
          ctx.sfx.coin();
          if (ctx.players().filter((p) => p.online).every((p) => invest[p.id])) results();
        }
      },

      host() {
        const top = `${css}${gamePill(ctx.def)}`;
        if (phase === 'make') {
          return {
            k: 'make', scene: 'make',
            html: `${top}${hostTimer(ctx.remaining())}
              <div class="h-title d slam">Invent something nobody asked for</div>
              <div class="h-sub" style="position:absolute;top:220px;width:100%">Combine your two words. Draw a logo, name it, write a slogan.</div>
              <div style="position:absolute;top:360px;left:0;right:0" id="done"></div>
              <div class="h-sub" style="position:absolute;bottom:110px;width:100%">Then you'll pitch it out loud to the room. Investors are watching.</div>`,
            live: { '#done': doneRow(ctx.players(), (id) => !!made[id], 130) },
          };
        }
        if (phase === 'pitch') {
          const id = order[pi];
          const m = made[id];
          const p = ctx.player(id);
          return {
            k: 'pitch' + pi, scene: 'pitch',
            html: `${top}${hostTimer(ctx.remaining())}
              <div class="sticker pp-card slam">
                <img class="pp-logo" src="${m.logo || blankLogo}" alt="">
                <div style="min-width:0;flex:1">
                  <div class="pp-name d" data-fit="40" style="max-height:200px;overflow:hidden">${esc(m.name)}</div>
                  ${m.slogan ? `<div class="pp-slogan">"${esc(m.slogan)}"</div>` : ''}
                  <div class="pp-words">${words[id].map((w) => `<span>${esc(w)}</span>`).join('<b style="font-size:30px">+</b>')}</div>
                </div>
              </div>
              <div class="pp-maker d rise d3">${avatarSvg(p?.avatar, 120, 'cheer')}<span>${esc(p?.name)}, pitch it to the room!</span></div>`,
          };
        }
        if (phase === 'invest') {
          return {
            k: 'invest', scene: 'invest',
            html: `${top}${hostTimer(ctx.remaining())}
              <div class="h-title d slam" style="top:60px">Investors, place your bets</div>
              <div class="pp-grid">${order.map((id, i) => `<div class="pp-mini rise d${i + 1}"><img src="${made[id].logo || blankLogo}" alt=""><div class="n">${esc(made[id].name)}</div><div class="by">${avatarSvg(ctx.player(id)?.avatar, 40)}${esc(ctx.player(id)?.name)}</div></div>`).join('')}</div>
              <div style="position:absolute;bottom:50px;left:0;right:0" id="done"></div>`,
            live: { '#done': doneRow(ctx.players(), (id) => !!invest[id], 64) },
          };
        }
        const ranked = [...order].sort((a, b) => raised[b] - raised[a]);
        const max = Math.max(1, ...ranked.map((id) => raised[id]));
        return {
          k: 'results', scene: 'results',
          html: `${top}<div class="h-title d slam" style="top:70px">Money raised</div>
            <div class="pp-bars">${ranked.map((id, i) => `<div class="pp-bar rise d${i + 1}">
              <img src="${made[id].logo || blankLogo}" alt=""><div class="lab">${esc(made[id].name)}<small>by ${esc(ctx.player(id)?.name)}</small></div>
              <div class="pp-track"><div class="pp-fill" data-w="${(raised[id] / max) * 100}"></div></div>
              <div class="pp-amt">$${raised[id].toLocaleString()}</div></div>`).join('')}</div>`,
          mount(el) { setTimeout(() => el.querySelectorAll('.pp-fill').forEach((f) => (f.style.width = f.dataset.w + '%')), 200); },
        };
      },

      player(id) {
        if (phase === 'make') {
          if (made[id]) return { k: 'made', v: 'wait', title: 'Product ready', sub: 'Practice your pitch while you wait' };
          return { k: 'make', v: 'make', words: words[id] };
        }
        if (phase === 'pitch') {
          const mine = order[pi] === id;
          if (mine) return { k: 'pitch' + pi, v: 'pitching', name: made[id].name };
          return { k: 'pitch' + pi, v: 'wait', title: 'Pitch in progress', sub: `Listen to ${ctx.player(order[pi])?.name}`, mood: 'bob' };
        }
        if (phase === 'invest') {
          if (invest[id]) return { k: 'inv-done', v: 'wait', title: 'Investments locked', sub: 'Let\'s see who got rich', mood: 'cheer' };
          return {
            k: 'invest', v: 'invest',
            options: order.filter((o) => o !== id).map((o) => ({ id: o, name: made[o].name, by: ctx.player(o)?.name, logo: made[o].logo })),
          };
        }
        return { k: 'res', v: 'wait', title: made[id] ? `You raised $${(raised[id] || 0).toLocaleString()}` : 'No product this time', sub: made[id] ? 'Every dollar counts as a point' : 'Finish faster next time', mood: (raised[id] || 0) > 0 ? 'cheer' : 'sad' };
      },
    };
  },

  phone: {
    render(s, el, ctx) {
      if (s.v === 'wait') return waitView(el, ctx, { title: s.title, sub: s.sub, mood: s.mood || 'cheer', t: s.t });
      if (s.v === 'pitching') {
        el.innerHTML = `${head(ctx, s.t)}<div class="ph-body grow">
          <div class="ph-center"><div class="pop">${avatarSvg(ctx.me.avatar, 140, 'cheer')}</div>
          <div class="d ph-title">You're on!</div>
          <div class="ph-sub">Stand up and pitch <b style="color:var(--cream)">${esc(s.name)}</b> out loud. Who's it for? Why do they need it? What does it cost?</div></div>
          <button class="btn ph-cta">Done pitching</button></div>`;
        el.querySelector('.ph-cta').onclick = () => { ctx.send({ done: true }); waitView(el, ctx, { title: 'What a pitch', sub: 'Now we wait for the money', mood: 'cheer' }); };
        return;
      }
      if (s.v === 'make') {
        el.innerHTML = `${head(ctx, s.t)}<div class="ph-body">
          <div class="lbl">Your product combines</div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${s.words.map((w) => `<span class="tile d" style="padding:4px 12px;font-size:22px">${esc(w)}</span>`).join('<b class="d" style="font-size:22px">+</b>')}</div>
          <div class="lbl">Draw the logo</div>
          <div id="pad"></div>
          <label class="ph-field"><span class="lbl">Product name</span><input class="field" id="nm" maxlength="30" placeholder="The Toastronaut 3000" autocomplete="off"></label>
          <label class="ph-field"><span class="lbl">Slogan</span><input class="field" id="sl" maxlength="70" placeholder="Breakfast, but faster than sound" autocomplete="off"></label>
          <div class="err" role="alert"></div>
          <button class="btn ph-cta">Ship it</button></div>`;
        const pad = createPad(el.querySelector('#pad'));
        const nm = el.querySelector('#nm');
        nm.oninput = () => (el.querySelector('.err').textContent = '');
        el.querySelector('.ph-cta').onclick = () => {
          if (!nm.value.trim()) { el.querySelector('.err').textContent = 'Give your product a name'; nm.focus(); return; }
          ctx.send({ name: nm.value, slogan: el.querySelector('#sl').value, logo: pad.isEmpty() ? '' : pad.dataUrl(260) });
          waitView(el, ctx, { title: 'Product ready', sub: 'Practice your pitch while you wait', mood: 'cheer' });
        };
        return;
      }
      // invest
      const alloc = Object.fromEntries(s.options.map((o) => [o.id, 0]));
      const left = () => BUDGET - Object.values(alloc).reduce((a, b) => a + b, 0);
      el.innerHTML = `${head(ctx, s.t)}<div class="ph-body grow">
        <div class="lbl">Invest your $${BUDGET.toLocaleString()}</div>
        <div class="sticker dark" style="padding:10px 14px;display:flex;justify-content:space-between;align-items:center"><span style="font-weight:900">Left to invest</span><span class="d" id="left" style="font-size:30px;color:var(--amber)">$${BUDGET}</span></div>
        ${s.options.map((o) => `<div class="sticker" style="padding:10px;display:flex;gap:10px;align-items:center">
          ${o.logo ? `<img src="${o.logo}" alt="" style="width:64px;height:64px;border:2px solid var(--ink);border-radius:10px;background:#fff;flex:none">` : ''}
          <div style="flex:1;min-width:0"><div class="d" style="font-size:19px;line-height:1.1">${esc(o.name)}</div><div style="font-size:13px;font-weight:800;color:#6b5a95">by ${esc(o.by)}</div></div>
          <button class="toolbtn" data-m="${esc(o.id)}" aria-label="Less" style="width:40px;height:40px;font-size:22px">−</button>
          <span class="d" data-v="${esc(o.id)}" style="width:58px;text-align:center;font-size:20px">$0</span>
          <button class="toolbtn on" data-p="${esc(o.id)}" aria-label="More" style="width:40px;height:40px;font-size:22px">+</button></div>`).join('')}
        <div class="err" role="alert"></div>
        <button class="btn ph-cta">Lock in investments</button></div>`;
      const paint = () => {
        for (const id in alloc) el.querySelector(`[data-v="${CSS.escape(id)}"]`).textContent = '$' + alloc[id];
        el.querySelector('#left').textContent = '$' + left();
      };
      el.querySelectorAll('[data-p]').forEach((b) => (b.onclick = () => { if (left() >= STEP) { alloc[b.dataset.p] += STEP; paint(); navigator.vibrate?.(8); } }));
      el.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => { if (alloc[b.dataset.m] >= STEP) { alloc[b.dataset.m] -= STEP; paint(); } }));
      el.querySelector('.ph-cta').onclick = () => {
        if (left() > 0) { el.querySelector('.err').textContent = `You still have $${left()} to invest`; return; }
        ctx.send({ alloc });
        waitView(el, ctx, { title: 'Investments locked', sub: "Let's see who got rich", mood: 'cheer' });
      };
    },
  },
};
