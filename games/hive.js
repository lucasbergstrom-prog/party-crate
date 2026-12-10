// HIVE MIND: share your take on a spectrum, then guess where the group's average lands.
import PROMPTS from '../content/hive.js';
import { avatarSvg } from '../shared/avatars.js';
import { esc, sample, clamp } from '../shared/util.js';
import { gamePill, hostTimer, doneRow } from '../shared/hostkit.js';
import { head, waitView } from '../shared/phonekit.js';

const ROUNDS = 4;
const ANSWER_MS = 40000;
const REVEAL_MS = 12000;

const css = `<style>
.hv-q { position:absolute; left:220px; right:220px; top:190px; padding:36px 50px; font-size:68px; text-align:center; line-height:1.1; transform:rotate(-1deg); }
.hv-ends { position:absolute; left:160px; right:160px; top:520px; display:flex; justify-content:space-between; font-size:34px; }
.hv-ends span { background:var(--ink); padding:6px 22px; border-radius:14px; }
.hv-bar { position:absolute; left:160px; right:160px; top:600px; height:46px; border:5px solid var(--ink); border-radius:99px;
  background:linear-gradient(90deg, #7FB8FF, #C7B8FF 50%, #FF8FB8); box-shadow:0 7px 0 var(--ink); }
.hv-done { position:absolute; left:0; right:0; bottom:110px; }
.hv-dot { position:absolute; top:-205px; transform:translateX(-50%); transition:left 1.4s cubic-bezier(.3,1.3,.4,1); display:flex; flex-direction:column; align-items:center; }
.hv-dot .tag { font-size:18px; padding:2px 10px; }
.hv-dot.low { top:60px; flex-direction:column-reverse; }
.hv-avg { position:absolute; top:-40px; bottom:-40px; width:12px; margin-left:-6px; background:var(--ink); border-radius:6px; opacity:0; animation:popin .5s 1.6s both; }
.hv-avg b { position:absolute; top:-74px; left:50%; transform:translateX(-50%); background:var(--amber); color:var(--ink); border:4px solid var(--ink);
  border-radius:16px; font:400 40px var(--display); padding:2px 18px; white-space:nowrap; box-shadow:0 5px 0 var(--ink); }
.hv-scores { position:absolute; left:160px; right:160px; bottom:60px; display:flex; flex-wrap:wrap; justify-content:center; gap:14px; }
.hv-score { display:flex; align-items:center; gap:10px; background:var(--panel); border:3px solid var(--ink); border-radius:16px; padding:4px 16px 4px 6px; font-size:24px; font-weight:900; }
.hv-score .pts { font-family:var(--display); color:var(--amber); font-size:30px; }
</style>`;

