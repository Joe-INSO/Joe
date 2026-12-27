/* Minimal GitHub Git Data API helper: one atomic commit for many files. Browser + Node. */
(function (g) {
  'use strict';
  var API = 'https://api.github.com';

  async function call(cfg, path, method, body) {
    var h = { 'Authorization': 'Bearer ' + cfg.token, 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
    if (body) h['Content-Type'] = 'application/json';
    var r;
    try { r = await fetch(API + path, { method: method || 'GET', cache: 'no-store', headers: h, body: body ? JSON.stringify(body) : undefined }); }
    catch (e) { throw new Error('無法連線到 GitHub，請檢查網路'); }
    var j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok) {
      var m = j.message || ('HTTP ' + r.status);
      if (r.status === 401) m = '權杖無效或已過期，請到「GitHub 設定」貼上新的權杖';
      else if (r.status === 403) m = '權杖沒有權限或被限流（' + m + '）';
      else if (r.status === 404) m = '找不到這個 repo，或權杖沒有它的權限（請確認權杖只選了這個 repo，且 Contents 為讀寫）';
      else if (r.status === 422 && /fast forward|reference/i.test(j.message || '')) m = '有其他裝置同時修改了網站，請重新整理頁面後再改一次';
      var e = new Error(m); e.status = r.status; e.detail = j.message; throw e;
    }
    return j;
  }
  function toB64(u8) { return g.PF.b64e(u8); }

  async function test(cfg) {
    var repo = await call(cfg, '/repos/' + cfg.owner + '/' + cfg.repo);
    if (!repo.permissions || !repo.permissions.push) throw new Error('權杖只能讀取，沒有寫入權限（Contents 要設成 Read and write）');
    return repo;
  }

  // files: [{path, bytes:Uint8Array}], opts: {keep:Set(paths under data/a/ to keep), message}
  async function commit(cfg, files, opts) {
    var last;
    for (var n = 0; n < 3; n++) {
      try { return await commit1(cfg, files, opts); }
      catch (e) {
        last = e;
        if (!(e.status === 422 || e.status === 409 || e.status >= 500)) throw e;
        await new Promise(function (r) { setTimeout(r, 2500 * (n + 1)); });
      }
    }
    throw last;
  }
  async function commit1(cfg, files, opts) {
    opts = opts || {};
    var o = cfg.owner, r = cfg.repo, base = '/repos/' + o + '/' + r;
    var repo = await test(cfg);
    var br = repo.default_branch;
    var ref = await call(cfg, base + '/git/ref/heads/' + br);
    var head = ref.object.sha;
    var cm = await call(cfg, base + '/git/commits/' + head);
    var tree = await call(cfg, base + '/git/trees/' + cm.tree.sha + '?recursive=1');
    var entries = [];
    var i = 0;
    async function worker() {
      while (i < files.length) {
        var f = files[i++];
        var b = await call(cfg, base + '/git/blobs', 'POST', { content: toB64(f.bytes), encoding: 'base64' });
        entries.push({ path: f.path, mode: '100644', type: 'blob', sha: b.sha });
      }
    }
    var ws = []; for (var k = 0; k < 4; k++) ws.push(worker());
    await Promise.all(ws);
    if (opts.keep) {
      var written = {}; files.forEach(function (f) { written[f.path] = 1; });
      (tree.tree || []).forEach(function (t) {
        if (t.type === 'blob' && t.path.indexOf('data/a/') === 0 && !opts.keep.has(t.path) && !written[t.path])
          entries.push({ path: t.path, mode: '100644', type: 'blob', sha: null });
      });
    }
    var nt = await call(cfg, base + '/git/trees', 'POST', { base_tree: cm.tree.sha, tree: entries });
    var nc = await call(cfg, base + '/git/commits', 'POST', { message: opts.message || 'Update site', tree: nt.sha, parents: [head] });
    await call(cfg, base + '/git/refs/heads/' + br, 'PATCH', { sha: nc.sha, force: false });
    return { commit: nc.sha, branch: br };
  }
  g.PFGH = { commit: commit, test: test, call: call };
})(typeof globalThis !== 'undefined' ? globalThis : window);
