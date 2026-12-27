/* AES-GCM + PBKDF2-SHA256 helpers. Runs in browsers and Node (WebCrypto). */
(function (g) {
  'use strict';
  var subtle = g.crypto.subtle, enc = new TextEncoder(), dec = new TextDecoder();
  var ITER = 1000000, MIN_ITER = 600000, MAX_ITER = 20000000;

  function b64e(u8) { var s = '', C = 0x8000; for (var i = 0; i < u8.length; i += C) s += String.fromCharCode.apply(null, u8.subarray(i, i + C)); return btoa(s); }
  function b64d(s) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  function rnd(n) { return g.crypto.getRandomValues(new Uint8Array(n)); }
  function hex(u8) { return Array.prototype.map.call(u8, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  function cat(a, b) { var o = new Uint8Array(a.length + b.length); o.set(a, 0); o.set(b, a.length); return o; }

  async function kdf(pw, salt, iter) {
    var k = await subtle.importKey('raw', enc.encode(String(pw).normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
    return subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: salt, iterations: iter }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function encBytes(key, u8, aad) {
    var iv = rnd(12);
    var ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv: iv, additionalData: enc.encode(aad) }, key, u8));
    return cat(iv, ct);
  }
  async function decBytes(key, u8, aad) {
    var iv = u8.subarray(0, 12), ct = u8.subarray(12);
    return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: iv, additionalData: enc.encode(aad) }, key, ct));
  }
  async function wrap(pw, raw, aad, iter) {
    var salt = rnd(16), wk = await kdf(pw, salt, iter);
    var blob = await encBytes(wk, raw, aad);
    return { s: b64e(salt), c: b64e(blob) };
  }
  async function unwrap(pw, w, aad, iter) {
    try {
      var wk = await kdf(pw, b64d(w.s), iter);
      return await decBytes(wk, b64d(w.c), aad);
    } catch (e) { return null; }
  }
  function decoy() { return { s: b64e(rnd(16)), c: b64e(rnd(12 + 32 + 16)) }; }
  function newKey() { return rnd(32); }
  function importKey(raw) { return subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']); }

  async function makeManifest(o) {
    var key = await importKey(o.raw);
    var d = b64e(await encBytes(key, enc.encode(JSON.stringify(o.content)), 'content'));
    var wa = await wrap(o.adminPw, o.raw, 'wrap-a', o.iter || ITER);
    var wg = o.guestPw ? await wrap(o.guestPw, o.raw, 'wrap-g', o.iter || ITER) : decoy();
    return { v: 1, iter: o.iter || ITER, ep: o.epoch, wa: wa, wg: wg, d: d };
  }
  // returns {role, raw} or null
  async function openManifest(m, pw) {
    var it = m.iter | 0;
    if (it < MIN_ITER || it > MAX_ITER) return null;
    var raw = await unwrap(pw, m.wa, 'wrap-a', it);
    if (raw && raw.length === 32) return { role: 'admin', raw: raw };
    raw = await unwrap(pw, m.wg, 'wrap-g', it);
    if (raw && raw.length === 32) return { role: 'guest', raw: raw };
    return null;
  }
  async function readContent(m, key) {
    return JSON.parse(dec.decode(await decBytes(key, b64d(m.d), 'content')));
  }
  function encAsset(key, id, bytes) { return encBytes(key, bytes, 'asset:' + id); }
  function decAsset(key, id, u8) { return decBytes(key, u8, 'asset:' + id); }

  // token wrap: own salt, AAD 'wrap-token', keyed only by the admin password (never the content key)
  async function wrapToken(pw, token) {
    var w = await wrap(pw, enc.encode(token), 'wrap-token', ITER);
    return { v: 1, iter: ITER, s: w.s, c: w.c };
  }
  async function openToken(pw, t) {
    var it = t && t.iter | 0;
    if (!t || it < MIN_ITER || it > MAX_ITER) return null;
    var u = await unwrap(pw, t, 'wrap-token', it);
    return u ? dec.decode(u) : null;
  }

  g.PF = { wrapToken: wrapToken, openToken: openToken, ITER: ITER, b64e: b64e, b64d: b64d, rnd: rnd, hex: hex, newKey: newKey, importKey: importKey,
    makeManifest: makeManifest, openManifest: openManifest, readContent: readContent, encAsset: encAsset, decAsset: decAsset };
})(typeof globalThis !== 'undefined' ? globalThis : window);
