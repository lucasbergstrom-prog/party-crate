import { connect, netMode } from './shared/transport.js';
import { AVATARS, avatarSvg } from './shared/avatars.js';
import { $, esc, fitAll, onLowTick, timerHtml, cleanText } from './shared/util.js';
import { sfx, unlock, isMuted, setMuted } from './shared/sfx.js';
import { GAMES, gameById } from './games/index.js';

const MAX_PLAYERS = 8;
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';

// ---------------------------------------------------------------- room state
let saved = null;
try { saved = JSON.parse(sessionStorage.getItem('pc-host') || 'null'); } catch {}

const newCode = () => Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
const room = {
  code: saved?.code || newCode(),
  players: (saved?.players || []).map((p) => ({ ...p, peer: null, online: false })),
  vip: saved?.vip || null,
  phase: 'lobby', // lobby | game | results
  gameId: null,
  game: null,
  settings: saved?.settings || { pairs: false },
  results: null,
};

const save = () => {
  try {
    sessionStorage.setItem('pc-host', JSON.stringify({
      code: room.code, vip: room.vip, settings: room.settings,
      players: room.players.map(({ id, name, avatar, score }) => ({ id, name, avatar, score })),
    }));
  } catch {}
};

const byPeer = (peer) => room.players.find((p) => p.peer === peer);
const byId = (id) => room.players.find((p) => p.id === id);
const pub = (p) => ({ id: p.id, name: p.name, avatar: p.avatar, online: p.online });

// After a host refresh everyone starts offline: give the saved VIP a moment to reconnect.
const bootAt = Date.now();
const VIP_GRACE = 8000;
setTimeout(() => { fixVip(); schedule(); }, VIP_GRACE + 100);

function fixVip() {
  const v = byId(room.vip);
  if (v && !v.online && Date.now() - bootAt < VIP_GRACE) return;
  if (!v || !v.online) room.vip = (room.players.find((p) => p.online) || room.players[0])?.id || null;
}

// ---------------------------------------------------------------- game context
let timer = null;
let deadline = null;
let roundPoints = {};

function makeCtx(def) {
  return {
    def,
    settings: room.settings,
    players: () => room.players.map(pub),
    player: (id) => { const p = byId(id); return p ? pub(p) : null; },
    timer(ms, fn) {
      clearTimeout(timer);
      deadline = Date.now() + ms;
      timer = setTimeout(() => { deadline = null; fn(); }, ms);
    },
    clear() { clearTimeout(timer); deadline = null; },
    remaining: () => (deadline ? Math.max(0, deadline - Date.now()) : null),
    deadline: () => deadline,
    award(id, pts) {
      const p = byId(id);
      if (!p || !pts) return;
      p.score += pts;
      roundPoints[id] = (roundPoints[id] || 0) + pts;
    },
    update: () => schedule(),
    end: () => endGame(),
    sfx,
  };
}

function startGame(id) {
  const def = gameById(id);
  if (!def || room.phase === 'game') return;
  const n = room.players.length;
  if (n < def.min) return flashStatus(`${def.name} needs at least ${def.min} players`);
  unlock();
  roundPoints = {};
  room.gameId = id;
  room.phase = 'game';
  room.game = def.create(makeCtx(def));
  room.game.start();
  sfx.whoosh();
  schedule();
}

function endGame() {
  clearTimeout(timer);
  deadline = null;
  const def = gameById(room.gameId);
  room.results = {
    game: def,
    rows: room.players
      .map((p) => ({ ...pub(p), got: roundPoints[p.id] || 0, total: p.score }))
      .sort((a, b) => b.got - a.got || b.total - a.total),
  };
  room.phase = 'results';
  room.game = null;
  sfx.win();
  save();
  schedule();
}

function backToLobby() {
  room.phase = 'lobby';
  room.gameId = null;
  room.results = null;
  schedule();
}

// ---------------------------------------------------------------- networking
let net;
const lastSent = new Map();

