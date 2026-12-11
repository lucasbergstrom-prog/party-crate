// Networking behind one small interface:
//   net.send(data, toPeerId?), net.onMessage(fn(data, from)), net.onJoin(fn(id)), net.onLeave(fn(id)),
//   net.kinds, net.kindOf(peerId), net.only(kind)
//
// Transports ("kinds"):
//   p2p    WebRTC peer-to-peer via Trystero (handshake over public Nostr relays). Fast, but needs a
//          browser with WebRTC on a secure page; some TV browsers can't do it.
//   relay  Messages pass through free public MQTT brokers over WebSocket. Works in nearly any browser,
//          a little slower. Two brokers are used at once, so one going down doesn't end the game.
//   local  BroadcastChannel: tabs of one browser only (dev/testing).
//
// Default ("auto"): use p2p when this browser supports it, plus relay. The host listens on both; a phone
// takes whichever the host answers on (preferring p2p) and drops the other (see play.js).
// Force one with ?net=p2p | relay | local.
// Peer ids are prefixed with their kind ("p2p:abc"), so one id space covers every transport.

const TRYSTERO = 'https://cdn.jsdelivr.net/npm/trystero@0.21.8/+esm';
const MQTT = 'https://cdn.jsdelivr.net/npm/mqtt@5.17.0/dist/mqtt.esm.js';
const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
const APP_ID = 'partycrate-v1-9f3c2a';

export const netMode = () => {
  const m = new URLSearchParams(location.search).get('net');
  return ['local', 'p2p', 'relay'].includes(m) ? m : 'auto';
};

// WebRTC signalling needs WebCrypto, which browsers only allow on https:// (or localhost).
export const rtcOK = () =>
  typeof RTCPeerConnection === 'function' && window.isSecureContext && !!window.crypto?.subtle;
export const insecure = () => !rtcOK();

const newId = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);

function localNet(code, out) {
  const id = newId();
  const ch = new BroadcastChannel('partycrate-' + code);
  const peers = new Set();
  ch.onmessage = (e) => {
    const m = e.data;
    if (!m || m.from === id || (m.to && m.to !== id)) return;
    if (m.k === 'hi') {
      if (!peers.has(m.from)) { peers.add(m.from); out.join(m.from); }
      if (!m.to) ch.postMessage({ k: 'hi', from: id, to: m.from });
    } else if (m.k === 'bye') {
      if (peers.delete(m.from)) out.leave(m.from);
    } else {
      out.msg(m.d, m.from);
    }
  };
  ch.postMessage({ k: 'hi', from: id });
  const leave = () => { ch.postMessage({ k: 'bye', from: id }); ch.close(); };
  addEventListener('pagehide', () => ch.postMessage({ k: 'bye', from: id }));
  return { send: (d, to) => ch.postMessage({ k: 'm', from: id, to, d }), leave };
}

async function p2pNet(code, out) {
  if (!rtcOK()) throw Object.assign(new Error('insecure context'), { insecure: true });
  const { joinRoom } = await import(TRYSTERO);
  const room = joinRoom({ appId: APP_ID }, 'room-' + code);
  const [send, get] = room.makeAction('m');
  room.onPeerJoin((p) => out.join(p));
  room.onPeerLeave((p) => out.leave(p));
  get((d, from) => out.msg(d, from));
  addEventListener('pagehide', () => room.leave());
  return { send: (d, to) => send(d, to ?? null), leave: () => room.leave() };
}

