// Renders a Silent Cinema clip as an animated SVG scene.
import { AVATARS } from './avatars.js';
import { esc } from './util.js';

const K = '#160B2E';
const O = `stroke="${K}" stroke-width="4"`;

const SETS = {
  kitchen: `<rect width="640" height="360" fill="#FFE3B8"/><rect y="0" width="640" height="40" fill="#F7CF91"/>
    <g ${O}><rect x="440" y="90" width="120" height="212" rx="12" fill="#E8F1FF"/><line x1="440" y1="170" x2="560" y2="170"/><rect x="452" y="120" width="8" height="34" rx="4" fill="${K}"/><rect x="452" y="186" width="8" height="40" rx="4" fill="${K}"/>
    <rect x="60" y="210" width="300" height="92" fill="#B9724A"/><rect x="50" y="198" width="320" height="16" rx="4" fill="#E7B07A"/>
    <rect x="80" y="70" width="110" height="80" rx="6" fill="#9FE1FF"/><line x1="135" y1="70" x2="135" y2="150"/></g>
    <rect y="300" width="640" height="60" fill="#D99C6A" ${O}/>`,
  space: `<rect width="640" height="360" fill="#140A33"/>
    <g fill="#FFF4DE">${Array.from({ length: 40 }, (_, i) => `<circle cx="${(i * 97) % 640}" cy="${(i * 53) % 360}" r="${(i % 3) + 1}"/>`).join('')}</g>
    <g ${O}><circle cx="520" cy="80" r="56" fill="#FF8FB8"/><ellipse cx="520" cy="80" rx="96" ry="20" fill="none" stroke-width="6" stroke="#FFB21E"/>
    <circle cx="80" cy="330" r="110" fill="#7FB8FF"/><circle cx="50" cy="300" r="18" fill="#5F95E0"/><circle cx="120" cy="280" r="10" fill="#5F95E0"/></g>`,
  park: `<rect width="640" height="360" fill="#9FE1FF"/><circle cx="560" cy="70" r="40" fill="#FFE14D" ${O}/>
    <g ${O}><path d="M0 240q80-40 160 0t160 0 160 0 160 0v70H0z" fill="#8FD46A"/>
    <rect x="70" y="150" width="26" height="120" fill="#A0643C"/><circle cx="83" cy="130" r="56" fill="#3FB86A"/>
    <path d="M90 60q20-14 40 0q20-14 40 0" fill="#fff" stroke-width="3"/></g>
    <rect y="300" width="640" height="60" fill="#6CBF4A" ${O}/>`,
  office: `<rect width="640" height="360" fill="#DCD6F5"/><rect y="0" width="640" height="26" fill="#C8BFEF"/>
    <g ${O}><rect x="60" y="60" width="140" height="100" rx="6" fill="#9FE1FF"/><line x1="130" y1="60" x2="130" y2="160"/>
    <rect x="300" y="60" width="70" height="50" rx="4" fill="#FFF4DE"/><path d="M310 98l14-16 12 10 20-22" fill="none" stroke-width="3"/>
    <rect x="540" y="200" width="40" height="100" rx="8" fill="#3FB86A"/><circle cx="560" cy="186" r="30" fill="#3FB86A"/></g>
    <rect y="300" width="640" height="60" fill="#8C7BC8" ${O}/>`,
  officeFront: `<g ${O}><rect x="340" y="236" width="190" height="20" rx="4" fill="#B9724A"/><rect x="356" y="256" width="158" height="46" fill="#8F5634"/>
    <rect x="380" y="214" width="40" height="22" rx="3" fill="#FFF4DE"/></g>`,
  beach: `<rect width="640" height="360" fill="#7FD3FF"/><circle cx="90" cy="70" r="42" fill="#FFE14D" ${O}/>
    <g ${O}><path d="M420 230q55-14 110 0t110 0v80H420z" fill="#3B9BEA"/><path d="M440 252q30-10 60 0M540 262q30-10 60 0" fill="none" stroke="#fff" stroke-width="4"/>
    <line x1="140" y1="300" x2="170" y2="160"/><path d="M110 170q60-60 120 0z" fill="#FF5C8A"/></g>
    <path d="M0 300h420q20 0 30 10v50H0z" fill="#FFD98A" ${O}/><rect x="440" y="300" width="200" height="60" fill="#3B9BEA" ${O}/>`,
  stage: `<rect width="640" height="360" fill="#2A1458"/>
    <path d="M0 0h120q-10 140 20 300H0z" fill="#E0414F" ${O}/><path d="M640 0H520q10 140-20 300h140z" fill="#E0414F" ${O}/>
    <path d="M0 0h640v40q-40 20-80 0-40 20-80 0-40 20-80 0-40 20-80 0-40 20-80 0-40 20-80 0-40 20-80 0-40 20-80 0z" fill="#C42F3D" ${O}/>
    <ellipse cx="300" cy="300" rx="170" ry="26" fill="#FFF4DE" opacity=".25"/>
    <rect y="300" width="640" height="60" fill="#8F5634" ${O}/>`,
  night: `<rect width="640" height="360" fill="#1B1446"/><circle cx="540" cy="70" r="34" fill="#FFF4DE" ${O}/><circle cx="528" cy="62" r="7" fill="#E5D9BF"/>
    <g fill="#FFF4DE"><circle cx="80" cy="40" r="2"/><circle cx="220" cy="80" r="2"/><circle cx="400" cy="30" r="2"/><circle cx="310" cy="120" r="1.5"/></g>
    <g ${O}><rect x="40" y="140" width="130" height="162" fill="#3A2C6E"/><rect x="62" y="166" width="34" height="34" fill="#FFE14D"/><rect x="114" y="166" width="34" height="34" fill="#2A1458"/>
    <rect x="560" y="140" width="10" height="162" fill="${K}"/><circle cx="565" cy="134" r="18" fill="#FFE14D"/></g>
    <rect y="300" width="640" height="60" fill="#3A2C6E" ${O}/>`,
  desert: `<rect width="640" height="360" fill="#FFC88A"/><circle cx="320" cy="60" r="44" fill="#FFF4DE" ${O}/>
    <g ${O}><path d="M0 250q120-60 240 0t240-10 160 10v60H0z" fill="#F2A65A"/>
    <path d="M560 300v-90q0-14 12-14t12 14v90M584 240h14q8 0 8-8v-20M560 250h-14q-8 0-8-8v-16" fill="#3FB86A"/></g>
    <rect y="300" width="640" height="60" fill="#E48C3E" ${O}/>`,
};