function phoneState(p) {
  if (room.phase === 'game' && room.game) {
    try { return room.game.player(p.id); } catch (e) {
      console.error(e);
      return { k: 'oops', v: 'wait', title: 'Hang tight', sub: 'Watch the big screen' };
    }
  }
  if (room.phase === 'results') {
    const i = room.results.rows.findIndex((r) => r.id === p.id);
    return { k: 'results', v: 'results', rank: i + 1, of: room.results.rows.length, got: room.results.rows[i]?.got || 0, total: p.score, vip: room.vip === p.id };
  }
  return {
    k: 'lobby', v: 'lobby', vip: room.vip === p.id, count: room.players.length,
    pairs: room.settings.pairs,
    vipName: byId(room.vip)?.name || '',
  };
}

function sendTo(peer, s, me) {
  const dl = s?.timed === false ? null : deadline;
  const body = { ...s, dl, me, game: room.gameId };
  const key = JSON.stringify(body);
  if (lastSent.get(peer) === key) return;
  lastSent.set(peer, key);
  net.send({ t: 'state', s: { ...body, t: dl ? dl - Date.now() : null } }, peer);
}

function pickState() {
  return { k: 'pick', v: 'pick', taken: room.players.map((p) => p.avatar), timed: false };
}

const lobbyPeers = new Set(); // connected peers that have not joined yet

function broadcast() {
  for (const p of room.players) {
    if (!p.online || !p.peer) continue;
    sendTo(p.peer, phoneState(p), { id: p.id, name: p.name, avatar: p.avatar });
  }
  for (const peer of lobbyPeers) sendTo(peer, pickState(), null);
}

function onMessage(m, peer) {
  if (!m || typeof m !== 'object') return;
  const p = byPeer(peer);
  if (m.t === 'join') return handleJoin(m, peer);
  if (m.t === 'hello') { lastSent.delete(peer); if (!p) lobbyPeers.add(peer); schedule(); return; }
  if (!p) return;
  if (m.t === 'in' && room.phase === 'game' && room.game) {
    try { room.game.input(p.id, m.d || {}); } catch (e) { console.error(e); }
    schedule();
  } else if (m.t === 'lobby' && p.id === room.vip) {
    const d = m.d || {};
    if (d.start && room.phase === 'lobby') startGame(d.start);
    if (typeof d.pairs === 'boolean') { room.settings.pairs = d.pairs; save(); schedule(); }
    if (d.again && room.phase === 'results') backToLobby();
  } else if (m.t === 'react' && room.phase === 'game' && room.game?.react) {
    room.game.react(p.id, m.d);
  }
}

function handleJoin(m, peer) {
  const token = cleanText(m.token, 40);
  const reply = (err) => net.send({ t: 'err', m: err }, peer);
  if (!token) return reply('Something went wrong. Reload and try again.');
  let p = byId(token);
  if (p) {
    // a phone that moved from the relay to a direct connection may still have a join in flight on the
    // relay; never trade a live direct connection for that late copy
    if (p.online && p.peer && net.kindOf(p.peer) === 'p2p' && net.kindOf(peer) === 'relay') return;
    if (p.peer && p.peer !== peer) lastSent.delete(p.peer);
    p.peer = peer;
    p.online = true;
  } else {
    const name = cleanText(m.name, 12);
    const avatar = Number(m.avatar);
    if (!name) return reply('Enter a name');
    if (room.phase === 'game') return reply('A game is in progress. You can join when it ends.');
    if (room.players.length >= MAX_PLAYERS) return reply('This room is full (8 players)');
    if (!(avatar >= 0 && avatar < AVATARS.length)) return reply('Pick a character');
    if (room.players.some((q) => q.avatar === avatar)) return reply('Someone just grabbed that character. Pick another.');
    let finalName = name;
    let n = 2;
    while (room.players.some((q) => q.name.toLowerCase() === finalName.toLowerCase())) finalName = `${name.slice(0, 10)} ${n++}`;
    p = { id: token, peer, name: finalName, avatar, score: 0, online: true };
    room.players.push(p);
    sfx.join();
  }
  lobbyPeers.delete(peer);
  lastSent.delete(peer);
  fixVip();
  save();
  schedule();
}

