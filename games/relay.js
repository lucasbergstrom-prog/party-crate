// SCRIBBLE RELAY: write → draw → guess → draw… each chain travels around the room, then gets replayed.
import { RELAY_IDEAS } from '../content/words.js';
import { avatarSvg } from '../shared/avatars.js';
import { esc, pick, cleanText } from '../shared/util.js';
import { gamePill, hostTimer, doneRow } from '../shared/hostkit.js';
import { head, waitView, textForm, choiceView } from '../shared/phonekit.js';
import { createPad, safeImg } from '../shared/canvas.js';

const MS = { write: 45000, draw: 80000, guess: 40000 };
const STEP_SHOW = 3400;
const VOTE_MS = 25000;
const TALLY_MS = 8000;

const css = `<style>
.sr-chain { position:absolute; left:80px; right:80px; top:230px; display:flex; gap:18px; justify-content:center; align-items:stretch; }
.sr-step { flex:1; max-width:330px; display:flex; flex-direction:column; gap:10px; opacity:0; transform:translateY(30px) scale(.9); transition:opacity .35s, transform .45s cubic-bezier(.3,1.5,.5,1); }
.sr-step.on { opacity:1; transform:none; }
.sr-box { background:var(--cream); color:var(--ink); border:4px solid var(--ink); border-radius:20px; box-shadow:0 6px 0 var(--ink); aspect-ratio:1; display:flex; align-items:center; justify-content:center; text-align:center; padding:18px; font:400 34px/1.15 var(--display); overflow:hidden; }
.sr-box img { width:100%; height:100%; object-fit:contain; background:#fff; border-radius:12px; }
.sr-box.txt { background:var(--amber); }
.sr-who { display:flex; align-items:center; gap:8px; font-weight:900; font-size:20px; justify-content:center; }
.sr-arrow { align-self:center; font:400 40px var(--display); color:var(--pink); margin-top:-40px; }
.sr-votes { position:absolute; left:120px; right:120px; top:230px; display:flex; flex-wrap:wrap; gap:26px; justify-content:center; }
.sr-vc { width:400px; display:flex; flex-direction:column; align-items:center; gap:8px; text-align:center; }
.sr-vc .a, .sr-vc .b { font:400 30px var(--display); line-height:1.1; }
.sr-vc .b { color:var(--pink); }
.sr-vc .n { font:400 44px var(--display); color:var(--amber); }
</style>`;