const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

function sampleTrack(track, ms) {
  if (ms <= track[0][0]) return track[0];
  for (let i = 1; i < track.length; i++) {
    const b = track[i];
    if (ms <= b[0]) {
      const a = track[i - 1];
      const u = ease((ms - a[0]) / Math.max(1, b[0] - a[0]));
      const moving = Math.abs(b[1] - a[1]) > 20 && b[2] === a[2];
      const hop = moving ? -Math.abs(Math.sin(ms / 90)) * 7 : 0;
      return [ms, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u + hop, a[3] + (b[3] - a[3]) * u, a[4] + (b[4] - a[4]) * u, u < 0.5 ? a[5] : b[5]];
    }
  }
  return track[track.length - 1];
}

export const lineAt = (clip, ms) => clip.lines.findIndex((l) => ms >= l.t && ms < l.t + l.dur);
export const fmtTime = (ms) => `0:${String(Math.floor(ms / 1000)).padStart(2, '0')}`;

/**
 * mode 'write': numbered bubbles mark the line moments (no text)
 * mode 'dub': lines[] text shown in bubbles + subtitle bar, spoken with text-to-speech
 */
export function mountClip(el, clip, { loop = true, mode = 'write', lines = [], speak = false, onEnd } = {}) {
  const actors = clip.cast.map((a, i) => `<g class="actor" id="act-${i}"><g class="act-in">
      <svg x="-50" y="-100" width="100" height="100" viewBox="0 0 80 80" overflow="visible">${AVATARS[a].svg}</svg>
    </g></g>`).join('');
  el.innerHTML = `<div class="clip">
    <svg viewBox="0 0 640 360" class="clip-svg" aria-label="${esc(clip.title)}">
      ${SETS[clip.set] || SETS.park}
      ${actors}
      ${clip.set === 'office' ? SETS.officeFront : ''}
      <g id="bubbles"></g>
      <rect x="2" y="2" width="636" height="356" fill="none" stroke="${K}" stroke-width="4"/>
    </svg>
    <div class="clip-sub"></div>
    <div class="clip-bar"><div class="clip-prog"></div></div>
  </div>`;
  const acts = clip.cast.map((_, i) => el.querySelector(`#act-${i}`));
  const bubbles = el.querySelector('#bubbles');
  const sub = el.querySelector('.clip-sub');
  const prog = el.querySelector('.clip-prog');
  let start = performance.now();
  let raf = 0;
  let shown = -2;
  let spoken = new Set();
  let stopped = false;

  const voices = () => (window.speechSynthesis ? speechSynthesis.getVoices().filter((v) => /^en/i.test(v.lang)) : []);
  function say(text, who) {
    if (!speak || !window.speechSynthesis || !text) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      const vs = voices();
      if (vs.length) u.voice = vs[(who * 3) % vs.length];
      u.pitch = [1.5, 0.6, 1.1][who % 3];
      u.rate = [1.1, 0.95, 1.2][who % 3];
      speechSynthesis.speak(u);
    } catch {}
  }

  function frame(now) {
    if (stopped) return;
    let ms = now - start;
    if (ms >= clip.dur) {
      if (loop) { start = now; ms = 0; spoken = new Set(); }
      else { stopped = true; onEnd?.(); return; }
    }
    const pos = clip.tracks.map((tr) => sampleTrack(tr, ms));
    pos.forEach((p, i) => {
      acts[i].setAttribute('transform', `translate(${p[1].toFixed(1)} ${p[2].toFixed(1)})`);
      acts[i].firstElementChild.setAttribute('transform', `rotate(${p[3].toFixed(1)} 0 -50) scale(${(p[5] ? -1 : 1) * p[4]} ${p[4]})`);
    });
    const li = lineAt(clip, ms);
    if (li !== shown) {
      shown = li;
      if (li < 0) { bubbles.innerHTML = ''; sub.textContent = ''; sub.classList.remove('on'); }
      else {
        const who = clip.lines[li].who;
        const text = lines[li] || '';
        bubbles.dataset.who = who;
        bubbles.innerHTML = mode === 'write'
          ? `<g class="bub"><circle r="22" fill="#FFB21E" stroke="${K}" stroke-width="4"/><text y="9" text-anchor="middle" font-family="Lilita One" font-size="28" fill="${K}">${li + 1}</text></g>`
          : `<g class="bub"><path d="M-12 26l-6 16 22-16" fill="#FFF4DE" stroke="${K}" stroke-width="4" stroke-linejoin="round"/><circle r="22" fill="#FFF4DE" stroke="${K}" stroke-width="4"/><text y="8" text-anchor="middle" font-size="22">💬</text></g>`;
        if (mode === 'dub') { sub.textContent = text || '…'; sub.classList.add('on'); }
        if (mode === 'dub' && !spoken.has(li)) { spoken.add(li); say(text, who); }
      }
    }
    if (li >= 0) {
      const p = pos[clip.lines[li].who];
      const g = bubbles.firstElementChild;
      if (g) g.setAttribute('transform', `translate(${Math.min(600, Math.max(40, p[1] + 50))} ${Math.max(36, p[2] - 120 * p[4])})`);
    }
    prog.style.width = ((ms / clip.dur) * 100).toFixed(2) + '%';
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  return {
    stop() { stopped = true; cancelAnimationFrame(raf); try { if (speak) speechSynthesis.cancel(); } catch {} },
    restart() { start = performance.now(); spoken = new Set(); },
  };
}

export const clipCss = `<style>
.clip { position:relative; width:100%; }
.clip-svg { width:100%; display:block; border-radius:14px; overflow:hidden; background:#000; }
.clip-sub { position:absolute; left:6%; right:6%; bottom:9%; text-align:center; font-family:var(--display); color:#FFF4DE; font-size:clamp(16px, 3.2vw, 54px);
  line-height:1.15; text-shadow:0 3px 0 #160B2E, 3px 0 0 #160B2E, -3px 0 0 #160B2E, 0 -3px 0 #160B2E; opacity:0; transform:translateY(10px); transition:opacity .15s, transform .15s; }
.clip-sub.on { opacity:1; transform:none; }
.clip-bar { height:8px; background:#160B2E; border-radius:4px; margin-top:8px; overflow:hidden; }
.clip-prog { height:100%; width:0; background:var(--accent); }
</style>`;