// ---------------------------------------------------------------- rendering
const stage = $('#stage');
const main = $('#main');
const wipe = $('#wipe');
let scheduled = false;
function schedule() {
  if (scheduled) return;
  scheduled = true;
  queueMicrotask(() => { scheduled = false; render(); broadcast(); });
}

let current = { k: null, scene: null };
const liveCache = new Map();
let wiping = false;

function hostView() {
  if (room.phase === 'game' && room.game) {
    try {
      const v = room.game.host();
      return { ...v, k: `${room.gameId}:${v.k}`, scene: `${room.gameId}:${v.scene || v.k}` };
    } catch (e) {
      console.error(e);
      return { k: 'oops', html: '<div class="boot d">One moment…</div>' };
    }
  }
  if (room.phase === 'results') return resultsView();
  return lobbyView();
}

function applyLive(v) {
  if (!v.live) return;
  for (const [sel, html] of Object.entries(v.live)) {
    const el = main.querySelector(sel);
    if (!el) continue;
    if (liveCache.get(el) !== html) { liveCache.set(el, html); el.innerHTML = html; fitAll(el); }
  }
}

function paint(v) {
  try { main._cleanup?.(); } catch {}
  main._cleanup = null;
  liveCache.clear();
  main.innerHTML = v.html;
  current = { k: v.k, scene: v.scene || v.k };
  fitAll(main);
  applyLive(v);
  try { v.mount?.(main); } catch (e) { console.error(e); }
}

function render() {
  document.body.style.setProperty('--accent', room.gameId ? gameById(room.gameId).color : 'var(--amber)');
  $('#hud').classList.toggle('hidden', room.phase === 'lobby');
  $('#hud-code').textContent = room.code;
  if (wiping) return;
  const v = hostView();
  if (v.k === current.k) { applyLive(v); v.patch?.(main); return; }
  const scene = v.scene || v.k;
  if (current.k && scene !== current.scene && !document.hidden) {
    wiping = true;
    wipe.style.background = room.gameId ? gameById(room.gameId).color : 'var(--amber)';
    wipe.className = 'wipe in';
    sfx.whoosh();
    setTimeout(() => {
      wiping = false;
      paint(hostView());
      wipe.className = 'wipe out';
      setTimeout(() => { if (wipe.className === 'wipe out') wipe.className = 'wipe'; }, 450);
    }, 330);
  } else {
    paint(v);
  }
}

// ---------- lobby
function joinUrl() {
  const u = new URL('play.html', location.href);
  if (netMode() !== 'auto') u.searchParams.set('net', netMode());
  u.hash = room.code;
  return u.toString();
}

function qrSvg(text) {
  try {
    const q = window.qrcode(0, 'M');
    q.addData(text);
    q.make();
    return q.createSvgTag({ cellSize: 6, margin: 0, scalable: true });
  } catch { return ''; }
}

function slotHtml(p) {
  if (!p) return `<div class="slot empty"><div class="slot-q d">?</div><div class="ped"></div><div class="tag ghost">open</div></div>`;
  return `<div class="slot ${p.online ? '' : 'off'}">
    <div class="pop">${avatarSvg(p.avatar, 150, p.online ? 'bob' : 'sad')}</div>
    <div class="ped"></div>
    <div class="tag">${esc(p.name)}${p.id === room.vip ? ' <span class="vip">★</span>' : ''}</div>
    ${p.online ? '' : '<div class="off-note">reconnecting</div>'}
  </div>`;
}

