(function () {
  'use strict';
  var C = window.PF, GH = window.PFGH;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var enc = new TextEncoder(), dec = new TextDecoder();
  var Gate = window.PFGate || { busy: function () {}, fail: function () {}, unlock: function () { return Promise.resolve(); }, destroy: function () {} };
  function newId() { return C.hex(C.rnd(8)); }
  var S = { adm: null, guests: [], slots: [], gs: null, px: false, role: null, raw: null, key: null, adminPw: null, guestPw: null, title: 'Portfolio', epoch: '', assets: new Map(), dirty: false, rotate: false, editing: false, manifest: null, saving: false, tok: null, tokP: null, tokRewrap: false };

  /* ---------------- gate ---------------- */
  var fails = 0;
  async function fetchManifest() {
    var r = await fetch('data/c.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('load');
    return r.json();
  }
  /* show/hide eye for password fields (keeps typed text, caret and focus) */
  var EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 12S5.5 5 12 5s10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3"/><path class="sl" d="M3 3l18 18"/></svg>';
  function eyeify(inp) {
    if (!inp || inp.getAttribute('data-eyed')) return inp;
    inp.setAttribute('data-eyed', '1');
    inp.type = 'password';
    inp.setAttribute('autocapitalize', 'off'); inp.setAttribute('autocorrect', 'off'); inp.setAttribute('spellcheck', 'false');
    var w = document.createElement('span'); w.className = 'pwwrap';
    inp.parentNode.insertBefore(w, inp); w.appendChild(inp);
    var b = document.createElement('button'); b.type = 'button'; b.className = 'eye'; b.setAttribute('aria-label', '顯示密碼'); b.setAttribute('aria-pressed', 'false'); b.innerHTML = EYE;
    w.appendChild(b);
    function set(show) {
      var s = inp.selectionStart, e = inp.selectionEnd;
      inp.type = show ? 'text' : 'password';
      b.classList.toggle('on', show); b.setAttribute('aria-pressed', show ? 'true' : 'false'); b.setAttribute('aria-label', show ? '隱藏密碼' : '顯示密碼');
      try { if (s != null) inp.setSelectionRange(s, e); } catch (x) {}
    }
    inp._eye = set;
    b.addEventListener('pointerdown', function (ev) { ev.preventDefault(); });
    b.addEventListener('mousedown', function (ev) { ev.preventDefault(); });
    b.addEventListener('click', function () { set(inp.type === 'password'); inp.focus(); });
    return inp;
  }
  eyeify($('#gpw'));
  function gmsg(t, ok) { var m = $('#gmsg'); m.textContent = t || ''; m.className = ok ? 'ok' : ''; }

  $('#gf').addEventListener('submit', async function (ev) {
    ev.preventDefault();
    var pw = $('#gpw').value; if (!pw) return;
    var btn = $('#gbtn'); btn.disabled = true; gmsg('解密中…', true);
    await new Promise(function (r) { setTimeout(r, 40); });
    try {
      Gate.busy(true);
      var m = await fetchManifest();
      var res = await C.openManifest(m, pw);
      if (!res) {
        fails++;
        Gate.busy(false); Gate.fail();
        gmsg('密碼不正確');
        await new Promise(function (r) { setTimeout(r, Math.min(fails, 5) * 800); });
        $('#gpw').select();
        return;
      }
      if (res.role === 'guest' && res.x && Date.now() >= res.x) {
        Gate.busy(false); Gate.fail();
        gmsg('密碼已過期');
        await new Promise(function (r) { setTimeout(r, 1200); });
        $('#gpw').select();
        return;
      }
      S.role = res.role; S.raw = res.raw; S.manifest = m; S.epoch = m.ep || '';
      S.key = await C.importKey(res.raw);
      var content = await C.readContent(m, S.key);
      if (res.role === 'admin') {
        S.adminPw = pw; S.adm = res.adm; S.px = !!m.px;
        S.slots = (m.v === 2 && m.sl) ? m.sl : [];
        S.gs = m.gs || C.b64e(C.rnd(16));
        if (res.adm && m.ad) S.guests = ((await C.readAdmin(res.adm, m)) || {}).guests || [];
        else {
          // upgrade from the old single-guest format on the first save
          S.adm = C.newKey(); S.guests = [];
          if (content.gp) S.guests.push({ id: newId(), name: '訪客', pw: content.gp, created: Date.now(), x: null });
        }
      }
      S.title = content.title || 'Portfolio';
      document.title = S.title;
      $('#site').innerHTML = content.html;
      fillAge();
      await Gate.unlock();
      $('#site').hidden = false;
      fit(); window.addEventListener('resize', fit); window.addEventListener('load', fit); setTimeout(fit, 600);
      $('#gate').remove();
      Gate.destroy();
      loadImages(); bgStart();
      if (res.role === 'admin') startAdmin();
    } catch (e) {
      Gate.busy(false);
      gmsg('發生錯誤：' + (e && e.message === 'load' ? '無法載入網站資料' : '解密失敗'));
    } finally { btn.disabled = false; }
  });

  function bgStart() {
    if (document.getElementById('bgfx')) return;
    var d = document.createElement('div'); d.id = 'bgfx'; d.setAttribute('aria-hidden', 'true');
    var ps = '', cols = ['#22e06b', '#8b5cf6', '#00d4b4'], i;
    for (i = 0; i < 12; i++) ps += '<i class="p" style="left:' + Math.round(Math.random() * 98) + '%;--s:' + (2 + Math.round(Math.random() * 3)) + 'px;--d:' + (11 + Math.round(Math.random() * 10)) + 's;--dl:-' + Math.round(Math.random() * 14) + 's;--x:' + (Math.round(Math.random() * 80) - 40) + 'px;--c:' + cols[i % 3] + '"></i>';
    d.innerHTML = '<div class="bl l1"><i class="o o1"></i><i class="o o2"></i><i class="o o3"></i></div><div class="bl l2"><i class="bgrid"></i><i class="bscan"></i></div><div class="bl l3">' + ps + '</div>';
    document.body.insertBefore(d, document.body.firstChild);
    var tk = false;
    window.addEventListener('scroll', function () {
      if (tk) return; tk = true;
      requestAnimationFrame(function () { d.style.setProperty('--sy', window.scrollY); tk = false; });
    }, { passive: true });
    document.addEventListener('visibilitychange', function () { d.classList.toggle('bgp', document.hidden); });
  }
  function fillAge() {
    document.querySelectorAll('#site [data-age]').forEach(function (e) {
      // age counted on Taipei calendar date, not the visitor's time zone
      var p = e.getAttribute('data-age').split('-'), n = {};
      new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Taipei', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(new Date(Date.now())).forEach(function (q) { n[q.type] = +q.value; });
      var a = n.year - (+p[0]);
      if (n.month < +p[1] || (n.month === +p[1] && n.day < +p[2])) a--;
      if (a >= 0 && a < 150) e.textContent = a;
    });
  }

  async function loadImages() {
    var imgs = Array.prototype.slice.call(document.querySelectorAll('#site img[data-asset]'));
    var ids = {}; imgs.forEach(function (i) { ids[i.getAttribute('data-asset')] = 1; });
    await Promise.all(Object.keys(ids).map(async function (id) {
      try {
        var r = await fetch('data/a/' + id + '.bin?e=' + encodeURIComponent(S.epoch));
        if (!r.ok) throw 0;
        var bytes = await C.decAsset(S.key, id, new Uint8Array(await r.arrayBuffer()));
        var url = URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }));
        S.assets.set(id, { bytes: bytes, url: url, remote: true });
        document.querySelectorAll('#site img[data-asset="' + id + '"]').forEach(function (i) { i.src = url; });
      } catch (e) { /* missing image */ }
    }));
  }

  /* lightbox (not while editing) */
  document.addEventListener('click', function (e) {
    var t = e.target;
    var lb = $('#lb');
    if (lb.classList.contains('on')) { lb.classList.remove('on'); return; }
    if (S.editing) return;
    if (t.tagName === 'IMG' && t.hasAttribute('data-zoom') && t.closest('#site') && t.src) {
      lb.querySelector('img').src = t.src; lb.classList.add('on');
    }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') $('#lb').classList.remove('on'); });

  /* ---------------- admin ---------------- */
  var bar, tools, cur = null;
  var TEXT_SEL = 'h1,h2,h3,p,li,.chip,.meta,.year,.tag,.brand,.btn,nav a,footer .wrap';
  var BLOCKS = [['img[data-asset]', 'img'], ['.chip', 'chip'], ['nav a', 'link'], ['a.btn', 'link'], ['li', 'li'], ['.entry', 'entry'], ['.card', 'card'], ['.year', 'year'], ['section', 'section']];
  var BLOCK_SEL = BLOCKS.map(function (b) { return b[0]; }).join(',');

  function status(t, cls) { var s = $('#ed-st'); if (!s) return; s.textContent = t || ''; s.className = cls || ''; }
  function dirty() { if (!S.editing) return; S.dirty = true; var b = $('#ed-save'); if (b) b.classList.add('dirty'); }
  function fit() { var n = $('#site header.nav'); if (n) document.documentElement.style.setProperty('--navh', n.offsetHeight + 'px'); }
  function cfgGet() {
    var c = {}; try { c = JSON.parse(localStorage.getItem('pf_gh') || '{}'); } catch (e) {}
    if (!c.owner || !c.repo) {
      var h = location.hostname, m = h.match(/^([^.]+)\.github\.io$/);
      if (m) { c.owner = c.owner || m[1]; c.repo = c.repo || (location.pathname.split('/')[1] || h); }
    }
    if (!c.token && S.tok) c.token = S.tok;
    return c;
  }
  // a token that came from the encrypted data file is never copied into localStorage
  function cfgSet(c) {
    localStorage.setItem('pf_gh', JSON.stringify({ owner: c.owner, repo: c.repo, token: (c.token && c.token !== S.tok) ? c.token : '' }));
  }
  async function tokFile(token) {
    var t = await C.wrapToken(S.adminPw, token);
    return { path: 'data/t.json', bytes: enc.encode(JSON.stringify(t)) };
  }
  // fetch + open the token wrapped with the admin password (admin only)
  function loadTok() {
    S.tokP = (async function () {
      try {
        var r = await fetch('data/t.json?t=' + Date.now(), { cache: 'no-store' });
        if (!r.ok) return;
        var tk = await C.openToken(S.adminPw, await r.json());
        if (tk) S.tok = tk;
      } catch (e) {}
    })();
    S.tokP.then(tokStatus);
  }
  function tokStatus() {
    if (!S.editing) return;
    if (S.px) { S.rotate = true; var sb = $('#ed-save'); if (sb) sb.classList.add('dirty'); status('有訪客密碼已過期並被自動移除。請按「儲存」更換內容金鑰，舊訪客才看不到之後的新內容。', 'ok'); return; }
    if (S.tok && !S.saving) status('已自動取得 GitHub 權限，可直接儲存。', 'ok');
    else if (!cfgGet().token) status('尚未設定 GitHub 權杖，儲存前請先按「GitHub 設定」貼上。');
  }

  /* admin logs in as a normal viewer; the toggle button switches edit mode in place */
  var inited = false, snapHtml = null;
  function startAdmin() {
    if (!inited) {
      inited = true;
      var t = document.createElement('button');
      t.id = 'ed-toggle'; t.type = 'button'; t.textContent = '管理';
      t.onclick = function () { if (S.editing) leaveAdmin(); else enterAdmin(); };
      document.body.appendChild(t);
      document.body.classList.add('hasadm');
      window.addEventListener('beforeunload', function (e) { if (S.dirty) { e.preventDefault(); e.returnValue = ''; } });
      document.addEventListener('scroll', function () { if (cur) place(); }, { passive: true });
      window.addEventListener('resize', function () { if (cur) place(); });
      loadTok();
    }
  }
  function keepPos(fn) {
    var de = document.documentElement, y = window.scrollY;
    var el = document.elementFromPoint(window.innerWidth / 2, Math.round(window.innerHeight / 2));
    if (el && !el.closest('#site')) el = null;
    var a = el ? el.getBoundingClientRect().top : 0;
    de.style.overflowAnchor = 'none';
    fn();
    var b = el ? el.getBoundingClientRect().top : 0;
    window.scrollTo({ top: Math.max(0, y + (b - a)), left: window.scrollX, behavior: 'instant' });
    de.style.overflowAnchor = '';
  }
  function onInput() { dirty(); }
  function onPaste(e) {
    if (!e.target.closest || !e.target.closest('[contenteditable]')) return;
    e.preventDefault();
    var t = (e.clipboardData || window.clipboardData).getData('text/plain');
    document.execCommand('insertText', false, t);
  }
  function onKey(e) {
    if (e.key === 'Enter' && e.target.closest) {
      var el = e.target.closest('[contenteditable]');
      if (el && !/^(P|LI)$/.test(el.tagName)) e.preventDefault();
    }
  }
  function leaveAdmin() {
    if (S.saving) return;
    if (!S.dirty) { exitAdmin(); return; }
    var m = modal('<h3>有未儲存的修改</h3><p>要先儲存再返回嗎？</p><div class="row"><button class="pri" id="lv-s" type="button">儲存</button><button id="lv-d" type="button">放棄修改</button><button id="lv-c" type="button">取消</button></div>');
    $('#lv-c', m).onclick = function () { m.remove(); };
    $('#lv-d', m).onclick = function () {
      m.remove();
      var y = window.scrollY, h = $('#ed-root').offsetHeight;
      function back() { window.scrollTo({ top: Math.max(0, y - h), left: window.scrollX, behavior: 'instant' }); }
      discardEdits(); exitAdmin(); back();
      var imgs = Array.prototype.slice.call(document.querySelectorAll('#site img[data-asset]'));
      Promise.all(imgs.map(function (i) { return (i.complete && i.naturalWidth) ? 1 : new Promise(function (r) { i.addEventListener('load', r); i.addEventListener('error', r); setTimeout(r, 5000); }); })).then(back);
    };
    $('#lv-s', m).onclick = async function () { m.remove(); await save(); if (!S.dirty) exitAdmin(); };
  }
  function discardEdits() {
    if (snapHtml !== null) {
      $('#site').innerHTML = snapHtml;
      var miss = false;
      $('#site').querySelectorAll('img[data-asset]').forEach(function (i) { var a = S.assets.get(i.getAttribute('data-asset')); if (a) i.src = a.url; else miss = true; });
      fillAge();
      if (miss) loadImages();
    }
    S.dirty = false;
  }
  function exitAdmin() {
    hideTools();
    var site = $('#site');
    site.removeEventListener('input', onInput);
    site.removeEventListener('click', onSiteClick, true);
    site.removeEventListener('paste', onPaste);
    site.removeEventListener('keydown', onKey);
    site.querySelectorAll('[contenteditable]').forEach(function (e) { e.removeAttribute('contenteditable'); e.removeAttribute('spellcheck'); });
    keepPos(function () { $('#ed-root').innerHTML = ''; document.body.classList.remove('ed'); });
    S.editing = false; tools = null; bar = null;
    $('#ed-toggle').textContent = '管理'; $('#ed-toggle').classList.remove('on');
  }
  function enterAdmin() {
    snapHtml = serialize();
    S.editing = true;
    document.body.classList.add('ed');
    var root = $('#ed-root');
    keepPos(function () { buildAdmin(root); });
    $('#ed-toggle').textContent = '返回'; $('#ed-toggle').classList.add('on');
    if (S.tokP) S.tokP.then(tokStatus); else tokStatus();
  }
  function buildAdmin(root) {
    root.innerHTML =
      '<div id="ed-bar"><b>管理模式</b>' +
      '<button class="pri" id="ed-save">儲存</button>' +
      '<button id="ed-guest">訪客密碼</button><button id="ed-admin">管理密碼</button><button id="ed-gh">GitHub 設定</button><button id="ed-out">登出</button>' +
      '<span id="ed-st">點文字直接修改；點區塊或照片會出現工具列。改完按「儲存」。</span></div>' +
      '<div id="ed-tools"></div>';
    bar = $('#ed-bar'); tools = $('#ed-tools');
    var site = $('#site');
    site.querySelectorAll(TEXT_SEL).forEach(function (e) { e.setAttribute('contenteditable', 'true'); e.setAttribute('spellcheck', 'false'); });
    site.addEventListener('input', onInput);
    site.addEventListener('click', onSiteClick, true);
    site.addEventListener('paste', onPaste);
    site.addEventListener('keydown', onKey);
    $('#ed-save').onclick = save;
    $('#ed-guest').onclick = guestModal;
    $('#ed-admin').onclick = adminModal;
    $('#ed-gh').onclick = ghModal;
    $('#ed-out').onclick = function () { if (S.dirty && !confirm('還有未儲存的修改，確定要登出並放棄嗎？')) return; S.dirty = false; location.reload(); };
    if (!S.tok && !cfgGet().token) status('正在取得 GitHub 權限…');
  }

  function depth(e) { var d = 0; while (e) { d++; e = e.parentElement; } return d; }
  function pick(t) {
    if (!t.closest) return null;
    var best = null, bd = -1;
    BLOCKS.forEach(function (b) {
      var el = t.closest(b[0]);
      if (el && el.closest('#site') && depth(el) > bd) { best = { el: el, type: b[1] }; bd = depth(el); }
    });
    return best;
  }
  function onSiteClick(e) {
    var a = e.target.closest && e.target.closest('a'); if (a) e.preventDefault();
    var p = pick(e.target);
    if (!p) { hideTools(); return; }
    select(p.el, p.type);
  }
  function typeOf(el) {
    for (var i = 0; i < BLOCKS.length; i++) if (el.matches(BLOCKS[i][0])) return BLOCKS[i][1];
    return null;
  }
  function hideTools() { if (cur) cur.el.classList.remove('ed-sel'); cur = null; if (tools) tools.classList.remove('on'); }
  function btn(label, fn, cls) { var b = document.createElement('button'); b.type = 'button'; b.textContent = label; if (cls) b.className = cls; b.onmousedown = function (e) { e.preventDefault(); }; b.onclick = function (e) { e.stopPropagation(); fn(); }; return b; }

  function select(el, type) {
    if (cur) cur.el.classList.remove('ed-sel');
    cur = { el: el, type: type };
    el.classList.add('ed-sel');
    tools.innerHTML = '';
    var t = type;
    if (t === 'img') {
      tools.appendChild(btn('換照片', function () { pickImages(false, function (list) { replaceImg(el, list[0]); }); }));
      tools.appendChild(btn('←', function () { move(el, -1); }));
      tools.appendChild(btn('→', function () { move(el, 1); }));
    } else {
      if (t !== 'link') { tools.appendChild(btn('↑', function () { move(el, -1); })); tools.appendChild(btn('↓', function () { move(el, 1); })); }
      if (t === 'link') tools.appendChild(btn('改連結', function () {
        var v = prompt('連結（例如 #awards 或 https://…）', el.getAttribute('href') || ''); if (v !== null) { el.setAttribute('href', v.trim()); dirty(); }
      }));
      if (t === 'chip') tools.appendChild(btn('換顏色', function () {
        var cs = ['g', 's', 'b', '']; var i = 0; for (var k = 0; k < 3; k++) if (el.classList.contains(cs[k])) i = k + 1;
        cs.forEach(function (c) { if (c) el.classList.remove(c); }); var n = cs[(i) % 4]; if (n) el.classList.add(n); dirty();
      }));
      if (t === 'entry' || t === 'card') tools.appendChild(btn('加照片', function () { pickImages(true, function (list) { addPhotos(el, list); }); }));
      if (t !== 'link') tools.appendChild(btn('複製', function () { dup(el); }));
    }
    if (t !== 'link' || (el.closest('nav') || el.matches('a.btn'))) tools.appendChild(btn('刪除', function () { del(el); }, 'del'));
    var up = el.parentElement && el.parentElement.closest(BLOCK_SEL.replace('img[data-asset],', ''));
    if (up && up.closest('#site') && t !== 'section') tools.appendChild(btn('選上一層', function () { select(up, typeOf(up)); }));
    tools.classList.add('on');
    place();
  }
  function place() {
    if (!cur) return;
    var r = cur.el.getBoundingClientRect(), th = tools.offsetHeight || 34, nv = $('#site header.nav'), bh = (nv ? Math.max(0, nv.getBoundingClientRect().bottom) : 0) + 8;
    var top = r.top - th - 6; if (top < bh) top = Math.min(r.bottom + 6, window.innerHeight - th - 6); if (top < bh) top = bh;
    var left = Math.max(6, Math.min(r.left, window.innerWidth - tools.offsetWidth - 6));
    tools.style.top = (top + window.scrollY) + 'px'; tools.style.left = (left + window.scrollX) + 'px';
  }
  function move(el, d) {
    var sib = d < 0 ? el.previousElementSibling : el.nextElementSibling; if (!sib) return;
    if (d < 0) el.parentNode.insertBefore(el, sib); else el.parentNode.insertBefore(sib, el);
    dirty(); place();
  }
  function dup(el) {
    var c = el.cloneNode(true); c.classList.remove('ed-sel'); if (!c.getAttribute('class')) c.removeAttribute('class');
    c.querySelectorAll('.ed-sel').forEach(function (x) { x.classList.remove('ed-sel'); });
    el.after(c); dirty(); select(c, typeOf(c));
  }
  function del(el) {
    if (!confirm('確定要刪除這個項目嗎？')) return;
    var par = el.parentElement; el.remove();
    if (par && par.classList.contains('thumbs') && !par.querySelector('img')) par.remove();
    hideTools(); dirty();
  }

  /* images */
  function pickImages(multi, cb) {
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.multiple = !!multi;
    inp.onchange = async function () {
      var out = [];
      try {
        status('壓縮照片中…');
        for (var i = 0; i < inp.files.length; i++) out.push(await compress(inp.files[i]));
        status('');
        cb(out);
      } catch (e) { status('照片處理失敗：' + e.message, 'err'); }
    };
    inp.click();
  }
  async function compress(file) {
    var bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    var w = bmp.width, h = bmp.height, MAXW = 1600;
    if (w > MAXW) { h = Math.round(h * MAXW / w); w = MAXW; }
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    var cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.drawImage(bmp, 0, 0, w, h);
    var blob = await new Promise(function (r) { cv.toBlob(r, 'image/jpeg', 0.8); });
    if (!blob) throw new Error('無法轉成 JPG');
    return { bytes: new Uint8Array(await blob.arrayBuffer()), name: file.name };
  }
  function regAsset(item) {
    var id = newId(), url = URL.createObjectURL(new Blob([item.bytes], { type: 'image/jpeg' }));
    S.assets.set(id, { bytes: item.bytes, url: url, remote: false });
    return { id: id, url: url };
  }
  function replaceImg(img, item) {
    var a = regAsset(item); img.setAttribute('data-asset', a.id); img.src = a.url; dirty(); place();
  }
  function addPhotos(el, list) {
    var th = el.querySelector('.thumbs');
    if (!th) { th = document.createElement('div'); th.className = 'thumbs'; if (el.classList.contains('card')) th.style.marginTop = '10px'; el.appendChild(th); }
    list.forEach(function (it) {
      var a = regAsset(it), im = document.createElement('img');
      im.setAttribute('data-zoom', ''); im.setAttribute('data-asset', a.id); im.alt = ''; im.src = a.url;
      if (el.classList.contains('card')) im.setAttribute('style', 'width:100%;height:120px');
      th.appendChild(im);
    });
    dirty(); place();
  }

  /* modals */
  function modal(html) {
    var m = document.createElement('div'); m.className = 'ed-modal';
    m.innerHTML = '<div class="box">' + html + '</div>';
    m.addEventListener('mousedown', function (e) { if (e.target === m) m.remove(); });
    m.querySelectorAll('input[type=password],input[data-eye]').forEach(eyeify);
    document.body.appendChild(m); return m;
  }
  function pwOk(pw, other) {
    if (pw.length < 8) return '密碼至少 8 個字元（建議 12 個字元以上、英文加數字）';
    if (pw === other) return '訪客密碼與管理密碼不能相同';
    return '';
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function tpe(ms) {
    var o = {}; new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Taipei', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(new Date(ms)).forEach(function (p) { o[p.type] = p.value; });
    return o;
  }
  function fmtX(ms, min) { var p = tpe(ms); return p.year + '-' + p.month + '-' + p.day + ' ' + p.hour + (min ? ':' + p.minute : ' 時'); }
  function genPw() {
    /* 16 chars, no look-alikes (0 O 1 l I), always >=1 letter AND >=1 digit */
    var L = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ', D = '23456789', al = L + D, n = 16, b = C.rnd(n * 2), a = [], i, j, t;
    for (i = 0; i < n; i++) a.push(al[b[i] % al.length]);
    a[0] = L[b[n] % L.length]; a[1] = D[b[n + 1] % D.length];
    for (i = n - 1; i > 0; i--) { j = b[n + (i % n)] % (i + 1); t = a[i]; a[i] = a[j]; a[j] = t; }
    var s = a.join('');
    return /[A-Za-z]/.test(s) && /[0-9]/.test(s) ? s : genPw();
  }
  function guestModal() {
    var d7 = tpe(Date.now() + 7 * 864e5), hours = '';
    for (var h = 0; h < 24; h++) hours += '<option value="' + h + '"' + (h === 23 ? ' selected' : '') + '>' + (h < 10 ? '0' : '') + h + ' 時</option>';
    var yrs = '', mons = '', y0 = +d7.year;
    for (var yy = +tpe(Date.now()).year; yy <= +tpe(Date.now()).year + 5; yy++) yrs += '<option value="' + yy + '"' + (yy === y0 ? ' selected' : '') + '>' + yy + ' 年</option>';
    for (var mo = 1; mo <= 12; mo++) mons += '<option value="' + mo + '"' + (mo === +d7.month ? ' selected' : '') + '>' + mo + ' 月</option>';
    var m = modal('<h3>訪客密碼</h3><p>訪客只能「看」網站，不能修改。可以建立多組，各自設定名稱與期限，也能單獨刪除。</p>' +
      '<div id="glist"></div><h3 style="margin-top:16px">新增訪客密碼</h3>' +
      '<label>名稱／備註（例如：誰、用在哪）</label><input id="gname" autocomplete="off" placeholder="例如：○○大學老師">' +
      '<label>密碼</label><div class="row"><input id="gpw1" data-eye="1" type="text" autocomplete="off" placeholder="至少 8 個字元"><button id="ggen" type="button">隨機產生</button><button id="gcopy" type="button">複製</button></div><p id="gcmsg" class="gmeta"></p>' +
      '<label>期限</label><select id="gmode"><option value="p">永久</option><option value="t">指定到期時間</option></select>' +
      '<div id="gtime" hidden><label>到期時間（台灣時間，到該時整點起無法登入）</label><div class="row"><select id="gyear" aria-label="年">' + yrs + '</select><select id="gmon" aria-label="月">' + mons + '</select><select id="gday" aria-label="日"></select><select id="ghour" aria-label="時">' + hours + '</select></div></div>' +
      '<p class="warn">密碼越長越安全；只有數字的密碼可能被有心人離線猜出。</p>' +
      '<div class="row"><button class="pri" id="gadd" type="button">新增並儲存</button><button id="gclose" type="button">關閉</button></div><p id="gerr" class="warn"></p>');
    function render() {
      var now = Date.now(), box = $('#glist', m);
      if (!S.guests.length) { box.innerHTML = '<p>目前沒有訪客密碼，只有管理密碼能進入。</p>'; return; }
      box.innerHTML = S.guests.map(function (g) {
        var ex = g.x && g.x <= now;
        return '<div class="grow" data-id="' + g.id + '"><b>' + esc(g.name) + '</b> <span class="gst ' + (ex ? 'bad' : 'ok') + '">' + (ex ? '已過期' : '有效') + '</span>' +
          '<div class="gmeta">建立：' + fmtX(g.created, true) + '　到期：' + (g.x ? fmtX(g.x) : '永久') + '</div>' +
          '<div class="gmeta">密碼：<span class="gpv">••••••••</span> <button type="button" class="gshow">顯示</button> <button type="button" class="gdel del">刪除</button></div></div>';
      }).join('');
    }
    render();
    function fillDays(sel) {
      var n = new Date(Date.UTC(+$('#gyear', m).value, +$('#gmon', m).value, 0)).getUTCDate(), cur = sel || +$('#gday', m).value || 1, o = '';
      if (cur > n) cur = n;
      for (var d = 1; d <= n; d++) o += '<option value="' + d + '"' + (d === cur ? ' selected' : '') + '>' + d + ' 日</option>';
      $('#gday', m).innerHTML = o;
    }
    fillDays(+d7.day);
    $('#gyear', m).onchange = $('#gmon', m).onchange = function () { fillDays(); };
    m.addEventListener('click', function (e) {
      var row = e.target.closest && e.target.closest('.grow'); if (!row) return;
      var g = S.guests.filter(function (x) { return x.id === row.getAttribute('data-id'); })[0]; if (!g) return;
      if (e.target.classList.contains('gshow')) { var v = $('.gpv', row); v.textContent = v.textContent === g.pw ? '••••••••' : g.pw; }
      if (e.target.classList.contains('gdel')) {
        var live = S.slots.some(function (s) { return s.id === g.id; });
        if (!confirm('確定要刪除「' + g.name + '」這組訪客密碼嗎？\n刪除後這組密碼就不能再登入' + (live ? '，並會更換內容金鑰、重新加密所有照片（約 1～2 分鐘）。' : '。'))) return;
        S.guests = S.guests.filter(function (x) { return x.id !== g.id; });
        if (live) S.rotate = true;
        dirty(); m.remove(); save();
      }
    });
    $('#gclose', m).onclick = function () { m.remove(); };
    $('#ggen', m).onclick = function () { $('#gpw1', m).value = genPw(); if ($('#gpw1', m)._eye) $('#gpw1', m)._eye(true); $('#gcmsg', m).textContent = '已產生（英文＋數字，已避開 0/O、1/l/I）。可直接修改，記得按「複製」。'; };
    $('#gcopy', m).onclick = function () {
      var v = $('#gpw1', m).value, msg = $('#gcmsg', m);
      if (!v) { msg.textContent = '請先輸入或產生密碼。'; return; }
      function ok() { msg.textContent = '已複製到剪貼簿。'; }
      function old() { var i = $('#gpw1', m); if (i._eye) i._eye(true); i.focus(); i.select(); try { document.execCommand('copy') ? ok() : msg.textContent = '請手動複製（已選取）。'; } catch (e) { msg.textContent = '請手動複製（已選取）。'; } }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(v).then(ok, old); else old();
    };
    $('#gmode', m).onchange = function () { $('#gtime', m).hidden = this.value !== 't'; };
    $('#gadd', m).onclick = function () {
      var name = $('#gname', m).value.trim(), pw = $('#gpw1', m).value, er = pwOk(pw, S.adminPw), x = null;
      if (!er && S.guests.some(function (g) { return g.pw === pw; })) er = '這個密碼已經被另一組訪客使用，請換一個';
      if (!er && $('#gmode', m).value === 't') {
        x = Date.UTC(+$('#gyear', m).value, +$('#gmon', m).value - 1, +$('#gday', m).value, +$('#ghour', m).value) - 8 * 36e5;
      }
      if (er) { $('#gerr', m).textContent = er; return; }
      if (x && x <= Date.now() && !confirm('這個到期時間已經過了，建立後這組密碼會直接是「已過期」。確定嗎？')) return;
      S.guests.push({ id: newId(), name: name || ('訪客 ' + (S.guests.length + 1)), pw: pw, created: Date.now(), x: x });
      dirty(); m.remove(); save();
    };
  }
  function adminModal() {
    var m = modal('<h3>更換管理密碼</h3><p>更換後，請用新密碼登入管理模式。</p><label>新的管理密碼</label><input id="ap1" type="password" autocomplete="new-password"><label>再輸入一次</label><input id="ap2" type="password" autocomplete="new-password">' +
      '<p class="warn">建議 12 個字元以上、英文加數字；只有數字的密碼可能被有心人離線猜出。</p>' +
      '<div class="row"><button class="pri" id="aok" type="button">更換並儲存</button><button id="acancel" type="button">取消</button></div><p id="aerr" class="warn"></p>');
    $('#acancel', m).onclick = function () { m.remove(); };
    $('#aok', m).onclick = function () {
      var a = $('#ap1', m).value, b = $('#ap2', m).value;
      if (a !== b) { $('#aerr', m).textContent = '兩次輸入不一致'; return; }
      var e = pwOk(a, null); if (!e && S.guests.some(function (g) { return g.pw === a; })) e = '管理密碼不能與任何一組訪客密碼相同'; if (e) { $('#aerr', m).textContent = e; return; }
      S.adminPw = a; S.rotate = true; S.tokRewrap = true; dirty(); m.remove(); save();
    };
  }
  function ghModal() {
    var c = cfgGet();
    var m = modal('<h3>GitHub 設定</h3><p>權杖已用管理密碼加密存在網站資料裡，任何裝置用管理密碼登入都會自動取用，一般不用貼。只有要換新權杖時才需要貼。</p>' +
      '<label>GitHub 帳號</label><input id="go" value="' + (c.owner || '') + '"><label>Repo 名稱</label><input id="gr" value="' + (c.repo || '') + '">' +
      '<label>權杖（Fine-grained token）' + (c.token ? '：已設定，留空表示不變' : '') + '</label><input id="gt" type="password" autocomplete="off" placeholder="github_pat_…">' +
      '<div class="row"><button class="pri" id="gsave" type="button">儲存並測試</button>' + (c.token ? '<button id="gclr" type="button">清除權杖</button>' : '') + '<button id="gx" type="button">關閉</button></div><p id="gres"></p>');
    $('#gx', m).onclick = function () { m.remove(); };
    var clr = $('#gclr', m); if (clr) clr.onclick = function () { c.token = ''; cfgSet(c); m.remove(); status('已清除這台裝置上的權杖'); };
    $('#gsave', m).onclick = async function () {
      var n = { owner: $('#go', m).value.trim(), repo: $('#gr', m).value.trim(), token: $('#gt', m).value.trim() || c.token || '' };
      var r = $('#gres', m); r.textContent = '測試中…';
      try {
        await GH.test(n);
        var changed = n.token && n.token !== S.tok;
        if (changed) {
          r.textContent = '連線成功，正在用管理密碼加密並同步權杖…';
          await GH.commit(n, [await tokFile(n.token)], { message: 'Update token wrap' });
          S.tok = n.token;
        }
        cfgSet(n);
        r.textContent = '連線成功，有寫入權限。'; status('GitHub 設定完成', 'ok');
      }
      catch (e) { r.textContent = '失敗：' + e.message; }
    };
  }

  /* save */
  function serialize() {
    var c = $('#site').cloneNode(true);
    c.querySelectorAll('[contenteditable]').forEach(function (e) { e.removeAttribute('contenteditable'); e.removeAttribute('spellcheck'); });
    c.querySelectorAll('.ed-sel').forEach(function (e) { e.classList.remove('ed-sel'); if (!e.getAttribute('class')) e.removeAttribute('class'); });
    c.querySelectorAll('img[data-asset]').forEach(function (i) { i.removeAttribute('src'); });
    c.querySelectorAll('script,iframe,object,embed').forEach(function (e) { e.remove(); });
    c.querySelectorAll('*').forEach(function (e) { Array.prototype.slice.call(e.attributes).forEach(function (a) { if (/^on/i.test(a.name)) e.removeAttribute(a.name); }); });
    return c.innerHTML;
  }
  async function save() {
    if (S.saving) return;
    if (S.tokP) await S.tokP;
    var cfg = cfgGet();
    if (!cfg.token || !cfg.owner || !cfg.repo) { status('請先設定 GitHub 權杖', 'err'); ghModal(); return; }
    S.saving = true; $('#ed-save').disabled = true;
    try {
      hideTools();
      status('加密中…');
      var html = serialize();
      var ids = {}; html.replace(/data-asset="([0-9a-f]+)"/g, function (_, id) { ids[id] = 1; });
      var now = Date.now();
      var exSlot = S.guests.some(function (g) { return g.x && g.x <= now && S.slots.some(function (s) { return s.id === g.id; }); });
      // a changed key is needed when a guest was removed, an expired guest still had a live slot, or the expiry bot removed one
      var rotate = S.rotate || S.px || exSlot, raw = rotate ? C.newKey() : S.raw, epoch = rotate ? C.hex(C.rnd(6)) : S.epoch;
      var key = rotate ? await C.importKey(raw) : S.key;
      var slots = [];
      for (var gi = 0; gi < S.guests.length; gi++) {
        var g = S.guests[gi];
        if (g.x && g.x <= now) continue;
        var old = rotate ? null : S.slots.filter(function (s) { return s.id === g.id && (s.x || null) === (g.x || null); })[0];
        slots.push(old || await C.makeSlot(S.gs, g.pw, g.id, raw, g.x));
      }
      var manifest = await C.makeManifest2({ raw: raw, adm: S.adm, adminPw: S.adminPw, gs: S.gs, slots: slots, epoch: epoch, content: { html: html, title: S.title }, admin: { guests: S.guests } });
      var files = [{ path: 'data/c.json', bytes: enc.encode(JSON.stringify(manifest)) }];
      var keep = new Set();
      var newRemote = [];
      for (var id in ids) {
        var a = S.assets.get(id);
        if (!a) throw new Error('有照片還沒載入完成，請稍候再儲存');
        var p = 'data/a/' + id + '.bin'; keep.add(p);
        if (rotate || !a.remote) { files.push({ path: p, bytes: await C.encAsset(key, id, a.bytes) }); newRemote.push(id); }
      }
      if (S.tokRewrap) files.push(await tokFile(cfg.token));
      status('上傳到 GitHub…');
      var res = await GH.commit(cfg, files, { keep: keep, message: 'Update content' });
      newRemote.forEach(function (i) { S.assets.get(i).remote = true; });
      S.raw = raw; S.key = key; S.epoch = epoch; S.rotate = false; S.dirty = false; S.manifest = manifest; S.slots = slots; S.px = false;
      if (S.tokRewrap) { S.tokRewrap = false; if (!S.tok) S.tok = cfg.token; }
      $('#ed-save').classList.remove('dirty');
      status('已儲存到 GitHub，等待網站更新（約 1 分鐘）…', 'ok');
      waitLive(manifest.d);
    } catch (e) {
      status('儲存失敗：' + (e.message || e), 'err');
    } finally { S.saving = false; $('#ed-save').disabled = false; }
  }
  async function waitLive(d) {
    var t0 = Date.now();
    while (Date.now() - t0 < 240000) {
      await new Promise(function (r) { setTimeout(r, 6000); });
      try {
        var m = await fetchManifest();
        if (m.d === d) { status('✓ 已儲存，網站已更新上線（' + new Date().toLocaleTimeString() + '）', 'ok'); return; }
      } catch (e) {}
      if (S.dirty) return;
    }
    status('已儲存到 GitHub；網站更新可能再等幾分鐘才會看到', 'ok');
  }
})();
