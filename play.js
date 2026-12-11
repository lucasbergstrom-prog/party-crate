import { connect, netMode } from './shared/transport.js';
import { AVATARS, avatarSvg } from './shared/avatars.js';
import { $, esc } from './shared/util.js';
import { GAMES, gameById } from './games/index.js';

const app = $('#app');
const LS = 'pc-player';
// Real phones keep their seat across reloads (localStorage). Local test tabs share one browser, so each tab keeps its own.
const box = () => (netMode() === 'local' ? sessionStorage : localStorage);
const load = () => { try { return JSON.parse(box().getItem(LS) || 'null'); } catch { return null; } };
const store = (v) => { try { box().setItem(LS, JSON.stringify(v)); } catch {} };

let code = (location.hash.slice(1) || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
let saved = load();
let me = { token: saved?.token || crypto.randomUUID?.() || String(Math.random()).slice(2), name: saved?.name || '', avatar: null };
let net = null;
let hostId = null;
let joined = false;
let picked = null;
let lastKey = null;
let hostTimeout = null;

const send = (m) => hostId && net.send(m, hostId);

// ---------------------------------------------------------------- screens
function logo() {
  return `<svg width="190" height="46" viewBox="0 0 250 60" class="ph-logo" aria-label="party crate"><text x="6" y="50" font-family="Lilita One" font-size="50" fill="#160B2E">party crate</text><text x="2" y="46" font-family="Lilita One" font-size="50" fill="#FFB21E" stroke="#160B2E" stroke-width="3" paint-order="stroke">party crate</text></svg>`;
}

function nameScreen(err = '') {
  lastKey = 'name';
  app.innerHTML = `
    <div class="ph-body grow">
      ${logo()}
      <div class="lbl">Room code</div>
      <div class="code-in">${[0, 1, 2, 3].map((i) => `<input class="tile d" maxlength="1" inputmode="text" autocapitalize="characters" autocomplete="off" aria-label="Code letter ${i + 1}" value="${code[i] || ''}">`).join('')}</div>
      <label class="ph-field"><span class="lbl">Your name</span>
        <input class="field" id="name" maxlength="12" placeholder="Sam" autocomplete="nickname" enterkeyhint="go" value="${esc(me.name)}"></label>
      <div class="ph-hint">12 characters max</div>
      <div class="err" role="alert">${esc(err)}</div>
      <button class="btn ph-cta" id="next">Next</button>
    </div>`;
  const boxes = [...app.querySelectorAll('.code-in input')];
  boxes.forEach((b, i) => {
    b.addEventListener('input', () => {
      b.value = b.value.toUpperCase().replace(/[^A-Z]/g, '').slice(-1);
      if (b.value && boxes[i + 1]) boxes[i + 1].focus();
      if (b.value && !boxes[i + 1]) $('#name').focus();
      app.querySelector('.err').textContent = '';
    });
    b.addEventListener('keydown', (e) => { if (e.key === 'Backspace' && !b.value && boxes[i - 1]) boxes[i - 1].focus(); });
  });
  const go = () => {
    const c = boxes.map((b) => b.value).join('');
    const n = $('#name').value.trim();
    const err = app.querySelector('.err');
    if (c.length !== 4) { err.textContent = 'Enter the 4-letter room code'; boxes[c.length]?.focus(); return; }
    if (!n) { err.textContent = 'Enter a name'; $('#name').focus(); return; }
    me.name = n;
    if (c !== code || !net) { code = c; history.replaceState(null, '', location.pathname + location.search + '#' + c); }
    start();
  };
  $('#next').onclick = go;
  $('#name').addEventListener('keydown', (e) => e.key === 'Enter' && go());
  (code.length === 4 ? $('#name') : boxes[Math.min(code.length, 3)]).focus();
}

function busy(title, sub = '') {
  lastKey = 'busy';
  app.innerHTML = `<div class="ph-center grow">
    <div class="spinner"></div><div class="d ph-title">${esc(title)}</div>${sub ? `<div class="ph-sub">${esc(sub)}</div>` : ''}</div>`;
}

let pickTaken = new Set();
function pickScreen(s) {
  pickTaken = new Set(s.taken);
  const taken = pickTaken;
  if (picked == null || taken.has(picked)) picked = AVATARS.find((a) => !taken.has(a.id))?.id ?? 0;
  const draw = () => {
    const taken = pickTaken;
    if (taken.has(picked)) picked = AVATARS.find((x) => !taken.has(x.id))?.id ?? 0;
    const a = AVATARS[picked];
    app.querySelector('.pick-hero').innerHTML = `<div class="pop" style="--c:${a.color}">${avatarSvg(a.id, 128, 'bob')}</div><div class="d hero-name">${esc(a.name)}</div><div class="ph-sub sm">${esc(a.bio)}</div>`;
    app.querySelectorAll('.pick-grid button').forEach((b) => {
      const id = +b.dataset.id;
      b.classList.toggle('on', id === picked);
      b.classList.toggle('taken', taken.has(id));
      b.disabled = taken.has(id);
    });
  };
  if (lastKey !== 'pick') {
    lastKey = 'pick';
    app.innerHTML = `<div class="ph-body grow">
      <div class="lbl">Pick your buddy, ${esc(me.name)}</div>
      <div class="pick-hero"></div>
      <div class="pick-grid">${AVATARS.map((a) => `<button data-id="${a.id}" aria-label="${a.name}">${avatarSvg(a.id, 52)}</button>`).join('')}</div>
      <div class="err" role="alert"></div>
      <button class="btn ph-cta" id="join">Join game</button>
    </div>`;
    app.querySelector('.pick-grid').onclick = (e) => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      picked = +b.dataset.id;
      draw();
    };
    $('#join').onclick = () => {
      me.avatar = picked;
      $('#join').disabled = true;
      $('#join').textContent = 'Joining…';
      lastJoin = { t: 'join', token: me.token, name: me.name, avatar: picked };
      send(lastJoin);
    };
  }
  draw();
}

