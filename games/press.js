// PRESS CONFERENCE: stand at the podium and defend an absurd announcement out loud.
// Reporters write questions, react live, and the approval meter decides your fate.
import { ANNOUNCEMENTS, BACKUP_QUESTIONS } from '../content/press.js';
import { avatarSvg } from '../shared/avatars.js';
import { esc, sample, shuffle, cleanText, clamp } from '../shared/util.js';
import { gamePill, hostTimer, doneRow } from '../shared/hostkit.js';
import { head, waitView, textForm, choiceView } from '../shared/phonekit.js';

const INTRO_MS = 8000;
const WRITE_MS = 45000;
const SPIN_MS = 15000;
const ANSWER_MS = 30000;
const VERDICT_MS = 9000;
const VOTE_MS = 25000;
const QUESTIONS_PER_TURN = 4;
const MAX_TURNS = 5;

const REACTS = {
  clap: { e: '👏', label: 'Applause', d: 2 },
  laugh: { e: '😂', label: 'Ha!', d: 3 },
  ooh: { e: '😬', label: 'Ooh…', d: -1 },
  boo: { e: '🍅', label: 'Tomato', d: -3 },
};

const css = `<style>
.pc-ann { position:absolute; left:210px; right:210px; transform:rotate(-1deg); top:110px; padding:22px 40px; text-align:center; font-size:44px; line-height:1.15; }
.pc-ann:not(.big) { height:128px; overflow:hidden; }
.pc-ann .lbl { color:#B4322A; font-size:22px; display:block; margin-bottom:6px; }
.pc-ann.big { top:280px; font-size:76px; padding:44px 60px; }
.pc-news { position:absolute; top:150px; left:0; right:0; text-align:center; font-size:60px; color:var(--coral); }
.pc-podium { position:absolute; left:130px; bottom:0; width:520px; display:flex; flex-direction:column; align-items:center; }
.pc-desk { width:420px; height:250px; margin-top:-60px; background:var(--coral); border:5px solid var(--ink); border-bottom:0; border-radius:26px 26px 0 0; box-shadow:inset 0 -30px 0 rgba(0,0,0,.12);
  display:flex; align-items:flex-start; justify-content:center; padding-top:30px; position:relative; }
.pc-desk .seal { width:110px; height:110px; border-radius:50%; background:var(--cream); border:5px solid var(--ink); display:flex; align-items:center; justify-content:center; font:400 26px var(--display); color:var(--ink); text-align:center; line-height:1; }
.pc-mic { position:absolute; top:-120px; left:50%; width:12px; height:130px; background:var(--ink); transform:rotate(24deg); transform-origin:bottom; margin-left:110px; border-radius:6px; }
.pc-mic::before { content:''; position:absolute; top:-26px; left:-14px; width:40px; height:40px; border-radius:50%; background:#555; border:5px solid var(--ink); }
.pc-pres-name { margin-bottom:6px; }
.pc-spin { position:absolute; left:610px; bottom:60px; display:flex; flex-direction:column; align-items:center; gap:4px; }
.pc-spin .lbl { color:var(--cream); }
.pc-q { position:absolute; left:720px; right:300px; top:360px; padding:34px 44px; font-size:58px; line-height:1.15; min-height:260px; max-height:460px; overflow:hidden; }
.pc-asker { position:absolute; left:720px; top:270px; display:flex; align-items:center; gap:14px; font-size:30px; font-weight:900; }
.pc-meter { position:absolute; right:110px; top:290px; bottom:100px; width:120px; display:flex; flex-direction:column; align-items:center; gap:10px; }
.pc-tube { flex:1; width:76px; border:5px solid var(--ink); border-radius:40px; background:var(--ink); position:relative; overflow:hidden; box-shadow:0 6px 0 #0A0518; }
.pc-fill { position:absolute; left:0; right:0; bottom:0; border-radius:0 0 34px 34px; transition:height .35s cubic-bezier(.3,1.4,.5,1), background .3s; }
.pc-pct { font:400 46px var(--display); }
.pc-floats { position:absolute; right:60px; bottom:120px; width:520px; height:700px; pointer-events:none; overflow:visible; }
.pc-float { position:absolute; bottom:0; font-size:84px; animation:floatup 2.2s ease-out forwards; }
.pc-flash { position:absolute; inset:0; background:#fff; pointer-events:none; animation:flash .6s ease-out forwards; z-index:10; }
.pc-hint { position:absolute; left:720px; bottom:120px; font-size:30px; color:var(--soft); font-weight:800; }
.pc-verdict { position:absolute; left:720px; right:300px; top:340px; text-align:center; }
.pc-verdict .word { font-size:150px; line-height:1; color:var(--amber); }
.pc-verdict .pct { font-size:48px; margin-top:12px; }
.pc-cams { position:absolute; left:720px; right:300px; bottom:130px; display:flex; gap:16px; justify-content:center; flex-wrap:wrap; }
.pc-vote { position:absolute; left:120px; right:120px; top:300px; display:flex; justify-content:center; gap:40px; flex-wrap:wrap; }
.pc-vote .c { display:flex; flex-direction:column; align-items:center; gap:10px; }
.pc-vote .pct2 { font:400 40px var(--display); color:var(--amber); }
</style>`;

