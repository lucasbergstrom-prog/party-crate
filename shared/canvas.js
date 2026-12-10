// Touch-friendly drawing pad with colors, brush sizes, undo and clear.
const COLORS = ['#160B2E', '#FF5C5C', '#FFB21E', '#FFE14D', '#3FB86A', '#3B9BEA', '#8E5CF7', '#FF8FB8', '#8F5634', '#FFFFFF'];
const SIZES = [5, 12, 26];
const RES = 480;

export function createPad(container) {
  container.innerHTML = `<div class="pad-wrap">
    <canvas class="pad" width="${RES}" height="${RES}" aria-label="Drawing area"></canvas>
    <div class="pad-tools">${COLORS.map((c, i) => `<button class="swatch ${i === 0 ? 'on' : ''}" data-c="${c}" style="background:${c}" aria-label="Color ${i + 1}"></button>`).join('')}</div>
    <div class="pad-tools">
      ${SIZES.map((s, i) => `<button class="toolbtn ${i === 1 ? 'on' : ''}" data-s="${s}" aria-label="Brush ${s}"><span class="dot" style="width:${Math.max(6, s / 1.6)}px;height:${Math.max(6, s / 1.6)}px"></span></button>`).join('')}
      <span style="flex:1"></span>
      <button class="toolbtn" data-act="undo">Undo</button>
      <button class="toolbtn" data-act="clear">Clear</button>
    </div>
  </div>`;
  const cv = container.querySelector('canvas');
  const g = cv.getContext('2d');
  let color = COLORS[0];
  let size = SIZES[1];
  const strokes = [];
  let cur = null;

  const redraw = () => {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, RES, RES);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const s of strokes) {
      g.strokeStyle = s.c;
      g.fillStyle = s.c;
      g.lineWidth = s.w;
      if (s.p.length === 1) { g.beginPath(); g.arc(s.p[0][0], s.p[0][1], s.w / 2, 0, Math.PI * 2); g.fill(); continue; }
      g.beginPath();
      g.moveTo(s.p[0][0], s.p[0][1]);
      for (let i = 1; i < s.p.length - 1; i++) {
        const mx = (s.p[i][0] + s.p[i + 1][0]) / 2, my = (s.p[i][1] + s.p[i + 1][1]) / 2;
        g.quadraticCurveTo(s.p[i][0], s.p[i][1], mx, my);
      }
      const l = s.p[s.p.length - 1];
      g.lineTo(l[0], l[1]);
      g.stroke();
    }
  };
  redraw();

  const pt = (e) => {
    const r = cv.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * RES, ((e.clientY - r.top) / r.height) * RES];
  };
  cv.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    cv.setPointerCapture(e.pointerId);
    cur = { c: color, w: size, p: [pt(e)] };
    strokes.push(cur);
    redraw();
  });
  cv.addEventListener('pointermove', (e) => {
    if (!cur) return;
    const p = pt(e);
    const l = cur.p[cur.p.length - 1];
    if (Math.hypot(p[0] - l[0], p[1] - l[1]) < 2) return;
    cur.p.push(p);
    redraw();
  });
  const end = () => (cur = null);
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', end);

  container.querySelectorAll('[data-c]').forEach((b) => (b.onclick = () => {
    color = b.dataset.c;
    container.querySelectorAll('[data-c]').forEach((x) => x.classList.toggle('on', x === b));
  }));
  container.querySelectorAll('[data-s]').forEach((b) => (b.onclick = () => {
    size = +b.dataset.s;
    container.querySelectorAll('[data-s]').forEach((x) => x.classList.toggle('on', x === b));
  }));
  container.querySelector('[data-act=undo]').onclick = () => { strokes.pop(); redraw(); };
  container.querySelector('[data-act=clear]').onclick = () => { strokes.length = 0; redraw(); };

  return {
    isEmpty: () => strokes.length === 0,
    // small PNG for sending over the network
    dataUrl(px = 300) {
      const out = document.createElement('canvas');
      out.width = out.height = px;
      out.getContext('2d').drawImage(cv, 0, 0, px, px);
      return out.toDataURL('image/png');
    },
  };
}

// Only accept our own small PNGs from phones.
export const safeImg = (s) => (typeof s === 'string' && s.startsWith('data:image/png;base64,') && s.length < 400000 ? s : '');
