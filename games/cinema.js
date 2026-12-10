// SILENT CINEMA: a cartoon plays with no sound. Write the dialogue, then watch every dub with voices.
import CLIPS from '../content/clips.js';
import { AVATARS, avatarSvg } from '../shared/avatars.js';
import { esc, sample, shuffle, cleanText } from '../shared/util.js';
import { gamePill, hostTimer, doneRow } from '../shared/hostkit.js';
import { head, waitView, choiceView } from '../shared/phonekit.js';
import { mountClip, clipCss, fmtTime } from '../shared/clipPlayer.js';

const ROUNDS = 2;
const WRITE_MS = 100000;
const CARD_MS = 2600;
const VOTE_MS = 30000;
const TALLY_MS = 8000;

const css = `${clipCss}<style>
.sc-screen { position:absolute; left:50%; top:160px; width:1240px; transform:translateX(-50%); }
.sc-screen .clip-svg { border:6px solid var(--ink); border-radius:20px; box-shadow:0 10px 0 var(--ink); }
.sc-screen.small { width:980px; left:120px; transform:none; top:200px; }
.sc-side { position:absolute; right:110px; top:220px; width:600px; display:flex; flex-direction:column; gap:20px; }
.sc-line { display:flex; align-items:center; gap:14px; background:var(--panel); border:3px solid var(--ink); border-radius:16px; padding:10px 18px; font-size:28px; font-weight:900; }
.sc-num { width:48px; height:48px; border-radius:50%; background:var(--amber); color:var(--ink); border:3px solid var(--ink); display:flex; align-items:center; justify-content:center; font:400 28px var(--display); flex:none; }
.sc-card { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:18px; background:var(--ink); z-index:4; transition:opacity .4s; }
.sc-card .t1 { font-size:40px; color:var(--soft); }
.sc-card .t2 { font-size:110px; color:var(--amber); line-height:1; }
.sc-card .t3 { font-size:44px; }
.sc-card.gone { opacity:0; pointer-events:none; }
.sc-title { position:absolute; top:58px; width:100%; text-align:center; font-size:64px; }
.sc-tally { position:absolute; left:140px; right:140px; top:330px; display:flex; flex-wrap:wrap; gap:30px; justify-content:center; }
.sc-tally .c { display:flex; flex-direction:column; align-items:center; gap:8px; width:300px; }
.sc-tally .q { font-size:28px; color:var(--soft); text-align:center; font-weight:800; max-height:90px; overflow:hidden; }
.sc-tally .v { font:400 44px var(--display); color:var(--amber); }
</style>`;