function lobbyView() {
  const n = room.players.length;
  const vip = byId(room.vip);
  const url = joinUrl();
  const shortUrl = url.replace(/^https?:\/\//, '').replace(/#.*$/, '');
  const slots = {};
  for (let i = 0; i < MAX_PLAYERS; i++) slots[`#slot-${i}`] = slotHtml(room.players[i]);
  return {
    k: 'room:lobby',
    html: `<div class="lobby">
      <div class="lob-left">
        <div class="logo-big">${logoSvg(560)}</div>
        <div class="sticker join-card tilt-l rise">
          <div class="qr">${qrSvg(url)}</div>
          <div class="jc-text">
            <div class="d jc-title">Scan to join</div>
            <div class="jc-url">${esc(shortUrl)}</div>
            <div class="lbl" style="color:#6b5a95;margin-top:18px">Room code</div>
            <div class="code-tiles">${room.code.split('').map((c, i) => `<span class="tile pop d${i + 1}">${c}</span>`).join('')}</div>
          </div>
        </div>
      </div>
      <div class="lob-right">
        <div class="lob-head"><span class="d">Players</span><span class="sticker count d" id="lob-count"></span></div>
        <div class="slots">${Array.from({ length: MAX_PLAYERS }, (_, i) => `<div id="slot-${i}"></div>`).join('')}</div>
      </div>
      <div class="games" id="games"></div>
      <div class="status d" id="lob-status"></div>
    </div>`,
    live: {
      ...slots,
      '#lob-count': `${n} / ${MAX_PLAYERS}`,
      '#games': GAMES.map((g) => `
        <button class="gcard ${n < g.min ? 'locked' : ''}" data-game="${g.id}" style="--gc:${g.color}">
          <span class="gname d">${esc(g.name)}</span>
          <span class="gtag">${esc(g.tag)}</span>
          <span class="gmeta">${g.min}–${g.max} players${g.id === 'press' ? ` · <span class="mode" data-pairs>${room.settings.pairs ? 'Pairs' : 'Solo'} mode</span>` : ''}</span>
        </button>`).join(''),
      '#lob-status': statusMsg || (n === 0
        ? 'Grab your phones and scan the code'
        : n < 2 ? 'Waiting for more players…'
        : `${esc(vip?.name || 'The VIP')} is the VIP · pick a game on your phone, or click one here`),
    },
    mount(el) {
      el.querySelector('#games').addEventListener('click', (e) => {
        if (e.target.closest('[data-pairs]')) { room.settings.pairs = !room.settings.pairs; save(); schedule(); return; }
        const c = e.target.closest('[data-game]');
        if (c) startGame(c.dataset.game);
      });
    },
  };
}

let statusMsg = '';
let statusT = null;
function flashStatus(msg) {
  statusMsg = esc(msg);
  clearTimeout(statusT);
  statusT = setTimeout(() => { statusMsg = ''; schedule(); }, 3500);
  sfx.boo();
  schedule();
}

// ---------- results
function resultsView() {
  const { game, rows } = room.results;
  const top = rows.slice(0, 3);
  const order = [1, 0, 2].filter((i) => top[i]);
  const heights = [300, 220, 160];
  return {
    k: 'room:results', scene: 'room:results',
    html: `<div class="results">
      <div class="res-title d slam">${esc(game.name)} · final scores</div>
      <div class="podium">
        ${order.map((i) => `<div class="pod rise d${i + 2}">
          <div>${avatarSvg(top[i].avatar, i === 0 ? 190 : 150, i === 0 ? 'cheer' : 'bob')}</div>
          <div class="tag big">${esc(top[i].name)}</div>
          <div class="pod-block d" style="height:${heights[i]}px;background:${['var(--amber)', 'var(--lav)', 'var(--coral)'][i]}">
            <span class="pod-place">${i + 1}</span><span class="pod-pts">+${top[i].got.toLocaleString()}</span>
          </div>
        </div>`).join('')}
      </div>
      <div class="res-list">
        ${rows.map((r, i) => `<div class="res-row rise d${Math.min(i + 1, 8)}">
          <span class="d res-rank">${i + 1}</span>${avatarSvg(r.avatar, 56)}<span class="res-name">${esc(r.name)}</span>
          <span class="res-got d">+${r.got.toLocaleString()}</span><span class="res-total">${r.total.toLocaleString()} total</span>
        </div>`).join('')}
      </div>
      <button class="btn res-again" id="again" style="width:auto">Back to games</button>
    </div>`,
    mount(el) { el.querySelector('#again').onclick = backToLobby; },
  };
}

export function logoSvg(w = 300) {
  const h = Math.round(w * 0.24);
  return `<svg width="${w}" height="${h}" viewBox="0 0 250 60" style="transform:rotate(-3deg);overflow:visible" aria-label="party crate">
    <text x="7" y="50" font-family="Lilita One" font-size="50" fill="#160B2E">party crate</text>
    <text x="2" y="45" font-family="Lilita One" font-size="50" fill="#FFB21E" stroke="#160B2E" stroke-width="3" paint-order="stroke">party crate</text>
  </svg>`;
}

// ---------------------------------------------------------------- boot
function fit() {
  const s = Math.min(innerWidth / 1920, innerHeight / 1080);
  stage.style.transform = `translate(-50%, -50%) scale(${s})`;
}
addEventListener('resize', fit);
fit();

$('#mute').onclick = () => { setMuted(!isMuted()); $('#mute').textContent = isMuted() ? 'Sound off' : 'Sound on'; };
$('#mute').textContent = isMuted() ? 'Sound off' : 'Sound on';
onLowTick(() => sfx.tick());
addEventListener('pointerdown', unlock, { once: true });

async function boot() {
  main.innerHTML = `<div class="boot d">Opening the crate…</div>`;
  // Peers that arrive while we check the code; greeted once the room opens.
  const early = new Set();
  try {
    // Codes are random, so another party could already be using this one. Listen quietly for a
    // moment: any other big screen in the room greets newcomers with {t:'host'}. If one does,
    // pick a fresh code and try again.
    for (let tries = 0; ; tries++) {
      net = await connect(room.code);
      early.clear();
      net.onJoin((peer) => early.add(peer));
      net.onLeave((peer) => early.delete(peer));
      const taken = await new Promise((res) => {
        const t = setTimeout(() => res(false), 2500);
        net.onMessage((m) => { if (m?.t === 'host') { clearTimeout(t); res(true); } });
      });
      if (!taken || tries >= 5) break;
      console.info(`[room] code ${room.code} is in use by another party; picking a new one`);
      net.only('none'); // leave every connection for that code
      room.code = newCode();
      room.players = []; // their phones were connected to the old code
      room.vip = null;
      save();
    }
  } catch (e) {
    console.error(e);
    const fix = e.insecure
      ? `This address isn't secure, so phones can't connect. Open the <b>https://</b> address that serve.py prints instead.`
      : `Check your internet connection and reload.`;
    main.innerHTML = `<div class="boot"><div class="d" style="font-size:64px">Couldn't start the room</div><p style="font-size:28px;max-width:1100px;margin:0 auto">${fix}</p></div>`;
    return;
  }
  const label = { p2p: 'direct', relay: 'relay', local: 'local tabs' };
  $('#netinfo').textContent = 'Connection: ' + net.kinds.map((k) => label[k]).join(' + ');
  const greet = (peer) => {
    net.send({ t: 'host', code: room.code }, peer);
    if (!byPeer(peer)) lobbyPeers.add(peer);
    lastSent.delete(peer);
    schedule();
  };
  net.onJoin(greet);
  net.onLeave((peer) => {
    lobbyPeers.delete(peer);
    lastSent.delete(peer);
    const p = byPeer(peer);
    if (p) { p.online = false; p.peer = null; fixVip(); room.game?.onLeave?.(p.id); schedule(); }
  });
  net.onMessage((m, from) => m?.t !== 'host' && onMessage(m, from)); // ignore greetings from other big screens
  early.forEach(greet);
  early.clear();
  // Reacts arrive often (Press Conference); keep them off the state path.
  schedule();
}
boot();

window.__room = room; // handy for debugging in the console