async function relayNet(code, out) {
  const mod = await import(MQTT);
  const mqtt = mod.default || mod;
  const id = newId();
  const base = `${APP_ID}/${code}`;
  const ALL = base + '/all';
  const ME = base + '/to/' + id;
  const bye = JSON.stringify({ k: 'bye', f: id });

  const peers = new Map(); // peer id -> Set of broker indexes we can currently hear it on
  const seen = new Set(); // recent message ids, to drop the copy from the second broker
  const seenOrder = [];
  const outSeq = {}; // per channel ("*" or peer id) counter for messages we send
  const inState = new Map(); // "from>channel" -> { next, buf: Map(seq -> data), timer }
  const clients = [];

  const hear = (p, b) => {
    let s = peers.get(p);
    if (!s) { s = new Set(); peers.set(p, s); s.add(b); out.join(p); return; }
    s.add(b);
  };
  const lose = (p, b) => {
    const s = peers.get(p);
    if (!s) return;
    s.delete(b);
    if (!s.size) { peers.delete(p); for (const k of inState.keys()) if (k.startsWith(p + '>')) inState.delete(k); out.leave(p); }
  };

  // Deliver each sender's messages in the order they were sent. A message that arrives early waits
  // briefly for the ones before it; if one of those was lost, we skip ahead rather than stall.
  const deliver = (from, chan, seq, d) => {
    const key = from + '>' + chan;
    let st = inState.get(key);
    if (!st) { st = { next: seq, buf: new Map(), timer: null }; inState.set(key, st); }
    if (seq < st.next) return;
    st.buf.set(seq, d);
    const flush = () => {
      while (st.buf.has(st.next)) { const x = st.buf.get(st.next); st.buf.delete(st.next); st.next++; out.msg(x, from); }
      clearTimeout(st.timer); st.timer = null;
      if (st.buf.size) {
        st.timer = setTimeout(() => { st.next = Math.min(...st.buf.keys()); flush(); }, 600);
      }
    };
    flush();
  };

  const onPacket = (b, topic, raw) => {
    let m;
    try { m = JSON.parse(raw.toString()); } catch { return; }
    if (!m || m.f === id) return;
    if (m.k === 'bye') return lose(m.f, b);
    hear(m.f, b);
    if (m.k === 'hi') {
      if (topic === ALL) publish(b, base + '/to/' + m.f, JSON.stringify({ k: 'hi', f: id }));
      return;
    }
    if (m.k !== 'm' || seen.has(m.i)) return;
    seen.add(m.i); seenOrder.push(m.i);
    if (seenOrder.length > 2000) seen.delete(seenOrder.shift());
    deliver(m.f, topic === ALL ? '*' : 'me', m.s, m.d);
  };

  const publish = (b, topic, payload) => {
    const c = clients[b];
    if (c && c.connected) c.publish(topic, payload);
  };

  let resolveFirst;
  const first = new Promise((res, rej) => {
    resolveFirst = res;
    setTimeout(() => rej(new Error('no relay reachable')), 12000);
  });

  BROKERS.forEach((url, b) => {
    const c = mqtt.connect(url, {
      clientId: 'pc_' + id + '_' + b,
      keepalive: 20,
      reconnectPeriod: 2500,
      connectTimeout: 8000,
      clean: true,
      will: { topic: ALL, payload: bye, qos: 0, retain: false },
    });
    clients[b] = c;
    c.on('connect', () => {
      c.subscribe([ALL, ME], () => {
        c.publish(ALL, JSON.stringify({ k: 'hi', f: id }));
        resolveFirst();
      });
    });
    c.on('close', () => { for (const p of [...peers.keys()]) lose(p, b); });
    c.on('message', (topic, raw) => onPacket(b, topic, raw));
    c.on('error', () => {}); // mqtt.js reconnects on its own
  });

  await first;

  const send = (d, to) => {
    const chan = to || '*';
    const s = (outSeq[chan] = (outSeq[chan] ?? -1) + 1);
    const payload = JSON.stringify({ k: 'm', f: id, i: id + '.' + chan + '.' + s, s, d });
    const topic = to ? base + '/to/' + to : ALL;
    clients.forEach((_, b) => publish(b, topic, payload));
  };
  const leave = () => clients.forEach((c, b) => { publish(b, ALL, bye); c.end(false); });
  addEventListener('pagehide', () => clients.forEach((_, b) => publish(b, ALL, bye)));
  return { send, leave };
}

const MAKERS = { local: localNet, p2p: p2pNet, relay: relayNet };

export async function connect(code) {
  const mode = netMode();
  const want = mode === 'auto' ? (rtcOK() ? ['p2p', 'relay'] : ['relay']) : [mode];

  const h = { msg: [], join: [], leave: [] };
  const parts = {};
  const dropped = new Set(); // transports let go by only()
  const tag = (kind, p) => kind + ':' + p;
  // One transport can be up and receiving while another is still starting, before the caller has
  // attached its handlers. Hold every event until just after connect() returns, then replay them.
  let ready = false;
  const held = [];
  const emit = (t, ...a) => (ready ? h[t].forEach((f) => f(...a)) : held.push([t, a]));

  let lastErr;
  await Promise.all(want.map(async (kind) => {
    const out = {
      msg: (d, p) => !dropped.has(kind) && emit('msg', d, tag(kind, p)),
      join: (p) => !dropped.has(kind) && emit('join', tag(kind, p)),
      leave: (p) => !dropped.has(kind) && emit('leave', tag(kind, p)),
    };
    try {
      parts[kind] = await MAKERS[kind](code, out);
    } catch (e) {
      console.warn(`[net] ${kind} unavailable`, e);
      lastErr = e;
    }
  }));
  if (!Object.keys(parts).length) throw lastErr || new Error('no connection');

  const kindOf = (id) => String(id).split(':')[0];
  setTimeout(() => { ready = true; held.splice(0).forEach(([t, a]) => h[t].forEach((f) => f(...a))); }, 0);
  return {
    get kinds() { return Object.keys(parts); },
    get mode() { return Object.keys(parts).join('+'); },
    kindOf,
    send(d, to) {
      if (to) {
        const k = kindOf(to);
        parts[k]?.send(d, to.slice(k.length + 1));
      } else {
        Object.values(parts).forEach((p) => p.send(d));
      }
    },
    // keep only one transport (a phone that has found the host)
    only(kind) {
      for (const k of Object.keys(parts)) if (k !== kind) { dropped.add(k); try { parts[k].leave(); } catch {} delete parts[k]; }
    },
    onMessage: (f) => h.msg.push(f),
    onJoin: (f) => h.join.push(f),
    onLeave: (f) => h.leave.push(f),
  };
}
