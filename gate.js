/* Login-screen motion only: intro, particles, busy/shake/unlock. Contains no personal data. */
(function () {
  'use strict';
  var gate = document.getElementById('gate');
  var noop = { busy: function () {}, fail: function () {}, unlock: function () { return Promise.resolve(); }, destroy: function () {} };
  if (!gate) { window.PFGate = noop; return; }
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var form = document.getElementById('gf');

  /* ---- intro (<= 2 s, once per browser session, click / key / button to skip) ---- */
  var timer = 0, seen = false;
  try { seen = sessionStorage.getItem('pf_intro') === '1'; } catch (e) {}
  function endIntro() {
    if (!gate.classList.contains('intro')) return;
    clearTimeout(timer);
    gate.classList.remove('intro');
    document.removeEventListener('pointerdown', endIntro, true);
    document.removeEventListener('keydown', endIntro, true);
    try { sessionStorage.setItem('pf_intro', '1'); } catch (e) {}
  }
  if (reduce || seen) { gate.classList.remove('intro'); }
  else {
    timer = setTimeout(endIntro, 1900);
    document.addEventListener('pointerdown', endIntro, true);
    document.addEventListener('keydown', endIntro, true);
  }

  /* ---- drifting particles (light canvas; paused when tab hidden; off for reduced motion) ---- */
  var cv = document.getElementById('gfx'), cx = cv && cv.getContext && cv.getContext('2d');
  var W = 0, H = 0, dpr = 1, pts = [], raf = 0, alive = true;
  function size() {
    W = window.innerWidth; H = window.innerHeight; dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var n = W < 720 ? 24 : 52;
    while (pts.length < n) pts.push({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - .5) * .35, vy: (Math.random() - .5) * .35, r: Math.random() * 1.4 + .6 });
    pts.length = n;
  }
  var skip = 0;
  function frame() {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    if (W < 720 && (skip ^= 1)) return; /* ~30 fps on phones: smooth but cool */
    cx.clearRect(0, 0, W, H);
    var link = W < 720 ? 90 : 130, i, j, a, b, dx, dy, d;
    for (i = 0; i < pts.length; i++) {
      a = pts[i]; a.x += a.vx; a.y += a.vy;
      if (a.x < 0 || a.x > W) a.vx = -a.vx;
      if (a.y < 0 || a.y > H) a.vy = -a.vy;
    }
    cx.lineWidth = 1;
    for (i = 0; i < pts.length; i++) {
      a = pts[i];
      for (j = i + 1; j < pts.length; j++) {
        b = pts[j]; dx = a.x - b.x; dy = a.y - b.y; d = dx * dx + dy * dy;
        if (d < link * link) { cx.strokeStyle = 'rgba(34,224,107,' + (0.16 * (1 - Math.sqrt(d) / link)).toFixed(3) + ')'; cx.beginPath(); cx.moveTo(a.x, a.y); cx.lineTo(b.x, b.y); cx.stroke(); }
      }
      cx.fillStyle = 'rgba(120,255,170,.55)'; cx.beginPath(); cx.arc(a.x, a.y, a.r, 0, 6.2832); cx.fill();
    }
  }
  if (cx && !reduce) {
    size(); window.addEventListener('resize', size); raf = requestAnimationFrame(frame);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { cancelAnimationFrame(raf); } else if (alive) { cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); }
    });
  }

  /* ---- parallax: pointer / finger (and tilt on Android); eased, stops when still ---- */
  var tx = 0, ty = 0, qx = 0, qy = 0, pr = 0;
  function par() {
    qx += (tx - qx) * .08; qy += (ty - qy) * .08;
    gate.style.setProperty('--px', qx.toFixed(3)); gate.style.setProperty('--py', qy.toFixed(3));
    pr = (Math.abs(tx - qx) > .002 || Math.abs(ty - qy) > .002) && alive ? requestAnimationFrame(par) : 0;
  }
  function aim(x, y) { tx = Math.max(-1, Math.min(1, x)); ty = Math.max(-1, Math.min(1, y)); if (!pr) pr = requestAnimationFrame(par); }
  if (!reduce) {
    gate.addEventListener('pointermove', function (e) { aim((e.clientX / window.innerWidth - .5) * 2, (e.clientY / window.innerHeight - .5) * 2); }, { passive: true });
    if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission !== 'function' && 'ontouchstart' in window) {
      window.addEventListener('deviceorientation', function (e) { if (e.gamma != null) aim(e.gamma / 25, (e.beta - 45) / 25); }, { passive: true });
    }
  }

  /* ---- states used by app.js ---- */
  function busy(on) { gate.classList.toggle('busy', !!on); }
  function fail() {
    gate.classList.remove('bad'); form.classList.remove('shake');
    void form.offsetWidth;
    gate.classList.add('bad'); form.classList.add('shake');
    setTimeout(function () { gate.classList.remove('bad'); form.classList.remove('shake'); }, 650);
  }
  function unlock() {
    busy(false); endIntro();
    if (reduce) return Promise.resolve();
    gate.classList.add('unlock');
    return new Promise(function (r) { setTimeout(r, 650); });
  }
  function destroy() { alive = false; cancelAnimationFrame(raf); window.removeEventListener('resize', size); }

  var sk = document.getElementById('gskip');
  if (sk) sk.addEventListener('click', endIntro);
  window.PFGate = { busy: busy, fail: fail, unlock: unlock, destroy: destroy };
})();