export default {
  id: 'hive',
  name: 'Hive Mind',
  tag: 'Guess what everyone else really thinks',
  color: '#C7B8FF',
  min: 2,
  max: 8,

  create(ctx) {
    const prompts = sample(PROMPTS, ROUNDS);
    let round = 0;
    let phase = 'answer';
    let answers = {};
    let result = null;

    const startRound = () => {
      phase = 'answer';
      answers = {};
      ctx.timer(ANSWER_MS, reveal);
      ctx.update();
    };

    const reveal = () => {
      if (phase !== 'answer') return;
      ctx.clear();
      phase = 'reveal';
      const vals = Object.values(answers);
      const avg = vals.length ? Math.round(vals.reduce((s, a) => s + a.me, 0) / vals.length) : 50;
      const rows = ctx.players().map((p) => {
        const a = answers[p.id];
        if (!a) return { p, pts: 0, missing: true };
        const off = Math.abs(a.guess - avg);
        let pts = Math.max(0, Math.round((1000 - off * 40) / 10) * 10);
        const sync = Math.abs(a.me - avg) <= 8;
        if (sync) pts += 250;
        ctx.award(p.id, pts);
        return { p, pts, me: a.me, guess: a.guess, off, sync };
      });
      rows.sort((a, b) => b.pts - a.pts);
      result = { avg, rows };
      ctx.sfx.reveal();
      ctx.timer(REVEAL_MS, () => {
        round++;
        if (round >= ROUNDS) ctx.end();
        else startRound();
      });
      ctx.update();
    };

    return {
      start: startRound,

      input(id, d) {
        if (phase !== 'answer' || answers[id]) return;
        if (typeof d.me !== 'number' || typeof d.guess !== 'number') return;
        answers[id] = { me: clamp(Math.round(d.me), 0, 100), guess: clamp(Math.round(d.guess), 0, 100) };
        ctx.sfx.pop();
        const ps = ctx.players().filter((p) => p.online);
        if (ps.every((p) => answers[p.id])) reveal();
      },

      host() {
        const q = prompts[round];
        const ps = ctx.players();
        const top = `${css}${gamePill(ctx.def, `Round ${round + 1} of ${ROUNDS}`)}`;
        if (phase === 'answer') {
          return {
            k: 'a' + round, scene: 'a' + round,
            html: `${top}${hostTimer(ctx.remaining())}
              <div class="sticker hv-q d slam" data-fit="40">${esc(q.q)}</div>
              <div class="hv-ends d rise d2"><span>${esc(q.lo)}</span><span>${esc(q.hi)}</span></div>
              <div class="hv-bar rise d3"></div>
              <div class="hv-done"><div class="h-sub" style="margin-bottom:16px">Set your take, then guess the group average</div><div id="done"></div></div>`,
            live: { '#done': doneRow(ps, (id) => !!answers[id]) },
          };
        }
        const { avg, rows } = result;
        const placed = rows.filter((r) => !r.missing).sort((a, b) => a.me - b.me);
        return {
          k: 'r' + round, scene: 'r' + round,
          html: `${top}
            <div class="sticker hv-q d" style="top:120px;font-size:54px;padding:24px 40px" data-fit="34">${esc(q.q)}</div>
            <div class="hv-ends d" style="top:330px"><span>${esc(q.lo)}</span><span>${esc(q.hi)}</span></div>
            <div class="hv-bar" style="top:560px">
              ${placed.map((r, i) => `<div class="hv-dot ${i % 2 ? 'low' : ''}" data-x="${r.me}" style="left:50%">${avatarSvg(r.p.avatar, 92, r.sync ? 'cheer' : 'bob')}<span class="tag">${esc(r.p.name)} · ${r.me}</span></div>`).join('')}
              <div class="hv-avg" style="left:${avg}%"><b>Hive says ${avg}</b></div>
            </div>
            <div class="hv-scores">${rows.map((r, i) => `<div class="hv-score rise d${Math.min(i + 3, 8)}">${avatarSvg(r.p.avatar, 52)}
              <span>${r.missing ? 'No answer' : `guessed ${r.guess}`}${r.sync ? ' · in sync!' : ''}</span><span class="pts">+${r.pts}</span></div>`).join('')}</div>`,
          mount(el) {
            requestAnimationFrame(() => setTimeout(() => {
              el.querySelectorAll('.hv-dot').forEach((d) => (d.style.left = d.dataset.x + '%'));
            }, 80));
          },
        };
      },

      player(id) {
        const q = prompts[round];
        if (phase === 'answer') {
          if (answers[id]) return { k: 'w' + round, v: 'wait' };
          return { k: 'a' + round, v: 'answer', q: q.q, lo: q.lo, hi: q.hi, round };
        }
        const r = result.rows.find((x) => x.p.id === id);
        return { k: 'r' + round, v: 'res', avg: result.avg, pts: r?.pts || 0, me: r?.me, guess: r?.guess, sync: r?.sync };
      },
    };
  },

  phone: {
    render(s, el, ctx) {
      if (s.v === 'wait') return waitView(el, ctx, { title: 'Locked in', sub: 'Waiting for the rest of the hive', mood: 'cheer', t: s.t });
      if (s.v === 'res') {
        return waitView(el, ctx, {
          title: s.me == null ? 'Too slow this time' : `+${s.pts} points`,
          sub: s.me == null ? 'Answer faster next round' : `The hive said ${s.avg}. You guessed ${s.guess}.${s.sync ? ' Your take was in sync!' : ''}`,
          mood: s.pts >= 700 ? 'cheer' : s.pts > 0 ? 'bob' : 'sad',
        });
      }
      let step = 0;
      const vals = [50, 50];
      const draw = () => {
        el.innerHTML = `${head(ctx, s.t)}
          <div class="ph-body grow">
            <div class="sticker ph-prompt">${esc(s.q)}</div>
            <div class="lbl">${step === 0 ? 'Step 1 · Your honest take' : 'Step 2 · Guess the group average'}</div>
            <div class="d" style="text-align:center;font-size:76px;line-height:1;color:${step === 0 ? 'var(--cream)' : 'var(--amber)'}" id="val">${vals[step]}</div>
            <input type="range" class="range" min="0" max="100" step="1" value="${vals[step]}" aria-label="${step === 0 ? 'Your take' : 'Group average guess'}">
            <div style="display:flex;justify-content:space-between;font-weight:900;color:var(--soft);font-size:14px;gap:12px"><span>${esc(s.lo)}</span><span style="text-align:right">${esc(s.hi)}</span></div>
            ${step === 1 ? `<div class="ph-sub sm">Your take: ${vals[0]}</div>` : ''}
            <button class="btn ph-cta">${step === 0 ? 'Next' : 'Lock it in'}</button>
          </div>`;
        const r = el.querySelector('.range');
        const out = el.querySelector('#val');
        const paint = () => r.style.setProperty('--p', r.value + '%');
        paint();
        r.oninput = () => { vals[step] = +r.value; out.textContent = r.value; paint(); };
        el.querySelector('.ph-cta').onclick = () => {
          if (step === 0) { step = 1; vals[1] = vals[0]; draw(); return; }
          ctx.send({ me: vals[0], guess: vals[1] });
          waitView(el, ctx, { title: 'Locked in', sub: 'Waiting for the rest of the hive', mood: 'cheer' });
        };
      };
      draw();
    },
  },
};