function verdictWord(a) {
  if (a >= 85) return 'Landslide!';
  if (a >= 65) return 'Nailed it';
  if (a >= 45) return 'Survived';
  if (a >= 25) return 'Scandal';
  return 'Disaster!';
}
const meterColor = (a) => (a >= 65 ? 'var(--green)' : a >= 40 ? 'var(--amber)' : 'var(--red)');

export default {
  id: 'press',
  name: 'Press Conference',
  tag: 'Take the podium and defend the indefensible, out loud',
  color: '#FF7A59',
  min: 3,
  max: 8,

  create(ctx) {
    const pairs = !!ctx.settings.pairs;
    const ids = shuffle(ctx.players().map((p) => p.id));
    // Build turns: solo = one presenter, pairs = spokesperson + spin doctor.
    const turns = [];
    if (pairs && ids.length >= 4) {
      for (let i = 0; i + 1 < ids.length; i += 2) turns.push({ spokes: ids[i], spin: ids[i + 1] });
      if (ids.length % 2) turns.push({ spokes: ids[ids.length - 1], spin: null });
    } else {
      ids.forEach((id) => turns.push({ spokes: id, spin: null }));
    }
    turns.splice(MAX_TURNS);
    const anns = sample(ANNOUNCEMENTS, turns.length);
    turns.forEach((t, i) => { t.ann = anns[i]; t.approval = 50; });

    let ti = 0;
    let phase = 'intro';
    let submitted = {}; // reporterId -> true
    let pool = []; // { text, by }
    let queue = [];
    let qi = 0;
    let cur = null; // current question { text, by, react: {clap..} }
    let options = []; // spin doctor choices
    let hint = '';
    let votes = {};
    let lastReact = {};

    const turn = () => turns[ti];
    const team = (t = turn()) => (t ? [t.spokes, t.spin].filter(Boolean) : []);
    const reporters = () => ctx.players().filter((p) => !team().includes(p.id));
    const P = (id) => ctx.player(id);

    function startTurn() {
      phase = 'intro';
      submitted = {};
      pool = [];
      qi = 0;
      cur = null;
      ctx.timer(INTRO_MS, startWrite);
      ctx.update();
    }
    function startWrite() {
      phase = 'write';
      ctx.timer(WRITE_MS, startQA);
      ctx.update();
    }
    function startQA() {
      ctx.clear();
      // interleave reporters so one person doesn't dominate
      const by = {};
      for (const q of shuffle(pool)) (by[q.by] ||= []).push(q);
      const lanes = Object.values(by);
      queue = [];
      while (lanes.some((l) => l.length)) for (const l of lanes) if (l.length) queue.push(l.shift());
      for (const b of shuffle(BACKUP_QUESTIONS)) if (queue.length < QUESTIONS_PER_TURN) queue.push({ text: b, by: null });
      queue = queue.slice(0, QUESTIONS_PER_TURN + (turn().spin ? 1 : 0));
      qi = 0;
      nextQuestion();
    }
    function nextQuestion() {
      if (qi >= QUESTIONS_PER_TURN || !queue.length) return verdict();
      hint = '';
      if (turn().spin && P(turn().spin)?.online) {
        options = queue.slice(0, 2);
        phase = 'spin';
        ctx.timer(SPIN_MS, () => chooseQuestion(0, ''));
        ctx.update();
      } else {
        chooseQuestion(0, '');
      }
    }
    function chooseQuestion(i, h) {
      const q = queue.splice(clamp(i, 0, Math.max(0, queue.length - 1)), 1)[0];
      hint = cleanText(h, 16).split(' ')[0] || '';
      cur = { ...q, react: { clap: 0, laugh: 0, ooh: 0, boo: 0 } };
      phase = 'answer';
      ctx.sfx.flash();
      ctx.timer(ANSWER_MS, endAnswer);
      ctx.update();
    }
    function endAnswer() {
      if (phase !== 'answer') return;
      qi++;
      // reporter whose question drew the most "ooh"s earns points
      if (cur.by && cur.react.ooh > 0) ctx.award(cur.by, cur.react.ooh * 40);
      nextQuestion();
    }
    function verdict() {
      phase = 'verdict';
      const a = Math.round(turn().approval);
      team().forEach((id) => ctx.award(id, a * 10));
      a >= 50 ? ctx.sfx.win() : ctx.sfx.boo();
      ctx.timer(VERDICT_MS, () => {
        ti++;
        if (ti >= turns.length) startVote();
        else startTurn();
      });
      ctx.update();
    }
    function startVote() {
      if (turns.length < 2) return ctx.end();
      phase = 'vote';
      votes = {};
      ctx.timer(VOTE_MS, finishVote);
      ctx.update();
    }
    function finishVote() {
      if (phase !== 'vote') return;
      ctx.clear();
      for (const t of Object.values(votes)) team(turns[t]).forEach((id) => ctx.award(id, 400));
      ctx.end();
    }

    // live floating reactions go straight to the TV without a full re-render
    function floatReact(key) {
      const box = document.querySelector('#pc-floats');
      if (!box) return;
      const s = document.createElement('div');
      s.className = 'pc-float';
      s.textContent = REACTS[key].e;
      s.style.left = Math.random() * 440 + 'px';
      box.appendChild(s);
      setTimeout(() => s.remove(), 2300);
      const a = Math.round(turn().approval);
      const fill = document.querySelector('#pc-fill');
      if (fill) { fill.style.height = a + '%'; fill.style.background = meterColor(a); }
      const pct = document.querySelector('#pc-pct');
      if (pct) pct.textContent = a + '%';
    }

    const podium = (t) => {
      const sp = P(t.spokes);
      const sd = t.spin && P(t.spin);
      return `<div class="pc-podium">
        <span class="tag big pc-pres-name">${esc(sp?.name)}</span>
        ${avatarSvg(sp?.avatar, 230, phase === 'verdict' ? (t.approval >= 50 ? 'cheer' : 'sad') : phase === 'answer' ? 'shock' : 'bob')}
        <div class="pc-desk"><div class="pc-mic"></div><div class="seal">PRESS</div></div>
      </div>
      ${sd ? `<div class="pc-spin">${avatarSvg(sd.avatar, 120, 'bob')}<span class="tag">${esc(sd.name)}</span><span class="lbl">Spin doctor</span></div>` : ''}`;
    };
    const meter = (a) => `<div class="pc-meter"><span class="lbl" style="color:var(--cream)">Approval</span>
      <div class="pc-tube"><div class="pc-fill" id="pc-fill" style="height:${a}%;background:${meterColor(a)}"></div></div>
      <div class="pc-pct" id="pc-pct">${a}%</div></div>`;

    return {
      start: startTurn,

      onLeave() {
        if (phase === 'answer' && !P(turn().spokes)?.online) endAnswer();
      },

      react(id, d) {
        if (phase !== 'answer' || team().includes(id)) return;
        const key = d?.r;
        if (!REACTS[key]) return;
        const now = Date.now();
        if (now - (lastReact[id] || 0) < 350) return;
        lastReact[id] = now;
        const scale = 4 / Math.max(4, reporters().length);
        turn().approval = clamp(turn().approval + REACTS[key].d * scale, 0, 100);
        cur.react[key]++;
        floatReact(key);
      },

      input(id, d) {
        if (phase === 'write' && !team().includes(id) && !submitted[id]) {
          const qs = (d.qs || []).map((q) => cleanText(q, 90)).filter(Boolean).slice(0, 2);
          if (!qs.length) return;
          qs.forEach((text) => pool.push({ text, by: id }));
          submitted[id] = true;
          ctx.sfx.pop();
          if (reporters().filter((p) => p.online).every((p) => submitted[p.id])) startQA();
        } else if (phase === 'spin' && id === turn().spin) {
          chooseQuestion(Number(d.pick) || 0, d.hint || '');
        } else if (phase === 'answer' && id === turn().spokes && d.done) {
          endAnswer();
        } else if (phase === 'vote' && votes[id] == null) {
          const t = Number(d.team);
          if (turns[t] && !team(turns[t]).includes(id)) { votes[id] = t; ctx.sfx.pop(); }
          if (ctx.players().filter((p) => p.online).every((p) => votes[p.id] != null)) finishVote();
        }
      },

      host() {
        const t = turn() || turns[turns.length - 1];
        const top = `${css}${gamePill(ctx.def, phase === 'vote' ? 'Final vote' : `Press conference ${ti + 1} of ${turns.length}`)}`;
        if (phase === 'intro') {
          return {
            k: 'intro' + ti, scene: 'intro' + ti,
            html: `${top}<div class="pc-news d slam">Breaking news</div>
              <div class="sticker pc-ann big d slam d3" data-fit="40"><span class="lbl">${esc(P(t.spokes)?.name)} announces</span>${esc(t.ann)}</div>
              <div class="h-sub" style="position:absolute;bottom:90px;width:100%">${esc(P(t.spokes)?.name)}, step up to the podium in front of the screen</div>`,
          };
        }
        if (phase === 'write') {
          return {
            k: 'write' + ti, scene: 'write' + ti,
            html: `${top}${hostTimer(ctx.remaining())}
              <div class="sticker pc-ann d" data-fit="28"><span class="lbl">The announcement</span>${esc(t.ann)}</div>
              ${podium(t)}
              <div class="pc-q sticker d" style="background:var(--panel);color:var(--cream);font-size:48px">Reporters, write your toughest questions<br><span style="font-size:30px;color:var(--soft);font-family:var(--body);font-weight:800">${esc(P(t.spokes)?.name)}, get your story straight. You'll answer out loud.</span></div>
              <div class="pc-cams" id="done"></div>`,
            live: { '#done': doneRow(reporters(), (id) => !!submitted[id], 84) },
          };
        }
        if (phase === 'spin') {
          return {
            k: `spin${ti}-${qi}`, scene: 'qa' + ti,
            html: `${top}${hostTimer(ctx.remaining())}
              <div class="sticker pc-ann d" data-fit="28"><span class="lbl">The announcement</span>${esc(t.ann)}</div>
              ${podium(t)}
              <div class="pc-q sticker d pulse" style="background:var(--panel);color:var(--cream);text-align:center">The spin doctor is picking the next question…</div>
              ${meter(Math.round(t.approval))}`,
          };
        }
        if (phase === 'answer') {
          const asker = cur.by ? P(cur.by) : null;
          return {
            k: `ans${ti}-${qi}`, scene: 'qa' + ti,
            html: `${top}${hostTimer(ctx.remaining())}
              <div class="pc-flash"></div>
              <div class="sticker pc-ann d" data-fit="28"><span class="lbl">The announcement</span>${esc(t.ann)}</div>
              ${podium(t)}
              <div class="pc-asker rise">${asker ? `${avatarSvg(asker.avatar, 70)}<span>${esc(asker.name)} asks</span>` : '<span>From the back of the room</span>'}</div>
              <div class="sticker pc-q d slam" data-fit="30">${esc(cur.text)}</div>
              <div class="pc-hint">Question ${qi + 1} of ${QUESTIONS_PER_TURN} · Reporters, react on your phones</div>
              ${meter(Math.round(t.approval))}
              <div class="pc-floats" id="pc-floats"></div>`,
            mount() { ctx.sfx.flash(); },
          };
        }
        if (phase === 'verdict') {
          const a = Math.round(t.approval);
          return {
            k: 'verdict' + ti, scene: 'verdict' + ti,
            html: `${top}
              <div class="sticker pc-ann d" data-fit="28"><span class="lbl">The announcement</span>${esc(t.ann)}</div>
              ${podium(t)}
              <div class="pc-verdict"><div class="word d slam">${verdictWord(a)}</div><div class="pct d rise d3">Final approval ${a}% · +${a * 10} points</div></div>
              ${meter(a)}`,
          };
        }
        // vote
        const counts = turns.map((_, i) => Object.values(votes).filter((v) => v === i).length);
        return {
          k: 'vote', scene: 'vote',
          html: `${top}${hostTimer(ctx.remaining())}
            <div class="h-title d slam">Who handled the press best?</div>
            <div class="pc-vote">${turns.map((tt, i) => `<div class="c rise d${i + 1}">
              <div style="display:flex">${team(tt).map((id) => avatarSvg(P(id)?.avatar, 150, 'bob')).join('')}</div>
              <span class="tag big">${team(tt).map((id) => esc(P(id)?.name)).join(' + ')}</span>
              <span style="font-size:22px;color:var(--soft);font-weight:800;max-width:380px;text-align:center">${esc(tt.ann)}</span>
              <span class="pct2">${Math.round(tt.approval)}% approval</span></div>`).join('')}</div>
            <div class="pc-cams" style="left:0;right:0" id="done"></div>`,
          live: { '#done': doneRow(ctx.players(), (id) => votes[id] != null, 70) },
        };
      },

      player(id) {
        if (phase === 'vote') {
          if (votes[id] != null) return { k: 'voted', v: 'voted' };
          return {
            k: 'vote', v: 'vote',
            options: turns.map((tt, i) => ({
              i, mine: team(tt).includes(id),
              names: team(tt).map((x) => P(x)?.name).join(' + '),
              avatar: P(tt.spokes)?.avatar, a: Math.round(tt.approval),
            })),
          };
        }
        const t = turn();
        const role = id === t.spokes ? 'spokes' : id === t.spin ? 'spin' : 'reporter';
        const base = { ann: t.ann, role, pairs: !!t.spin, spokesName: P(t.spokes)?.name };
        if (phase === 'intro') return { ...base, k: 'intro' + ti, v: 'intro' };
        if (phase === 'write') {
          if (role === 'reporter') return { ...base, k: `write${ti}-${!!submitted[id]}`, v: submitted[id] ? 'wait' : 'write' };
          return { ...base, k: 'prep' + ti, v: 'prep' };
        }
        if (phase === 'spin') {
          if (role === 'spin') return { ...base, k: `spin${ti}-${qi}`, v: 'spin', options: options.map((o) => o.text) };
          return { ...base, k: `spinw${ti}-${qi}`, v: 'spinwait' };
        }
        if (phase === 'answer') {
          if (role === 'spokes') return { ...base, k: `ans${ti}-${qi}`, v: 'answer', q: cur.text, hint, n: qi + 1, of: QUESTIONS_PER_TURN };
          if (role === 'spin') return { ...base, k: `ans${ti}-${qi}`, v: 'watch', q: cur.text };
          return { ...base, k: `ans${ti}-${qi}`, v: 'react', q: cur.text };
        }
        return { ...base, k: 'verdict' + ti, v: 'verdict', a: Math.round(t.approval) };
      },
    };
  },

  phone: {
    render(s, el, ctx) {
      const annHtml = `<span style="font-size:13px;color:#B4322A;font-weight:900;display:block">THE ANNOUNCEMENT</span>${esc(s.ann)}`;
      switch (s.v) {
        case 'intro':
          if (s.role === 'spokes') return waitView(el, ctx, { title: "You're at the podium!", sub: 'Stand up in front of the big screen. You will answer the press out loud.', mood: 'cheer', t: s.t });
          if (s.role === 'spin') return waitView(el, ctx, { title: "You're the spin doctor", sub: `You'll pick ${s.spokesName}'s questions and slip them one-word hints.`, mood: 'cheer', t: s.t });
          return waitView(el, ctx, { title: 'Breaking news', sub: `${s.spokesName} is about to face the press. Get your questions ready.`, t: s.t });
        case 'write':
          return textForm(el, ctx, {
            t: s.t, title: `Grill ${s.spokesName}`, promptHtml: annHtml,
            fields: [
              { label: 'Your toughest question', ph: 'Who approved this?', max: 90, multiline: true },
              { label: 'Backup question (optional)', ph: 'Will you be resigning?', max: 90, multiline: true, optional: true },
            ],
            button: 'Send to the press pool',
            onSubmit: (v) => ctx.send({ qs: v }),
            afterTitle: 'Questions filed', afterSub: 'Get ready to react',
          });
        case 'wait':
          return waitView(el, ctx, { title: 'Questions filed', sub: 'Waiting for the other reporters', mood: 'cheer', t: s.t });
        case 'prep':
          el.innerHTML = `${head(ctx, s.t)}<div class="ph-body grow">
            <div class="sticker ph-prompt">${annHtml}</div>
            <div class="lbl">${s.role === 'spin' ? 'Spin doctor prep' : 'Get your story straight'}</div>
            <div class="sticker dark" style="padding:16px;font-weight:800;line-height:1.5">
              ${s.role === 'spin'
                ? `• You'll see the next 2 questions early<br>• Pick the one ${esc(s.spokesName)} can handle<br>• Send a one-word hint to help them`
                : `• Answer every question out loud<br>• Stay confident, never admit fault<br>• Reporters' reactions move your approval rating`}
            </div>
            <div class="ph-center" style="padding:0"><div class="pop">${avatarSvg(ctx.me.avatar, 120, 'bob')}</div></div>
          </div>`;
          return;
        case 'spinwait':
          return waitView(el, ctx, { title: 'Spin doctor at work', sub: 'Picking the next question…', t: s.t });
        case 'spin': {
          let pick = 0;
          el.innerHTML = `${head(ctx, s.t)}<div class="ph-body grow">
            <div class="lbl">Pick ${esc(s.spokesName)}'s next question</div>
            <div class="ph-choices">${s.options.map((o, i) => `<button class="ph-choice" data-i="${i}">${esc(o)}</button>`).join('')}</div>
            <label class="ph-field"><span class="lbl">One-word hint (optional)</span><input class="field" maxlength="16" placeholder="Dolphins" id="hint" autocomplete="off"></label>
            <button class="btn ph-cta">Send it to the podium</button></div>`;
          const btns = [...el.querySelectorAll('.ph-choice')];
          const mark = () => btns.forEach((b, i) => { b.style.background = i === pick ? 'var(--amber)' : ''; });
          mark();
          btns.forEach((b) => (b.onclick = () => { pick = +b.dataset.i; mark(); }));
          const hint = el.querySelector('#hint');
          hint.oninput = () => (hint.value = hint.value.replace(/\s/g, ''));
          el.querySelector('.ph-cta').onclick = () => {
            ctx.send({ pick, hint: hint.value });
            waitView(el, ctx, { title: 'Sent', sub: 'Watch them squirm', mood: 'cheer' });
          };
          return;
        }
        case 'answer':
          el.innerHTML = `${head(ctx, s.t)}<div class="ph-body grow">
            <div class="lbl">Question ${s.n} of ${s.of} · answer out loud</div>
            <div class="sticker ph-prompt" style="font-size:22px">${esc(s.q)}</div>
            ${s.hint ? `<div class="sticker dark" style="padding:14px;text-align:center"><div class="lbl">Your spin doctor whispers</div><div class="d" style="font-size:40px;color:var(--amber)">${esc(s.hint)}</div></div>` : ''}
            <button class="btn ph-cta">I'm done answering</button></div>`;
          el.querySelector('.ph-cta').onclick = () => { ctx.send({ done: true }); waitView(el, ctx, { title: 'Nice dodge', sub: 'Next question incoming', mood: 'cheer' }); };
          return;
        case 'watch':
          return waitView(el, ctx, { title: 'Your client is speaking', sub: `"${s.q}"`, mood: 'shock', t: s.t });
        case 'react':
          el.innerHTML = `${head(ctx, s.t)}<div class="ph-body grow">
            <div class="sticker ph-prompt" style="font-size:16px">${esc(s.q)}</div>
            <div class="lbl">React as they answer · tap as much as you like</div>
            <div class="react-grid">${Object.entries(REACTS).map(([k, r]) => `<button class="react-btn" data-r="${k}">${r.e}<small>${r.label}</small></button>`).join('')}</div>
          </div>`;
          el.querySelectorAll('.react-btn').forEach((b) => {
            b.onpointerdown = (e) => { e.preventDefault(); ctx.react({ r: b.dataset.r }); navigator.vibrate?.(8); };
          });
          return;
        case 'verdict':
          if (s.role === 'reporter') return waitView(el, ctx, { title: `${s.a}% approval`, sub: `${s.spokesName}'s press conference is over`, mood: 'bob' });
          return waitView(el, ctx, { title: `${s.a}% approval`, sub: `+${s.a * 10} points`, mood: s.a >= 50 ? 'cheer' : 'sad' });
        case 'vote':
          return choiceView(el, ctx, {
            t: s.t, title: 'Who handled the press best?',
            options: s.options.map((o) => ({ id: String(o.i), disabled: o.mine, html: `<span style="flex:1">${esc(o.names)}${o.mine ? ' (you)' : ''}</span><span class="d" style="font-size:20px">${o.a}%</span>` })),
            onPick: (id) => ctx.send({ team: +id }),
          });
        case 'voted':
          return waitView(el, ctx, { title: 'Vote locked', sub: 'Counting ballots', mood: 'cheer' });
      }
    },
  },
};