function lobbyScreen(s) {
  const key = `lobby:${s.vip}:${s.pairs}:${s.vipName}`;
  if (key === lastKey) return;
  lastKey = key;
  const top = `<div class="ph-center"><div class="pop">${avatarSvg(s.me.avatar, 132, 'bob')}</div>
    <div class="d ph-title">You're in, ${esc(s.me.name)}</div></div>`;
  if (!s.vip) {
    app.innerHTML = `<div class="ph-body grow center">${top}<div class="ph-sub">Waiting for ${esc(s.vipName || 'the VIP')} to pick a game</div></div>`;
    return;
  }
  app.innerHTML = `<div class="ph-body grow">
    <div class="ph-me">${avatarSvg(s.me.avatar, 54, 'bob')}<div><div class="d" style="font-size:22px">${esc(s.me.name)}</div><div class="vip-chip">★ You're the VIP</div></div></div>
    <div class="lbl">Pick a game</div>
    <div class="ph-games">${GAMES.map((g, i) => `<button class="ph-game rise d${i + 1}" data-g="${g.id}" style="--gc:${g.color}">
      <span class="d">${esc(g.name)}</span><small>${esc(g.tag)}</small>
      ${g.id === 'press' ? `<span class="mode-toggle" data-pairs role="switch" aria-checked="${s.pairs}">${s.pairs ? 'Pairs' : 'Solo'} mode · tap to switch</span>` : ''}
    </button>`).join('')}</div>
    <div class="err" role="alert"></div>
  </div>`;
  app.querySelector('.ph-games').onclick = (e) => {
    if (e.target.closest('[data-pairs]')) { send({ t: 'lobby', d: { pairs: !s.pairs } }); return; }
    const b = e.target.closest('[data-g]');
    if (b) send({ t: 'lobby', d: { start: b.dataset.g } });
  };
}