export default {
  id: 'relay',
  name: 'Scribble Relay',
  tag: 'Draw it, guess it, pass it on, watch it fall apart',
  color: '#FF8FB8',
  min: 3,
  max: 8,

  create(ctx) {
    const ids = ctx.players().map((p) => p.id);
    const n = ids.length;
    const steps = Math.min(7, n % 2 ? n : n - 1); // always ends on a written guess
    const chains = ids.map((id) => ({ starter: id, items: [] })); // item: { by, kind, val }
    let step = 0;
    let phase = 'play';
    let ci = 0;
    let votes = {};
    const kindOf = (s) => (s === 0 ? 'write' : s % 2 ? 'draw' : 'guess');
    const ownerOf = (c, s) => ids[(c + s) % n];
    const chainFor = (id, s) => chains.findIndex((_, c) => ownerOf(c, s) === id);

    function startStep() {
      phase = 'play';
      ctx.timer(MS[kindOf(step)], endStep);
      ctx.update();
    }
    function endStep() {
      if (phase !== 'play') return;
      ctx.clear();
      chains.forEach((ch, c) => {
        if (!ch.items[step]) ch.items[step] = { by: ownerOf(c, step), kind: kindOf(step), val: kindOf(step) === 'write' ? pick(RELAY_IDEAS) : kindOf(step) === 'guess' ? '???' : '' };
      });
      step++;
      if (step < steps) startStep();
      else { phase = 'reveal'; ci = 0; revealOne(); }
    }
    function revealOne() {
      ctx.timer(steps * STEP_SHOW + 2600, () => {
        ci++;
        if (ci < chains.length) revealOne();
        else { phase = 'vote'; votes = {}; ctx.timer(VOTE_MS, tally); ctx.update(); }
      });
      ctx.update();
    }
    function tally() {
      if (phase !== 'vote') return;
      ctx.clear();
      phase = 'tally';
      for (const c of Object.values(votes)) {
        const who = new Set(chains[c].items.map((it) => it.by));
        who.forEach((id) => ctx.award(id, 200));
      }
      ids.forEach((id) => ctx.award(id, 100));
      ctx.sfx.reveal();
      ctx.timer(TALLY_MS, () => ctx.end());
      ctx.update();
    }
    const allDone = () => ctx.players().filter((p) => p.online).every((p) => {
      const c = chainFor(p.id, step);
      return c < 0 || chains[c].items[step];
    });

    const itemHtml = (it) => {
      if (it.kind === 'draw') return `<div class="sr-box">${it.val ? `<img src="${it.val}" alt="">` : '<span style="color:#9a8fb0">Ran out of ink</span>'}</div>`;
      return `<div class="sr-box txt" data-fit="18">${esc(it.val)}</div>`;
    };

    return {
      start: startStep,

      input(id, d) {
        if (phase === 'play') {
          const c = chainFor(id, step);
          if (c < 0 || chains[c].items[step]) return;
          const kind = kindOf(step);
          const val = kind === 'draw' ? safeImg(d.img) : cleanText(d.text, 60);
          if (kind !== 'draw' && !val) return;
          chains[c].items[step] = { by: id, kind, val };
          ctx.sfx.pop();
          if (allDone()) endStep();
        } else if (phase === 'vote' && votes[id] == null) {
          const c = Number(d.chain);
          if (chains[c] && chains[c].starter !== id) { votes[id] = c; ctx.sfx.pop(); }
          if (ctx.players().filter((p) => p.online).every((p) => votes[p.id] != null)) tally();
        }
      },

      host() {
        const top = `${css}${gamePill(ctx.def, phase === 'play' ? `Step ${step + 1} of ${steps}` : '')}`;
        if (phase === 'play') {
          const kind = kindOf(step);
          const title = { write: 'Write something weird to draw', draw: 'Draw what you were given', guess: 'What on earth is this drawing?' }[kind];
          return {
            k: 'p' + step, scene: 'p' + step,
            html: `${top}${hostTimer(ctx.remaining())}
              <div class="h-title d slam">${title}</div>
              <div class="h-sub" style="position:absolute;top:220px;width:100%">${kind === 'write' ? 'Keep it short and visual. It will be passed around the room.' : kind === 'draw' ? 'No letters or numbers. Pure art.' : 'Describe it in a few words. Don\'t overthink it.'}</div>
              <div style="position:absolute;top:400px;left:0;right:0" id="done"></div>`,
            live: { '#done': doneRow(ctx.players(), (id) => { const c = chainFor(id, step); return c >= 0 && !!chains[c].items[step]; }, 130) },
          };
        }
        if (phase === 'reveal') {
          const ch = chains[ci];
          return {
            k: 'r' + ci, scene: 'reveal',
            html: `${top}
              <div class="h-title d slam" style="top:70px">${esc(ctx.player(ch.starter)?.name)}'s chain</div>
              <div class="sr-chain">${ch.items.map((it, i) => `${i ? '<div class="sr-arrow sr-step" data-i="' + i + '">→</div>' : ''}<div class="sr-step" data-i="${i}">${itemHtml(it)}<div class="sr-who">${avatarSvg(ctx.player(it.by)?.avatar, 44)}${esc(ctx.player(it.by)?.name)}</div></div>`).join('')}</div>`,
            mount(el) {
              const ts = [];
              for (let i = 0; i < ch.items.length; i++) {
                ts.push(setTimeout(() => {
                  el.querySelectorAll(`.sr-step[data-i="${i}"]`).forEach((s) => s.classList.add('on'));
                  ctx.sfx.pop();
                }, 600 + i * STEP_SHOW));
              }
              el._cleanup = () => ts.forEach(clearTimeout);
            },
          };
        }
        const counts = chains.map((_, c) => Object.values(votes).filter((v) => v === c).length);
        const card = (ch, c, i) => `<div class="sr-vc rise d${i + 1}">${avatarSvg(ctx.player(ch.starter)?.avatar, 100, phase === 'tally' && counts[c] === Math.max(...counts) && counts[c] ? 'cheer' : 'bob')}
          <div class="a">"${esc(ch.items[0].val)}"</div><div style="font-size:26px">became</div><div class="b">"${esc(ch.items[ch.items.length - 1].val)}"</div>
          ${phase === 'tally' ? `<div class="n">${counts[c]} vote${counts[c] === 1 ? '' : 's'}</div>` : ''}</div>`;
        if (phase === 'vote') {
          return {
            k: 'vote', scene: 'vote',
            html: `${top}${hostTimer(ctx.remaining())}<div class="h-title d slam" style="top:70px">Which chain went off the rails best?</div>
              <div class="sr-votes">${chains.map((ch, c) => card(ch, c, c)).join('')}</div>
              <div style="position:absolute;bottom:50px;left:0;right:0" id="done"></div>`,
            live: { '#done': doneRow(ctx.players(), (id) => votes[id] != null, 64) },
          };
        }
        return {
          k: 'tally', scene: 'tally',
          html: `${top}<div class="h-title d slam" style="top:70px">Best plot twist</div>
            <div class="sr-votes">${chains.map((ch, c) => ({ ch, c })).sort((a, b) => counts[b.c] - counts[a.c]).map(({ ch, c }, i) => card(ch, c, i)).join('')}</div>`,
        };
      },

      player(id) {
        if (phase === 'play') {
          const c = chainFor(id, step);
          const kind = kindOf(step);
          if (c < 0 || chains[c].items[step]) return { k: `d${step}`, v: 'wait', title: 'Passed along', sub: 'Waiting for everyone else' };
          const prev = chains[c].items[step - 1];
          return { k: `p${step}`, v: kind, prev: prev?.val ?? null, step: step + 1, steps };
        }
        if (phase === 'reveal') return { k: 'r' + ci, v: 'wait', timed: false, title: 'Watch the replay', sub: `${ctx.player(chains[ci].starter)?.name}'s chain`, mood: 'shock' };
        if (phase === 'vote') {
          if (votes[id] != null) return { k: 'voted', v: 'wait', title: 'Vote locked', sub: 'Tallying…' };
          return { k: 'vote', v: 'vote', options: chains.map((ch, c) => ({ c, mine: ch.starter === id, a: ch.items[0].val, b: ch.items[ch.items.length - 1].val })) };
        }
        return { k: 'tally', v: 'wait', title: 'Relay complete', sub: 'Nice work, artists', mood: 'cheer' };
      },
    };
  },

  phone: {
    render(s, el, ctx) {
      if (s.v === 'wait') return waitView(el, ctx, { title: s.title, sub: s.sub, mood: s.mood || 'cheer', t: s.t });
      if (s.v === 'write') {
        return textForm(el, ctx, {
          t: s.t, title: 'Start a chain',
          fields: [{ label: 'Write something for the next person to draw', ph: pick(RELAY_IDEAS), max: 60, multiline: true }],
          button: 'Pass it on', onSubmit: (v) => ctx.send({ text: v[0] }),
          afterTitle: 'Passed along', afterSub: 'Waiting for everyone else',
        });
      }
      if (s.v === 'guess') {
        return textForm(el, ctx, {
          t: s.t, title: `Step ${s.step} of ${s.steps} · what is this?`,
          promptHtml: s.prev ? `<img src="${s.prev}" alt="Drawing to guess" style="width:100%;border-radius:10px;background:#fff;display:block">` : '<div style="padding:30px;text-align:center;color:#9a8fb0">They ran out of ink. Make something up!</div>',
          fields: [{ ph: 'A very sad wizard', max: 60 }],
          button: 'Pass it on', onSubmit: (v) => ctx.send({ text: v[0] }),
          afterTitle: 'Passed along', afterSub: 'Waiting for everyone else',
        });
      }
      if (s.v === 'draw') {
        el.innerHTML = `${head(ctx, s.t)}<div class="ph-body">
          <div class="lbl">Step ${s.step} of ${s.steps} · draw this</div>
          <div class="sticker ph-prompt d" style="font-size:24px;font-weight:400">${esc(s.prev)}</div>
          <div id="pad"></div>
          <div class="err" role="alert"></div>
          <button class="btn ph-cta">Pass it on</button></div>`;
        const pad = createPad(el.querySelector('#pad'));
        el.querySelector('.ph-cta').onclick = () => {
          if (pad.isEmpty()) { el.querySelector('.err').textContent = 'Draw something first'; return; }
          ctx.send({ img: pad.dataUrl(300) });
          waitView(el, ctx, { title: 'Passed along', sub: 'Waiting for everyone else', mood: 'cheer' });
        };
        return;
      }
      if (s.v === 'vote') {
        return choiceView(el, ctx, {
          t: s.t, title: 'Best plot twist?',
          options: s.options.map((o) => ({ id: String(o.c), disabled: o.mine, html: `<span>"${esc(o.a)}"<br><b style="color:#C2185B">→ "${esc(o.b)}"</b>${o.mine ? '<br><small>your chain</small>' : ''}</span>` })),
          onPick: (id) => ctx.send({ chain: +id }),
        });
      }
    },
  },
};
