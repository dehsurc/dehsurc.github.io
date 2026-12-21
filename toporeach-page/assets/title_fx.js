// Title effect on "Lane Topology Reasoning": each word is a lane, the space after it is the link.
// The spaces open a little, light runs through each word, an orange link hops each space from the
// blue endpoint (end of a word) to the green one (start of the next), then everything clears and the
// spaces close. Repeats while the title is on screen.
(() => {
  const fx = document.getElementById('titleFx');
  if (!fx) return;
  const h1 = fx.closest('h1'), NS = 'http://www.w3.org/2000/svg';
  const COL = { link: '#f89840', ring: '#ffb070', entry: '#58a0f8', exit: '#2ad098', band: '#2c3544' };
  const mk = (tag, a, p) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
  const anim = (el, kf, o) => el.animate(kf, Object.assign({ fill: 'both', easing: 'cubic-bezier(.45,.05,.25,1)' }, o));

  // split each word into letter spans
  const words = [...fx.querySelectorAll('.tw')];
  words.forEach(w => { w.firstChild.remove(); [...w.dataset.t].reverse().forEach(c => { const s = document.createElement('span'); s.className = 'tch'; s.textContent = c; w.prepend(s); }); });

  // baseline of a word = bottom of its inline box minus the font's descent, measured once off-screen
  // (a baseline marker inside the title would add a line-break opportunity and shift wrapping)
  const descent = () => {
    const box = document.createElement('div'), cs = getComputedStyle(h1);
    box.style.cssText = `position:absolute;visibility:hidden;left:-9999px;top:0;font:${cs.fontWeight} ${cs.fontSize}/${cs.lineHeight} ${cs.fontFamily};letter-spacing:${cs.letterSpacing}`;
    box.innerHTML = '<span>Lg</span><i style="display:inline-block;width:0;height:0"></i>'; document.body.appendChild(box);
    const d = box.firstChild.getBoundingClientRect().bottom - box.lastChild.getBoundingClientRect().top; box.remove(); return d;
  };
  let timers = [], playing = false, uid = 0;
  const later = (ms, f) => timers.push(setTimeout(f, ms));
  const rel = (el, r0) => { const r = el.getBoundingClientRect(); return { x0: r.left - r0.left, x1: r.right - r0.left }; };

  function link(svg, fs, W, H, p0, c, p1, delay, dur) {
    const d = `M${p0[0]} ${p0[1]} Q${c[0]} ${c[1]} ${p1[0]} ${p1[1]}`, id = 'tfxm' + (++uid);
    const m = mk('mask', { id, maskUnits: 'userSpaceOnUse', x: -500, y: -500, width: W + 1000, height: H + 1000 }, svg);
    const mp = mk('path', { d, fill: 'none', stroke: '#fff', 'stroke-width': fs * 0.2, 'stroke-linecap': 'round' }, m);
    const L = mp.getTotalLength(); mp.style.strokeDasharray = `${L} ${L + fs}`;
    mk('path', { d, fill: 'none', stroke: COL.link, 'stroke-opacity': .22, 'stroke-width': fs * 0.15, 'stroke-linecap': 'round', mask: `url(#${id})` }, svg);
    mk('path', { d, fill: 'none', stroke: COL.link, 'stroke-width': fs * 0.055, 'stroke-linecap': 'round', 'stroke-dasharray': `${fs * .09} ${fs * .09}`, mask: `url(#${id})` }, svg);
    anim(mp, [{ strokeDashoffset: L + fs * .5 }, { strokeDashoffset: 0 }], { duration: dur, delay });
    const ang = Math.atan2(p1[1] - c[1], p1[0] - c[0]), s = fs * 0.2;
    const pt = (a, r) => `${p1[0] + Math.cos(ang + a) * r},${p1[1] + Math.sin(ang + a) * r}`;
    const head = mk('polygon', { points: `${p1[0]},${p1[1]} ${pt(Math.PI - .5, s)} ${pt(Math.PI, s * .65)} ${pt(Math.PI + .5, s)}`, fill: COL.link }, svg);
    anim(head, [{ opacity: 0 }, { opacity: 1 }], { duration: 120, delay: delay + dur - 60 });
    const ring = mk('circle', { cx: p1[0], cy: p1[1], r: fs * 0.1, fill: 'none', stroke: COL.ring, 'stroke-width': fs * 0.03 }, svg);
    anim(ring, [{ opacity: 0, r: fs * .08 }, { opacity: 1, r: fs * .1, offset: .05 }, { opacity: 0, r: fs * .42 }], { duration: 700, delay: delay + dur, easing: 'ease-out' });
  }

  function run(links) {
    const r0 = h1.getBoundingClientRect(), fs = parseFloat(getComputedStyle(h1).fontSize), v = fs * 0.0115;
    h1.querySelector('.tfx-ov')?.remove();
    const svg = mk('svg', { class: 'tfx-ov', width: r0.width, height: r0.height, viewBox: `0 0 ${r0.width} ${r0.height}` }); h1.appendChild(svg);
    const ds = descent();
    const W = words.map(el => { const chs = [...el.querySelectorAll('.tch')]; return Object.assign(rel(el, r0), { chs, base: el.getBoundingClientRect().bottom - ds - r0.top, first: rel(chs[0], r0), last: rel(chs[chs.length - 1], r0) }); });
    const pop = c => c.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.7)' }, { transform: 'scale(1)' }], { duration: 380, easing: 'ease-out' });
    const pin = (x, y, col, dl) => { const c = mk('circle', { cx: x, cy: y, r: fs * 0.085, fill: col, stroke: COL.band, 'stroke-width': fs * 0.03 }, svg); c.style.transformOrigin = `${x}px ${y}px`; c.style.transformBox = 'view-box'; anim(c, [{ opacity: 0, transform: 'scale(.2)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 320, delay: dl, easing: 'cubic-bezier(.3,1.6,.5,1)' }); return c; };
    // a space is a link only when both words sit on the same line
    const gaps = W.slice(0, -1).map((w, i) => {
      const n = W[i + 1]; if (!links || Math.abs(n.base - w.base) > fs * 0.3) return null;
      const y = w.base - fs * 0.36, xa = w.last.x1 + fs * 0.11, xb = n.first.x0 - fs * 0.11;
      return { a: [xa, y], b: [xb, y], pa: pin(xa, y, COL.entry, 80 + i * 110), pb: pin(xb, y, COL.exit, 140 + i * 110) };
    });
    let t = 450;
    W.forEach((w, i) => {
      w.chs.forEach(c => { const r = c.getBoundingClientRect(), at = t + ((r.left + r.right) / 2 - r0.left - w.x0) / v; later(at, () => { c.classList.remove('dim'); c.classList.add('hot'); }); later(at + 380, () => c.classList.remove('hot')); });
      t += (w.x1 - w.x0) / v;
      const G = gaps[i];
      if (G) {
        const dur = 360;
        later(t, () => pop(G.pa));
        link(svg, fs, r0.width, r0.height, G.a, [(G.a[0] + G.b[0]) / 2, G.a[1] - fs * 0.7], G.b, t, dur);
        later(t + dur, () => pop(G.pb));
        t += dur + 40;
      } else if (i < W.length - 1) t += 120;
    });
    anim(svg, [{ opacity: 1 }, { opacity: 0 }], { duration: 500, delay: t + 550, easing: 'ease-in' });
    later(t + 1000, () => fx.classList.remove('open'));
    later(t + 1700, () => { svg.remove(); playing = false; });
  }

  // the links need the three words on one line; on narrow screens only the light runs through them
  const oneLine = () => { const b = words.map(w => w.getBoundingClientRect().bottom); return Math.max(...b) - Math.min(...b) < 2; };
  function play() {
    if (playing) return; playing = true;
    timers.forEach(clearTimeout); timers = [];
    words.forEach(w => w.querySelectorAll('.tch').forEach(c => { c.className = 'tch dim'; }));
    if (!oneLine()) { later(150, () => run(false)); return; }
    fx.classList.add('open');                 // spaces open first, then the words are measured
    later(720, () => { if (oneLine()) run(true); else { fx.classList.add('snap'); fx.classList.remove('open'); void fx.offsetWidth; fx.classList.remove('snap'); run(false); } });
  }
  // repeat while the title is on screen
  let seen = true;
  new IntersectionObserver(es => { seen = es[0].isIntersecting; }).observe(h1);
  setInterval(() => { if (seen && !document.hidden) play(); }, 6500);
  const start = () => setTimeout(play, 500);
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => document.readyState === 'complete' ? start() : addEventListener('load', start, { once: true }));
})();