function resultsScreen(s) {
  const key = 'results:' + s.vip;
  if (key === lastKey) return;
  lastKey = key;
  const place = ['1st', '2nd', '3rd'][s.rank - 1] || `${s.rank}th`;
  app.innerHTML = `<div class="ph-body grow center">
    <div class="ph-center">
      <div class="pop">${avatarSvg(s.me.avatar, 150, s.rank === 1 ? 'cheer' : 'bob')}</div>
      <div class="d ph-title big">${place} place</div>
      <div class="ph-sub">+${s.got.toLocaleString()} this game · ${s.total.toLocaleString()} total</div>
    </div>
    ${s.vip ? `<button class="btn ph-cta" id="again">Back to games</button>` : `<div class="ph-sub sm">The VIP picks what's next</div>`}
  </div>`;
  if (s.vip) $('#again').onclick = () => send({ t: 'lobby', d: { again: true } });
}

function gameScreen(s) {
  const def = gameById(s.game);
  if (!def) return;
  const key = `g:${s.game}:${s.k}`;
  const ctx = {
    me: s.me,
    game: def,
    send: (d) => send({ t: 'in', d }),
    react: (d) => send({ t: 'react', d }),
  };
  document.body.style.setProperty('--accent', def.color);
  if (key !== lastKey) {
    lastKey = key;
    navigator.vibrate?.(25);
    try { app._cleanup?.(); } catch {}
    app._cleanup = null;
    app.innerHTML = '';
    app.scrollTop = 0;
    def.phone.render(s, app, ctx);
  } else {
    def.phone.live?.(s, app, ctx);
  }
}

function onState(s) {
  if (s.v === 'pick') {
    if (saved?.code === code && saved.token === me.token && !joined && saved.avatar != null) return; // auto-rejoin in flight
    return pickScreen(s);
  }
  if (s.me) {
    joined = true;
    me.avatar = s.me.avatar;
    store({ code, token: me.token, name: s.me.name, avatar: s.me.avatar });
    saved = load();
    keepAwake();
  }
  document.body.style.setProperty('--accent', 'var(--amber)');
  if (s.v === 'lobby' || s.v === 'results') { try { app._cleanup?.(); } catch {} app._cleanup = null; }
  if (s.v === 'lobby') return lobbyScreen(s);
  if (s.v === 'results') return resultsScreen(s);
  return gameScreen(s);
}

// ---------------------------------------------------------------- connection
// The big screen may answer over direct peer-to-peer and over the relay. Prefer direct. If the relay
// answers first, wait briefly for direct; if direct still isn't there, play over the relay but keep
// listening for direct a while longer and switch to it quietly when it shows up.
let viaKind = null;
let lastJoin = null;
let relayHost = null;
let relayWait = null;
let p2pGiveUp = null;
function foundHost(from, settle = false) {
  const kind = net.kindOf(from);
  if (!viaKind) {
    if (kind === 'relay' && net.kinds.includes('p2p') && !settle) {
      relayHost = from;
      relayWait ??= setTimeout(() => { if (!viaKind && relayHost) foundHost(relayHost, true); }, 2500);
      return;
    }
    viaKind = kind;
    clearTimeout(relayWait);
    if (kind === 'p2p') net.only('p2p');
    else if (net.kinds.includes('p2p')) p2pGiveUp = setTimeout(() => viaKind === 'relay' && net.only('relay'), 20000);
  } else if (kind !== viaKind) {
    if (!(kind === 'p2p' && viaKind === 'relay')) return;
    viaKind = 'p2p'; // upgrade
    clearTimeout(p2pGiveUp);
    net.only('p2p');
  }
  hostId = from;
  clearTimeout(hostTimeout);
  if (saved?.code === code && saved.token === me.token && saved.avatar != null) {
    send({ t: 'join', token: me.token, name: saved.name, avatar: saved.avatar });
  } else if (lastJoin) {
    send(lastJoin); // switched connection while a join was on its way: send it again on this one
  } else {
    send({ t: 'hello' }); // anything the host sent while we were still choosing a connection was ignored
  }
}

async function start() {
  busy('Finding room ' + code, 'Make sure the big screen is open');
  if (!net) {
    try { net = await connect(code); } catch (e) {
      console.error(e);
      nameScreen(e.insecure
        ? "This link isn't secure, so the game can't connect. Scan the QR code on the big screen again."
        : "Couldn't connect. Check your internet and try again.");
      return;
    }
    window.__net = net; // handy for debugging in the console
    net.onMessage((m, from) => {
      if (!m || typeof m !== 'object') return;
      if (m.t === 'host') return foundHost(from);
      if (from !== hostId) return;
      if (m.t === 'state') onState(m.s);
      if (m.t === 'err') {
        if (lastKey === 'pick') {
          app.querySelector('.err').textContent = m.m;
          const j = $('#join'); if (j) { j.disabled = false; j.textContent = 'Join game'; }
        } else {
          // auto-rejoin failed (e.g. host started a new room): start fresh
          saved = null; store(null); joined = false;
          lastKey = null;
          nameScreen(m.m);
        }
      }
    });
    net.onLeave((p) => {
      if (p === hostId) { hostId = null; busy('Lost the big screen', 'Reconnecting when it comes back…'); lastKey = 'busy'; }
    });
  } else if (hostId) {
    // already connected (e.g. name screen shown after an error): ask for the picker again
    send({ t: 'hello' });
  }
  clearTimeout(hostTimeout);
  hostTimeout = setTimeout(() => {
    if (!hostId) nameScreen(`Can't find room ${code}. Check the code and that the big screen is open.`);
  }, 15000);
}

let wakeLock = null;
async function keepAwake() {
  try { if (!wakeLock && navigator.wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.onrelease = () => (wakeLock = null); } } catch {}
}
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && joined && keepAwake());

// ---------------------------------------------------------------- boot
if (saved?.code && saved.code === code && saved.token) {
  me.name = saved.name;
  start();
} else {
  nameScreen();
}