export default {
  id: 'cinema',
  name: 'Silent Cinema',
  tag: 'The sound is broken. You write the script',
  color: '#3FD4A8',
  min: 2,
  max: 8,

  create(ctx) {
    const clips = sample(CLIPS, ROUNDS);
    let round = 0;
    let phase = 'write';
    let dubs = {}; // id -> [line texts]
    let order = [];
    let si = 0;
    let votes = {};
    const clip = () => clips[round];

    function startRound() {
      phase = 'write';
      dubs = {};
      ctx.timer(WRITE_MS, startScreening);
      ctx.update();
    }
    function startScreening() {
      if (phase !== 'write') return;
      ctx.clear();
      order = shuffle(Object.keys(dubs));
      if (!order.length) return nextRound();
      phase = 'screen';
      si = 0;
      screenOne();
    }
    function screenOne() {
      ctx.timer(CARD_MS + clip().dur + 900, () => {
        si++;
        if (si < order.length) screenOne();
        else if (order.length < 2) tally();
        else startVote();
      });
      ctx.update();
    }
    function startVote() {
      phase = 'vote';
      votes = {};
      ctx.timer(VOTE_MS, tally);
      ctx.update();
    }
    function tally() {
      ctx.clear();
      phase = 'tally';
      for (const target of Object.values(votes)) ctx.award(target, 500);
      for (const id of order) ctx.award(id, 100); // finishing a dub earns a little
      ctx.sfx.reveal();
      ctx.timer(TALLY_MS, nextRound);
      ctx.update();
    }
    function nextRound() {
      round++;
      if (round >= ROUNDS) ctx.end();
      else startRound();
    }
    const castName = (li) => AVATARS[clip().cast[clip().lines[li].who]].name;

    return {
      start: startRound,

      input(id, d) {
        if (phase === 'write' && !dubs[id] && Array.isArray(d.lines)) {
          const lines = clip().lines.map((_, i) => cleanText(d.lines[i], 70));
          if (!lines.some(Boolean)) return;
          dubs[id] = lines;
          ctx.sfx.pop();
          if (ctx.players().filter((p) => p.online).every((p) => dubs[p.id])) startScreening();
        } else if (phase === 'vote' && votes[id] == null && dubs[d.pick] && d.pick !== id) {
          votes[id] = d.pick;
          ctx.sfx.pop();
          const voters = ctx.players().filter((p) => p.online && order.some((o) => o !== p.id));
          if (voters.every((p) => votes[p.id] != null)) tally();
        }
      },

      host() {
        const c = clip();
        const top = `${css}${gamePill(ctx.def, `Round ${round + 1} of ${ROUNDS}`)}`;
        if (phase === 'write') {
          return {
            k: 'w' + round, scene: 'w' + round,
            html: `${top}${hostTimer(ctx.remaining())}
              <div class="sc-title d slam">Now showing: ${esc(c.title)}</div>
              <div class="sc-screen small" id="screen"></div>
              <div class="sc-side">
                <div class="h-sub" style="text-align:left">Write a line for each numbered moment on your phone</div>
                ${c.lines.map((l, i) => `<div class="sc-line rise d${i + 1}"><span class="sc-num">${i + 1}</span>${avatarSvg(c.cast[l.who], 54)}<span>${esc(castName(i))}</span><span style="margin-left:auto;color:var(--soft)">${fmtTime(l.t)}</span></div>`).join('')}
                <div id="done" style="margin-top:20px"></div>
              </div>`,
            live: { '#done': doneRow(ctx.players(), (id) => !!dubs[id], 76) },
            mount(el) {
              const p = mountClip(el.querySelector('#screen'), c, { loop: true, mode: 'write' });
              el._cleanup = () => p.stop();
            },
          };
        }
        if (phase === 'screen') {
          const director = ctx.player(order[si]);
          const lines = dubs[order[si]];
          return {
            k: `s${round}-${si}`, scene: 'screen' + round,
            html: `${top}
              <div class="sc-screen" id="screen" style="top:130px"></div>
              <div class="sc-card" id="card"><div class="t1 d">Silent Cinema presents</div><div class="t2 d slam">${esc(c.title)}</div>
                <div class="t3 d rise d3">${avatarSvg(director?.avatar, 120, 'cheer')}</div><div class="t3 d">A ${esc(director?.name)} production</div></div>`,
            mount(el) {
              let p = null;
              const t = setTimeout(() => {
                el.querySelector('#card')?.classList.add('gone');
                p = mountClip(el.querySelector('#screen'), c, { loop: false, mode: 'dub', lines, speak: true });
              }, CARD_MS);
              el._cleanup = () => { clearTimeout(t); p?.stop(); };
            },
          };
        }
        if (phase === 'vote') {
          return {
            k: 'v' + round, scene: 'v' + round,
            html: `${top}${hostTimer(ctx.remaining())}
              <div class="h-title d slam">Vote for the best dub</div>
              <div class="sc-tally">${order.map((id, i) => `<div class="c rise d${i + 1}">${avatarSvg(ctx.player(id)?.avatar, 130, 'bob')}<span class="tag">${esc(ctx.player(id)?.name)}</span><div class="q">"${esc(dubs[id].find(Boolean))}"</div></div>`).join('')}</div>
              <div style="position:absolute;bottom:80px;left:0;right:0" id="done"></div>`,
            live: { '#done': doneRow(ctx.players(), (id) => votes[id] != null, 70) },
          };
        }
        const counts = Object.fromEntries(order.map((id) => [id, Object.values(votes).filter((v) => v === id).length]));
        const ranked = [...order].sort((a, b) => counts[b] - counts[a]);
        const best = counts[ranked[0]];
        return {
          k: 't' + round, scene: 't' + round,
          html: `${top}<div class="h-title d slam">And the award goes to…</div>
            <div class="sc-tally">${ranked.map((id, i) => `<div class="c rise d${i + 1}">${avatarSvg(ctx.player(id)?.avatar, counts[id] === best && best > 0 ? 170 : 120, counts[id] === best && best > 0 ? 'cheer' : 'bob')}
              <span class="tag big">${esc(ctx.player(id)?.name)}</span><span class="v">${counts[id]} vote${counts[id] === 1 ? '' : 's'}</span><span style="font-size:22px;color:var(--soft)">+${counts[id] * 500 + 100}</span></div>`).join('')}</div>`,
        };
      },

      player(id) {
        const c = clip();
        if (phase === 'write') {
          if (dubs[id]) return { k: 'wd' + round, v: 'wait', title: 'Script sent', sub: 'Waiting for the other writers' };
          return {
            k: 'w' + round, v: 'write', clipId: c.id,
            slots: c.lines.map((l, i) => ({ n: i + 1, who: AVATARS[c.cast[l.who]].name, at: fmtTime(l.t) })),
          };
        }
        if (phase === 'screen') {
          const mine = order[si] === id;
          return { k: `s${round}-${si}`, v: 'wait', timed: false, title: mine ? 'This one is yours!' : 'Now screening', sub: mine ? 'Enjoy the premiere' : `${ctx.player(order[si])?.name}'s version`, mood: mine ? 'cheer' : 'bob' };
        }
        if (phase === 'vote') {
          if (votes[id] != null) return { k: 'vd' + round, v: 'wait', title: 'Vote locked', sub: 'And the award goes to…', mood: 'cheer' };
          return {
            k: 'v' + round, v: 'vote',
            options: order.map((o) => ({ id: o, mine: o === id, name: ctx.player(o)?.name, line: dubs[o].find(Boolean) })),
          };
        }
        const got = Object.values(votes).filter((v) => v === id).length;
        return { k: 't' + round, v: 'wait', title: dubs[id] ? `${got} vote${got === 1 ? '' : 's'}` : 'No script this time', sub: dubs[id] ? `+${got * 500 + 100} points` : 'Write faster next round', mood: got ? 'cheer' : 'bob' };
      },
    };
  },

  phone: {
    render(s, el, ctx) {
      if (s.v === 'wait') return waitView(el, ctx, { title: s.title, sub: s.sub, mood: s.mood || 'cheer', t: s.t });
      if (s.v === 'vote') {
        return choiceView(el, ctx, {
          t: s.t, title: 'Best dub?',
          options: s.options.map((o) => ({ id: o.id, disabled: o.mine, html: `<span><b>${esc(o.name)}${o.mine ? ' (you)' : ''}</b><br><span style="font-weight:700">"${esc(o.line)}"</span></span>` })),
          onPick: (id) => ctx.send({ pick: id }),
          afterSub: 'And the award goes to…',
        });
      }
      // write
      const clip = CLIPS.find((c) => c.id === s.clipId);
      el.innerHTML = `${clipCss}${head(ctx, s.t)}
        <div class="ph-body grow">
          <div class="lbl">${esc(clip.title)} · write the dialogue</div>
          <div id="clip"></div>
          ${s.slots.map((sl, i) => `<label class="ph-field"><span class="lbl" style="color:var(--cream)"><span class="sc-n">${sl.n}</span> ${esc(sl.who)} · ${sl.at}</span>
            <input class="field" maxlength="70" data-i="${i}" placeholder="${['I can explain…', 'Not again!', 'This changes everything'][i % 3]}" autocomplete="off" enterkeyhint="next"></label>`).join('')}
          <div class="err" role="alert"></div>
          <button class="btn ph-cta">Send my script</button>
        </div>
        <style>.sc-n{display:inline-flex;width:24px;height:24px;border-radius:50%;background:var(--amber);color:var(--ink);border:2px solid var(--ink);align-items:center;justify-content:center;font:400 14px var(--display);margin-right:4px}</style>`;
      const player = mountClip(el.querySelector('#clip'), clip, { loop: true, mode: 'write' });
      el._cleanup = () => player.stop();
      const inputs = [...el.querySelectorAll('[data-i]')];
      inputs.forEach((inp, i) => inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); (inputs[i + 1] || el.querySelector('.ph-cta')).focus(); } }));
      el.querySelector('.ph-cta').onclick = () => {
        const lines = inputs.map((x) => x.value.trim());
        if (!lines.some(Boolean)) { el.querySelector('.err').textContent = 'Write at least one line'; inputs[0].focus(); return; }
        ctx.send({ lines });
        player.stop();
        waitView(el, ctx, { title: 'Script sent', sub: 'Waiting for the other writers', mood: 'cheer' });
      };
    },
  },
};
