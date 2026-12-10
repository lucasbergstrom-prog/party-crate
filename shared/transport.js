// Networking behind one small interface:
//   net.id, net.send(data, toPeerId?), net.onMessage(fn(data, from)), net.onJoin(fn(id)), net.onLeave(fn(id))
// Default: WebRTC peer-to-peer via Trystero (handshake over public Nostr relays, no server of our own).
// `?net=local` uses BroadcastChannel instead, so every tab of one browser can play together (dev/testing).

const TRYSTERO = 'https://cdn.jsdelivr.net/npm/trystero@0.21.8/+esm';
const APP_ID = 'partycrate-v1-9f3c2a';

export const netMode = () => (new URLSearchParams(location.search).get('net') === 'local' ? 'local' : 'p2p');

function hub() {
  const h = { msg: [], join: [], leave: [] };
  return {
    h,
    api: {
      onMessage: (f) => h.msg.push(f),
      onJoin: (f) => h.join.push(f),
      onLeave: (f) => h.leave.push(f),
    },
  };
}

function localNet(code) {
  const id = Math.random().toString(36).slice(2, 10);
  const ch = new BroadcastChannel('partycrate-' + code);
  const peers = new Set();
  const { h, api } = hub();
  ch.onmessage = (e) => {
    const m = e.data;
    if (!m || m.from === id || (m.to && m.to !== id)) return;
    if (m.k === 'hi') {
      if (!peers.has(m.from)) { peers.add(m.from); h.join.forEach((f) => f(m.from)); }
      if (!m.to) ch.postMessage({ k: 'hi', from: id, to: m.from });
    } else if (m.k === 'bye') {
      peers.delete(m.from); h.leave.forEach((f) => f(m.from));
    } else {
      h.msg.forEach((f) => f(m.d, m.from));
    }
  };
  ch.postMessage({ k: 'hi', from: id });
  addEventListener('pagehide', () => ch.postMessage({ k: 'bye', from: id }));
  return { id, mode: 'local', send: (d, to) => ch.postMessage({ k: 'm', from: id, to, d }), ...api };
}

// WebRTC signalling needs WebCrypto, which browsers only allow on https:// (or localhost).
export const insecure = () => netMode() === 'p2p' && !(window.isSecureContext && window.crypto?.subtle);

async function p2pNet(code) {
  if (insecure()) throw Object.assign(new Error('insecure context'), { insecure: true });
  const { joinRoom, selfId } = await import(TRYSTERO);
  const room = joinRoom({ appId: APP_ID }, 'room-' + code);
  const [send, get] = room.makeAction('m');
  const { h, api } = hub();
  room.onPeerJoin((p) => h.join.forEach((f) => f(p)));
  room.onPeerLeave((p) => h.leave.forEach((f) => f(p)));
  get((d, from) => h.msg.forEach((f) => f(d, from)));
  addEventListener('pagehide', () => room.leave());
  return { id: selfId, mode: 'p2p', send: (d, to) => send(d, to ?? null), ...api };
}

export async function connect(code) {
  return netMode() === 'local' ? localNet(code) : p2pNet(code);
}
