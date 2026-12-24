// ==UserScript==
// @name         GitHub 星标分类（标签管理）
// @namespace    https://eta.local/gh-star-tags
// @version      2.7.6
// @description  给 GitHub 星标仓库打标签分类；左侧垂直标签树（内联排序/反转、展开记忆）、常用入口（星标/复刻/我的仓库/开发者设置）、仓库页星标旁「▾ 加入列表」恢复 GitHub 移动端被移除的 Star Lists 入口、深浅色自适应、坚果云 WebDAV 同步｜AI 生成的自用脚本
// @author       Eta (AI 生成)
// @match        https://github.com/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// @connect      dav.jianguoyun.com
// @connect      jianguoyun.com
// @run-at       document-idle
// @license      MIT
// @homepageURL  https://github.com/Apingkk/gh-star-tags
// @supportURL   https://github.com/Apingkk/gh-star-tags/issues
// ==/UserScript==

(function () {
  'use strict';
  // AI 生成的自用脚本，仅供个人使用与参考，不保证长期维护。
  if (!/^https:\/\/github\.com\//.test(location.href)) return;

  var KEY = 'gh_star_tags_v1';
  var SYNC_KEY = 'gh_star_tags_sync_v1';
  var UI_KEY = 'gh_star_tags_ui_v1';

  var state = GM_getValue(KEY, { tags: [], map: {} });
  if (!state || typeof state !== 'object') state = { tags: [], map: {} };
  if (!Array.isArray(state.tags)) state.tags = [];
  if (!state.map || typeof state.map !== 'object') state.map = {};

  var syncCfg = GM_getValue(SYNC_KEY, {
    url: 'https://dav.jianguoyun.com/dav/gh-star-tags.json',
    user: '',
    pass: '',
    lastSync: 0
  });

  var ui = GM_getValue(UI_KEY, null);
  if (!ui || typeof ui !== 'object') ui = {};
  if (typeof ui.fab !== 'boolean') ui.fab = true;
  if (ui.sortMode !== 'alpha' && ui.sortMode !== 'default') ui.sortMode = 'default';
  ui.sortRev = !!ui.sortRev;
  ui.sortOpen = !!ui.sortOpen;
  if (ui.btnPos && (typeof ui.btnPos.x !== 'number' || typeof ui.btnPos.y !== 'number')) ui.btnPos = null;
  if (!Array.isArray(ui.expanded)) ui.expanded = [];
  if (typeof ui.lastPanel !== 'string') ui.lastPanel = 'manager';

  function save() {
    GM_setValue(KEY, state);
    try { renderSidebar(); } catch (e) {}
  }
  function saveCfg() { GM_setValue(SYNC_KEY, syncCfg); }
  function saveUi() { GM_setValue(UI_KEY, ui); }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function utf8ToB64(str) {
    var bytes = new TextEncoder().encode(str);
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function toast(msg) {
    var s = getShadow();
    var box = s.querySelector('#toasts');
    var d = document.createElement('div');
    d.className = 'toast';
    d.textContent = msg;
    box.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 2600);
  }

  var RESERVED = {
    login: 1, logout: 1, join: 1, settings: 1, notifications: 1, explore: 1, topics: 1,
    marketplace: 1, sponsors: 1, stars: 1, new: 1, organizations: 1, pricing: 1,
    features: 1, security: 1, enterprise: 1, events: 1, about: 1, site: 1, contact: 1,
    pulls: 1, issues: 1, codespaces: 1, dashboard: 1, search: 1, collections: 1,
    trending: 1, orgs: 1, users: 1, apps: 1, account: 1, discussions: 1
  };

  function currentRepo() {
    var m = location.pathname.match(/^\/([^\/]+)\/([^\/]+)\/?$/);
    if (!m) return null;
    if (RESERVED[m[1].toLowerCase()]) return null;
    return m[1] + '/' + m[2];
  }

  function countsMap() {
    var c = {};
    Object.keys(state.map).forEach(function (r) {
      (state.map[r] || []).forEach(function (t) { c[t] = (c[t] || 0) + 1; });
    });
    return c;
  }

  // ---------- 同步核心 ----------
  function normalizeState(o) {
    if (!o || typeof o !== 'object') return { tags: [], map: {} };
    var r = { tags: [], map: {} };
    if (Array.isArray(o.tags)) r.tags = o.tags.filter(function (t) { return typeof t === 'string' && t; });
    if (o.map && typeof o.map === 'object') {
      Object.keys(o.map).forEach(function (repo) {
        var arr = o.map[repo];
        if (!Array.isArray(arr)) return;
        var clean = [];
        arr.forEach(function (t) { if (typeof t === 'string' && t && clean.indexOf(t) === -1) clean.push(t); });
        if (!clean.length) return;
        clean.forEach(function (t) { if (r.tags.indexOf(t) === -1) r.tags.push(t); });
        r.map[repo] = clean;
      });
    }
    return r;
  }

  function mergeStates(a, b) {
    var A = normalizeState(a), B = normalizeState(b);
    var out = { tags: A.tags.slice(), map: {} };
    B.tags.forEach(function (t) { if (out.tags.indexOf(t) === -1) out.tags.push(t); });
    var repos = {};
    Object.keys(A.map).forEach(function (r) { repos[r] = 1; });
    Object.keys(B.map).forEach(function (r) { repos[r] = 1; });
    Object.keys(repos).forEach(function (r) {
      var t = [];
      (A.map[r] || []).concat(B.map[r] || []).forEach(function (x) { if (t.indexOf(x) === -1) t.push(x); });
      if (t.length) out.map[r] = t;
    });
    return out;
  }

  function targetUrl() {
    var url = (syncCfg.url || '').trim();
    if (!url) return '';
    url = url.split('?')[0];
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
    url = url.replace(/([^:]\/)\/+/g, '$1');
    if (/dav\.jianguoyun\.com/i.test(url) && !/\/dav\//i.test(url)) {
      url = url.replace(/(dav\.jianguoyun\.com)(\/?)/i, '$1/dav/');
    }
    if (/\/$/.test(url)) url += 'gh-star-tags.json';
    if (!/\.json$/i.test(url)) url += '/gh-star-tags.json';
    return url;
  }

  function davDir(u) {
    return u.replace(/[^\/]*$/, '');
  }

  function davRequest(method, url, body, cb) {
    if (!url) { cb('请先在设置里填写 WebDAV 地址'); return; }
    if (!syncCfg.user || !syncCfg.pass) { cb('请先填写坚果云账号和应用密码'); return; }
    GM_xmlhttpRequest({
      method: method,
      url: url,
      headers: {
        'Authorization': 'Basic ' + utf8ToB64(syncCfg.user + ':' + syncCfg.pass),
        'Content-Type': 'application/json; charset=utf-8'
      },
      data: body || undefined,
      timeout: 30000,
      onload: function (res) {
        if (res.status >= 200 && res.status < 300) cb(null, res.responseText || '', res.status);
        else if (res.status === 401) cb('账号或应用密码错误（401）。注意要用坚果云「应用密码」，不是登录密码', '', res.status);
        else cb('HTTP ' + res.status + ' ' + (res.statusText || ''), '', res.status);
      },
      onerror: function () { cb('网络错误，请检查网络或地址'); },
      ontimeout: function () { cb('请求超时'); }
    });
  }

  function ensureDir(url, cb) {
    var dir = davDir(url);
    if (!dir || !/\/dav\//i.test(dir)) { cb(null); return; }
    davRequest('MKCOL', dir, null, function () { cb(null); });
  }

  function pullRemote(cb) {
    davRequest('GET', targetUrl(), null, function (err, text, status) {
      if (status === 404) { cb('__NOT_FOUND__'); return; }
      if (err) { cb(err); return; }
      try {
        cb(null, normalizeState(JSON.parse(text)));
      } catch (e) { cb('云端文件不是有效 JSON'); }
    });
  }

  function pushRemote(st, cb) {
    var url = targetUrl();
    var body = JSON.stringify(normalizeState(st), null, 1);
    davRequest('PUT', url, body, function (err, _t, status) {
      if (!err) {
        syncCfg.lastSync = Date.now();
        saveCfg();
        cb(null);
        return;
      }
      if (status === 404 || status === 409) {
        ensureDir(url, function () {
          davRequest('PUT', url, body, function (err2) {
            if (err2) { cb(err2); return; }
            syncCfg.lastSync = Date.now();
            saveCfg();
            cb(null);
          });
        });
        return;
      }
      cb(err);
    });
  }

  function doUpload(cb) {
    pushRemote(state, function (err) {
      if (err) { cb('上传失败：' + err); return; }
      cb(null, '已上传（' + Object.keys(state.map).length + ' 个仓库）');
    });
  }

  function doDownload(cb) {
    pullRemote(function (err, remote) {
      if (err === '__NOT_FOUND__') { cb('云端还没有这个文件，先点一次上传'); return; }
      if (err) { cb('下载失败：' + err); return; }
      state = remote;
      save();
      syncCfg.lastSync = Date.now();
      saveCfg();
      cb(null, '已用云端数据覆盖本地（' + Object.keys(state.map).length + ' 个仓库）');
    });
  }

  function doMerge(cb) {
    pullRemote(function (err, remote) {
      if (err === '__NOT_FOUND__') {
        pushRemote(state, function (e2) {
          if (e2) cb('云端无文件且上传失败：' + e2);
          else cb(null, '云端无文件，已把本地数据上传');
        });
        return;
      }
      if (err) { cb('下载失败：' + err); return; }
      state = mergeStates(state, remote);
      save();
      pushRemote(state, function (e2) {
        if (e2) { cb('合并后上传失败：' + e2); return; }
        cb(null, '合并完成，共 ' + Object.keys(state.map).length + ' 个仓库（本地 ∪ 云端）');
      });
    });
  }

  // ---------- 影子 DOM 容器 ----------
  var host = null, shadow = null;
  var btnDragging = false;

  var CSS =
    ':host{--bg:#ffffff;--fg:#1f2328;--border:#d0d7de;--muted:#656d76;--hover:#f3f4f6;--accent:#0969da;' +
    '--chip-bg:#ddf4ff;--chip-bd:#b6e3ff;--chip-fg:#0550ae;--danger:#cf222e;--ok:#1a7f37;' +
    '--btn-bg:#f6f8fa;--btn-hover:#eaeef2;--btn-bd:#d0d7de;--mask:rgba(0,0,0,.45);' +
    '--shadow:0 8px 30px rgba(0,0,0,.3);--sbar-shadow:2px 0 12px rgba(0,0,0,.12);--toast-bg:#1f2328;--toast-fg:#ffffff}' +
    '@media (prefers-color-scheme: dark){:host{--bg:#0d1117;--fg:#e6edf3;--border:#30363d;--muted:#8b949e;--hover:#161b22;' +
    '--accent:#58a6ff;--chip-bg:#0c2d6b;--chip-bd:#1f6feb;--chip-fg:#9ecbff;--danger:#f85149;--ok:#3fb950;' +
    '--btn-bg:#21262d;--btn-hover:#30363d;--btn-bd:#30363d;--mask:rgba(0,0,0,.65);' +
    '--shadow:0 8px 30px rgba(0,0,0,.6);--sbar-shadow:2px 0 12px rgba(0,0,0,.5);--toast-bg:#e6edf3;--toast-fg:#0d1117}}' +
    '*{box-sizing:border-box}' +
    '.mask{position:fixed;inset:0;background:var(--mask);display:flex;align-items:center;justify-content:center;pointer-events:auto;padding:16px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}' +
    '.panel{background:var(--bg);color:var(--fg);border:1px solid var(--border);border-radius:12px;box-shadow:var(--shadow);max-width:520px;width:100%;max-height:82vh;display:flex;flex-direction:column;overflow:hidden}' +
    '.hd{padding:12px 16px;border-bottom:1px solid var(--border);font-weight:600;display:flex;justify-content:space-between;align-items:center;gap:8px}' +
    '.hd small{font-weight:400;color:var(--muted);font-size:12px;word-break:break-all}' +
    '.bd{padding:12px 16px;overflow:auto;display:flex;flex-direction:column;gap:10px}' +
    '.ft{padding:10px 16px;border-top:1px solid var(--border);display:flex;justify-content:flex-end;gap:8px}' +
    'button{cursor:pointer;font-size:13px;border-radius:6px;border:1px solid var(--btn-bd);background:var(--btn-bg);color:var(--fg);padding:5px 12px}' +
    'button:hover{background:var(--btn-hover)}' +
    'button.primary{background:#1f883d;border-color:#1a7f37;color:#fff}' +
    'button.primary:hover{background:#1a7f37}' +
    'button.danger{color:var(--danger)}' +
    '.chips{display:flex;flex-wrap:wrap;gap:6px}' +
    '.chip{display:inline-flex;align-items:center;gap:4px;border:1px solid var(--btn-bd);border-radius:999px;padding:2px 10px;font-size:12px;cursor:pointer;user-select:none;background:var(--bg);color:var(--fg)}' +
    '.chip.on{background:var(--accent);border-color:var(--accent);color:#fff}' +
    'input[type=text],input[type=password]{padding:5px 8px;border:1px solid var(--btn-bd);border-radius:6px;font-size:13px;flex:1;min-width:0;color:var(--fg);background:var(--bg)}' +
    '.row{display:flex;gap:6px;align-items:center}' +
    '.row label{font-size:12px;color:var(--muted);width:70px;flex:none}' +
    '.list{display:flex;flex-direction:column;gap:2px}' +
    '.item{display:flex;gap:8px;align-items:center;padding:5px 4px;border-bottom:1px solid var(--border)}' +
    '.item a{color:var(--accent);text-decoration:none;font-size:13px;flex:1;word-break:break-all}' +
    '.item .tags{display:flex;gap:4px;flex-wrap:wrap}' +
    '.item .tg{font-size:11px;background:var(--chip-bg);border:1px solid var(--chip-bd);border-radius:999px;padding:1px 7px;color:var(--chip-fg)}' +
    '.muted{color:var(--muted);font-size:12px}' +
    '.ok{color:var(--ok)}' +
    '.err{color:var(--danger)}' +
    '.sec-title{font-size:12px;font-weight:600;color:var(--muted);margin-top:4px}' +
    '.tog{display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer}' +
    '.trow{display:flex;align-items:center;gap:4px;padding:4px 0;border-bottom:1px solid var(--border)}' +
    '.trow .tn{flex:1;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.trow .tc{font-size:11px;color:var(--muted);flex:none;margin-right:4px}' +
    '.trow button{padding:2px 6px;font-size:12px}' +
    '.sbar{position:fixed;left:0;top:0;bottom:0;width:248px;max-width:78vw;background:var(--bg);color:var(--fg);border-right:1px solid var(--border);box-shadow:var(--sbar-shadow);display:flex;flex-direction:column;pointer-events:auto;transform:translateX(-102%);transition:transform .18s ease;z-index:2147483001;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}' +
    '.sbar.open{transform:none}' +
    '.sbar-hd{display:flex;align-items:center;justify-content:space-between;padding:10px 12px;border-bottom:1px solid var(--border);font-size:13px;font-weight:600;gap:8px}' +
    '.sbar-hd button{padding:2px 8px;font-size:12px}' +
    '.sbar-hd-r{display:flex;gap:6px;align-items:center}' +
    '.sbar-ft button.on{background:var(--accent);border-color:var(--accent);color:#fff}' +
    '.sbar-bd{flex:1;overflow:auto;padding:8px;-webkit-overflow-scrolling:touch}' +
    '.sortpanel{display:none;margin-bottom:6px;padding:8px;border:1px solid var(--border);border-radius:8px;background:var(--hover)}' +
    '.sortpanel.open{display:block}' +
    '.sortpanel .sp-row{display:flex;align-items:center;gap:6px;padding:3px 0;font-size:12px;color:var(--fg)}' +
    '.sortpanel .sp-lab{color:var(--muted);width:52px;flex:none}' +
    '.sortpanel .chip{padding:1px 9px;font-size:11px}' +
    '.sortpanel .tog{font-size:12px;gap:6px}' +
    '.sbar-nav{display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:8px 8px 4px}' +
    '.sbar-nav a{display:flex;align-items:center;justify-content:center;gap:4px;padding:6px 4px;font-size:12px;text-decoration:none;border:1px solid var(--border);border-radius:8px;background:var(--btn-bg);color:var(--fg);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.sbar-nav a:hover{background:var(--btn-hover)}' +
    '.sbar-div{height:1px;background:var(--border);margin:2px 8px 6px}' +
    '.sbar-ft{display:flex;gap:8px;padding:8px;border-top:1px solid var(--border)}' +
    '.sbar-ft button{flex:1}' +
    '.sbar .tg-row{display:flex;align-items:center;gap:6px;padding:6px 8px;border-radius:6px;cursor:pointer;font-size:13px;user-select:none}' +
    '.sbar .tg-row:hover{background:var(--hover)}' +
    '.sbar .tg-row .cnt{margin-left:auto;color:var(--muted);font-size:11px}' +
    '.sbar .tg-row .arw{width:12px;text-align:center;color:var(--muted);font-size:10px;transition:transform .15s}' +
    '.sbar .tg-row.opened .arw{transform:rotate(90deg)}' +
    '.sbar .kids{display:none;margin-left:14px;border-left:1px solid var(--border);padding-left:6px}' +
    '.sbar .kids.open{display:block}' +
    '.sbar .repo{display:block;padding:4px 8px;border-radius:6px;font-size:12px;color:var(--accent);text-decoration:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.sbar .repo:hover{background:var(--hover)}' +
    '.sbar .empty{font-size:12px;color:var(--muted);padding:6px 8px}' +
    '.sbar-mask{position:fixed;inset:0;background:var(--mask);pointer-events:auto;z-index:2147483000;display:none}' +
    '.sbar-mask.open{display:block}' +
    '.sbar-btn{position:fixed;left:0;top:42%;z-index:2147483002;pointer-events:auto;border-radius:0 999px 999px 0;padding:10px 8px 10px 6px;font-size:13px;border:1px solid var(--border);border-left:0;background:var(--bg);color:var(--fg);box-shadow:0 2px 8px rgba(0,0,0,.15);cursor:grab;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}' +
    '.sbar-btn.dragging{cursor:grabbing;opacity:.85}' +
    '.fab{position:fixed;right:14px;bottom:14px;z-index:2147483002;pointer-events:auto;font-size:12px;padding:8px 14px;border-radius:999px;border:1px solid #1f2328;background:#1f2328;color:#fff;box-shadow:0 4px 14px rgba(0,0,0,.35);cursor:pointer}' +
    '@media (prefers-color-scheme: dark){.fab{background:#e6edf3;color:#0d1117;border-color:#e6edf3}}' +
    '.repo-tagbtn{position:fixed;right:14px;bottom:56px;z-index:2147483002;pointer-events:auto;font-size:12px;padding:8px 12px;border-radius:999px;border:1px solid var(--btn-bd);background:var(--btn-bg);color:var(--fg);box-shadow:0 2px 8px rgba(0,0,0,.2);cursor:pointer;max-width:46vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.repo-tagbtn.has{background:var(--chip-bg);border-color:var(--chip-bd);color:var(--chip-fg)}' +
    '.toasts{position:fixed;left:50%;bottom:80px;transform:translateX(-50%);z-index:2147483647;pointer-events:none;display:flex;flex-direction:column;gap:6px;align-items:center}' +
    '.toast{background:var(--toast-bg);color:var(--toast-fg);padding:8px 14px;border-radius:8px;font-size:13px;box-shadow:0 4px 16px rgba(0,0,0,.35);max-width:80vw}';

  function getShadow() {
    if (shadow) return shadow;
    host = document.createElement('div');
    host.id = 'ghst-host';
    host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483000;';
    shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = '<style>' + CSS + '</style>' +
      '<div class="sbar" id="sbar">' +
        '<div class="sbar-hd"><span>🏷 星标分类</span><span class="sbar-hd-r"><button id="sbar-sort" title="排序">⇅</button><button id="sbar-close">收起</button></span></div>' +
        '<div class="sbar-nav" id="sbar-nav"></div>' +
        '<div class="sbar-div"></div>' +
        '<div class="sbar-bd"><div class="sortpanel" id="sbar-sortpanel"></div><div id="sbar-tree"></div></div>' +
        '<div class="sbar-ft"><button id="sbar-manage">🏷 管理</button><button id="sbar-settings">⚙ 设置</button></div>' +
      '</div>' +
      '<div class="sbar-mask" id="sbar-mask"></div>' +
      '<button class="sbar-btn" id="sbar-btn">🏷</button>' +
      '<button class="fab" id="ghst-fab">🏷 星标分类</button>' +
      '<button class="repo-tagbtn" id="ghst-tagbtn" style="display:none"></button>' +
      '<div class="mask" id="modal-mask" style="display:none"><div class="panel"></div></div>' +
      '<div class="toasts" id="toasts"></div>';
    document.documentElement.appendChild(host);

    var mask = shadow.querySelector('#modal-mask');
    mask.addEventListener('click', function (e) { if (e.target === mask) closeModal(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { closeModal(); closeSidebar(); }
    });

    // --- 垂直标签侧栏 ---
    var sbar = shadow.querySelector('#sbar');
    var sbarMask = shadow.querySelector('#sbar-mask');
    var sbarTree = shadow.querySelector('#sbar-tree');

    shadow.querySelector('#sbar-btn').addEventListener('click', function () {
      if (btnDragging) return;
      if (sbar.classList.contains('open')) closeSidebar(); else openSidebar();
    });
    bindBtnDrag();
    shadow.querySelector('#sbar-close').addEventListener('click', closeSidebar);
    sbarMask.addEventListener('click', closeSidebar);
    shadow.querySelector('#sbar-sort').addEventListener('click', function () {
      ui.sortOpen = !ui.sortOpen;
      saveUi();
      renderSortPanel();
    });
    shadow.querySelector('#sbar-sortpanel').addEventListener('click', function (e) {
      var c = e.target.closest('.chip[data-m]');
      if (c) {
        ui.sortMode = c.getAttribute('data-m') === 'alpha' ? 'alpha' : 'default';
        saveUi();
        renderSortPanel();
        renderSidebar();
      }
    });
    shadow.querySelector('#sbar-sortpanel').addEventListener('change', function (e) {
      if (e.target && e.target.id === 'sp-rev') {
        ui.sortRev = !!e.target.checked;
        saveUi();
        renderSortPanel();
        renderSidebar();
      }
    });
    shadow.querySelector('#sbar-manage').addEventListener('click', toggleFab);
    shadow.querySelector('#sbar-settings').addEventListener('click', function () {
      openSettings();
    });
    shadow.querySelector('#ghst-fab').addEventListener('click', function () {
      if (ui.lastPanel === 'settings') openSettings(); else openManager();
    });
    shadow.querySelector('#ghst-tagbtn').addEventListener('click', function () {
      var r = this.getAttribute('data-repo');
      if (r) openEditor(r);
    });

    sbarTree.addEventListener('click', function (e) {
      var row = e.target.closest('.tg-row');
      if (!row) return;
      toggleExpanded(row.getAttribute('data-tag'));
    });

    return shadow;
  }

  function openSidebar() {
    if (!shadow) return;
    shadow.querySelector('#sbar').classList.add('open');
    shadow.querySelector('#sbar-mask').classList.add('open');
    renderNav();
    renderSortPanel();
    renderSidebar();
  }
  function closeSidebar() {
    if (!shadow) return;
    shadow.querySelector('#sbar').classList.remove('open');
    shadow.querySelector('#sbar-mask').classList.remove('open');
  }

  function groupsMap() {
    var g = {};
    state.tags.forEach(function (t) { g[t] = []; });
    Object.keys(state.map).forEach(function (r) {
      (state.map[r] || []).forEach(function (t) {
        if (!g[t]) g[t] = [];
        if (g[t].indexOf(r) === -1) g[t].push(r);
      });
    });
    return g;
  }

  function sortedTags() {
    var list = state.tags.slice();
    if (ui.sortMode === 'alpha') {
      list.sort(function (a, b) { return a.localeCompare(b, 'zh'); });
    }
    if (ui.sortRev) list.reverse();
    return list;
  }

  function kidsHtml(tag) {
    var list = (groupsMap()[tag] || []).slice().sort();
    return list.length
      ? list.map(function (r) {
          return '<a class="repo" href="https://github.com/' + esc(r) + '" target="_blank" rel="noopener" title="' + esc(r) + '">' + esc(r) + '</a>';
        }).join('')
      : '<div class="empty">（空）</div>';
  }

  function toggleExpanded(tag) {
    if (tag === null || tag === undefined) return;
    var i = ui.expanded.indexOf(tag);
    if (i === -1) ui.expanded.push(tag); else ui.expanded.splice(i, 1);
    saveUi();
    renderSidebar();
  }

  function renderSidebar() {
    if (!shadow) return;
    var tree = shadow.querySelector('#sbar-tree');
    if (!tree) return;
    if (!state.tags.length) {
      tree.innerHTML = '<div class="empty">还没有标签，打开「⚙ 设置」新建</div>';
      return;
    }
    var g = groupsMap();
    tree.innerHTML = sortedTags().map(function (t, i) {
      var n = (g[t] || []).length;
      var op = ui.expanded.indexOf(t) !== -1;
      var row = '<div class="tg-row' + (op ? ' opened' : '') + '" data-i="' + i + '" data-tag="' + esc(t) + '">' +
        '<span class="arw">▸</span><span>' + esc(t) + '</span><span class="cnt">' + n + '</span></div>';
      var kids = op
        ? '<div class="kids open" data-built="1" data-i="' + i + '">' + kidsHtml(t) + '</div>'
        : '<div class="kids" data-i="' + i + '"></div>';
      return row + kids;
    }).join('');
  }

  // ---------- 左侧把手拖动（上下 / 左右任意移动） ----------
  function vw() { return window.innerWidth || (document.documentElement && document.documentElement.clientWidth) || 360; }
  function vh() { return window.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 640; }

  function applyBtnPos() {
    if (!shadow) return;
    var b = shadow.querySelector('#sbar-btn');
    if (!b) return;
    var pos = ui.btnPos;
    if (!pos) { b.style.left = ''; b.style.top = ''; return; }
    var w = vw(), h = vh();
    var bw = b.offsetWidth || 34, bh = b.offsetHeight || 40;
    var x = Math.max(0, Math.min(w - bw, pos.x * w));
    var y = Math.max(0, Math.min(h - bh, pos.y * h));
    b.style.left = Math.round(x) + 'px';
    b.style.top = Math.round(y) + 'px';
  }

  function bindBtnDrag() {
    if (!shadow) return;
    var b = shadow.querySelector('#sbar-btn');
    if (!b || b.getAttribute('data-drag') === '1') return;
    b.setAttribute('data-drag', '1');
    var moved = false, startX = 0, startY = 0, startLeft = 0, startTop = 0, pid = null;

    function onDown(e) {
      if (e.button !== undefined && e.button !== 0) return;
      var r = b.getBoundingClientRect();
      startX = e.clientX; startY = e.clientY;
      startLeft = r.left; startTop = r.top;
      moved = false; pid = e.pointerId;
      try { b.setPointerCapture(pid); } catch (err) {}
      b.classList.add('dragging');
    }

    function onMove(e) {
      if (pid === null || e.pointerId !== pid) return;
      var dx = e.clientX - startX, dy = e.clientY - startY;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 6) return;
      moved = true;
      var w = vw(), h = vh();
      var bw = b.offsetWidth || 34, bh = b.offsetHeight || 40;
      var nx = Math.max(0, Math.min(w - bw, startLeft + dx));
      var ny = Math.max(0, Math.min(h - bh, startTop + dy));
      b.style.left = Math.round(nx) + 'px';
      b.style.top = Math.round(ny) + 'px';
      if (e.cancelable) e.preventDefault();
    }

    function onUp(e) {
      if (pid === null) return;
      if (e && e.pointerId !== undefined && e.pointerId !== pid) return;
      try { b.releasePointerCapture(pid); } catch (err) {}
      pid = null;
      b.classList.remove('dragging');
      if (moved) {
        var r = b.getBoundingClientRect();
        ui.btnPos = { x: r.left / vw(), y: r.top / vh() };
        saveUi();
        btnDragging = true;
        setTimeout(function () { btnDragging = false; }, 80);
      }
    }

    b.addEventListener('pointerdown', onDown);
    b.addEventListener('pointermove', onMove);
    b.addEventListener('pointerup', onUp);
    b.addEventListener('pointercancel', onUp);
  }

  // ---------- 常用入口（星标 / 复刻 / 我的仓库 / 开发者设置） ----------
  function currentLogin() {
    try {
      var m = document.querySelector('meta[name="user-login"]');
      if (m && m.content && m.content !== 'null') return m.content;
    } catch (e) {}
    return '';
  }

  function renderNav() {
    if (!shadow) return;
    var nav = shadow.querySelector('#sbar-nav');
    if (!nav) return;
    var login = currentLogin();
    var mine = login ? ('https://github.com/' + encodeURIComponent(login) + '?tab=repositories') : 'https://github.com/dashboard';
    var items = [
      { icon: '⭐', label: '星标仓库', href: 'https://github.com/stars' },
      { icon: '⑂', label: '复刻仓库', href: 'https://github.com/forks' },
      { icon: '📁', label: '我的仓库', href: mine },
      { icon: '🛠', label: '开发者设置', href: 'https://github.com/settings/developers' }
    ];
    var html = items.map(function (it) {
      return '<a href="' + esc(it.href) + '" title="' + esc(it.label) + '">' + it.icon + ' ' + esc(it.label) + '</a>';
    }).join('');
    if (nav.getAttribute('data-h') !== html) {
      nav.innerHTML = html;
      nav.setAttribute('data-h', html);
    }
  }

  // ---------- 侧栏内联排序面板（置顶，随侧栏展开） ----------
  function renderSortPanel() {
    if (!shadow) return;
    var box = shadow.querySelector('#sbar-sortpanel');
    if (!box) return;
    box.classList.toggle('open', ui.sortOpen);
    shadow.querySelector('#sbar-sort').textContent = ui.sortOpen ? '⇅ ▾' : '⇅';
    if (!ui.sortOpen) { box.innerHTML = ''; return; }
    box.innerHTML =
      '<div class="sp-row"><span class="sp-lab">排序方式</span>' +
        '<span class="chip' + (ui.sortMode === 'default' ? ' on' : '') + '" data-m="default">默认顺序</span>' +
        '<span class="chip' + (ui.sortMode === 'alpha' ? ' on' : '') + '" data-m="alpha">字母排序</span>' +
      '</div>' +
      '<label class="tog sp-row"><input type="checkbox" id="sp-rev"' + (ui.sortRev ? ' checked' : '') + '><span>反转顺序</span></label>';
  }

  // ---------- 管理按钮 = 右下角悬浮按钮开关 ----------
  function toggleFab() {
    ui.fab = !ui.fab;
    saveUi();
    applyUi();
    toast(ui.fab ? '已显示右下角「🏷 星标分类」按钮' : '已隐藏右下角「🏷 星标分类」按钮');
  }

  function closeModal() {
    if (!shadow) return;
    shadow.querySelector('#modal-mask').style.display = 'none';
    shadow.querySelector('.panel').innerHTML = '';
  }

  // ---------- 标签编辑弹窗 ----------
  function openEditor(repo, afterSave) {
    var s = getShadow();
    var panel = s.querySelector('.panel');
    panel.innerHTML =
      '<div class="hd"><span>🏷 给仓库打标签<small><br>' + esc(repo) + '</small></span></div>' +
      '<div class="bd">' +
        '<div class="chips" id="tagchips"></div>' +
        '<div class="row"><input type="text" id="newtag" placeholder="输入新标签名，回车添加"><button id="addtag">添加</button></div>' +
        '<div class="muted">点标签切换选中状态，保存后生效</div>' +
      '</div>' +
      '<div class="ft"><button id="cancel">取消</button><button class="primary" id="save">保存</button></div>';
    s.querySelector('#modal-mask').style.display = 'flex';

    var chipsBox = panel.querySelector('#tagchips');
    var selected = (state.map[repo] || []).slice();

    function renderChips() {
      var all = state.tags.slice();
      selected.forEach(function (t) { if (all.indexOf(t) === -1) all.push(t); });
      if (!all.length) {
        chipsBox.innerHTML = '<span class="muted">还没有标签，先在下面新建一个</span>';
        return;
      }
      chipsBox.innerHTML = all.map(function (t) {
        var on = selected.indexOf(t) !== -1;
        return '<span class="chip' + (on ? ' on' : '') + '" data-t="' + esc(t) + '">' + esc(t) + '</span>';
      }).join('');
    }
    renderChips();

    chipsBox.addEventListener('click', function (e) {
      var c = e.target.closest('.chip');
      if (!c) return;
      var t = c.getAttribute('data-t');
      var i = selected.indexOf(t);
      if (i === -1) selected.push(t); else selected.splice(i, 1);
      renderChips();
    });

    function addTag() {
      var inp = panel.querySelector('#newtag');
      var v = (inp.value || '').trim();
      if (!v) return;
      if (state.tags.indexOf(v) === -1) state.tags.push(v);
      if (selected.indexOf(v) === -1) selected.push(v);
      inp.value = '';
      renderChips();
    }
    panel.querySelector('#addtag').addEventListener('click', addTag);
    panel.querySelector('#newtag').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); addTag(); }
    });

    panel.querySelector('#cancel').addEventListener('click', closeModal);
    panel.querySelector('#save').addEventListener('click', function () {
      if (selected.length) state.map[repo] = selected.slice();
      else delete state.map[repo];
      save();
      refreshRepoButtons();
      if (typeof afterSave === 'function') afterSave();
      else closeModal();
    });
  }

  // ---------- 标签管理列表（设置里的那块） ----------
  function tagMgrHtml() {
    if (!state.tags.length) return '<div class="muted">还没有标签</div>';
    var cnt = countsMap();
    return state.tags.map(function (t, i) {
      return '<div class="trow" data-tag="' + esc(t) + '">' +
        '<span class="tn">' + esc(t) + '</span>' +
        '<span class="tc">' + (cnt[t] || 0) + '</span>' +
        '<button data-up title="上移"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
        '<button data-down title="下移"' + (i === state.tags.length - 1 ? ' disabled' : '') + '>↓</button>' +
        '<button data-ren>改名</button>' +
        '<button data-tdel class="danger">删除</button>' +
        '</div>';
    }).join('');
  }

  function moveTag(i, dir) {
    var j = i + dir;
    if (j < 0 || j >= state.tags.length) return;
    var tmp = state.tags[i];
    state.tags[i] = state.tags[j];
    state.tags[j] = tmp;
    save();
  }

  function renameTag(oldTag) {
    var v = prompt('标签改名（留空取消）', oldTag);
    if (v === null) return;
    v = v.trim();
    if (!v || v === oldTag) return;
    if (state.tags.indexOf(v) !== -1) { alert('已存在同名标签'); return; }
    var i = state.tags.indexOf(oldTag);
    if (i !== -1) state.tags[i] = v;
    Object.keys(state.map).forEach(function (r) {
      var arr = state.map[r];
      if (!arr) return;
      var k = arr.indexOf(oldTag);
      if (k !== -1) arr[k] = v;
    });
    var ei = ui.expanded.indexOf(oldTag);
    if (ei !== -1) ui.expanded[ei] = v;
    saveUi();
    save();
  }

  function deleteTag(t) {
    if (!confirm('删除标签「' + t + '」？\n（不会删除仓库，只移除这个标签）')) return;
    var i = state.tags.indexOf(t);
    if (i !== -1) state.tags.splice(i, 1);
    Object.keys(state.map).forEach(function (r) {
      var arr = state.map[r];
      if (!arr) return;
      var k = arr.indexOf(t);
      if (k !== -1) arr.splice(k, 1);
      if (!arr.length) delete state.map[r];
    });
    var ei = ui.expanded.indexOf(t);
    if (ei !== -1) ui.expanded.splice(ei, 1);
    saveUi();
    save();
  }

  // ---------- 设置面板 ----------
  function openSettings() {
    var s = getShadow();
    var panel = s.querySelector('.panel');
    ui.lastPanel = 'settings';
    saveUi();

    function render() {
      panel.innerHTML =
        '<div class="hd"><span>⚙ 设置</span><button id="close">关闭</button></div>' +
        '<div class="bd">' +

          '<div class="muted">右下角「🏷 星标分类」按钮的显示/隐藏，用侧栏底部「🏷 管理」开关控制。</div>' +

          '<div class="sec-title">界面</div>' +
          '<div class="row" style="flex-wrap:wrap"><button id="reset-pos">重置左侧把手位置</button></div>' +
          '<div class="muted">左侧的 🏷 把手可以上下/左右拖动，位置会自动记住。</div>' +

          '<div class="sec-title">备份</div>' +
          '<div class="row" style="flex-wrap:wrap"><button id="exp">导出 JSON</button><button id="imp">导入 JSON</button></div>' +

          '<div class="sec-title">坚果云 WebDAV 同步</div>' +
          '<div class="row"><label>WebDAV 地址</label><input type="text" id="su" value="' + esc(syncCfg.url || '') + '"></div>' +
          '<div class="row"><label>账号</label><input type="text" id="suser" value="' + esc(syncCfg.user || '') + '" placeholder="坚果云登录邮箱"></div>' +
          '<div class="row"><label>应用密码</label><input type="password" id="spass" value="' + esc(syncCfg.pass || '') + '" placeholder="在坚果云「安全选项」里生成的密码"></div>' +
          '<div class="muted">地址示例：https://dav.jianguoyun.com/dav/gh-star-tags.json<br>在坚果云网页版 → 账户信息 → 安全选项 → 应用密码 里新增一个，可随时吊销。</div>' +
          '<div class="muted" id="sstat"></div>' +
          '<div class="row" style="flex-wrap:wrap">' +
            '<button id="ssave">保存设置</button>' +
            '<button id="sup" class="primary">上传到云端</button>' +
            '<button id="sdown">从云端下载（覆盖本地）</button>' +
            '<button id="smerge">合并同步</button>' +
          '</div>' +

          '<div class="sec-title">标签管理（↑↓ 调整顺序，顺序即左侧栏顺序）</div>' +
          '<div id="tagmgr">' + tagMgrHtml() + '</div>' +
          '<div class="row"><input type="text" id="newtag" placeholder="新标签名，回车创建"><button id="newtagbtn">新建标签</button></div>' +

        '</div>';
      s.querySelector('#modal-mask').style.display = 'flex';

      function stat(msg, cls) {
        var el = panel.querySelector('#sstat');
        if (!el) return;
        el.textContent = msg || '';
        el.className = 'muted ' + (cls || '');
      }
      if (syncCfg.lastSync) stat('上次同步：' + new Date(syncCfg.lastSync).toLocaleString(), 'ok');

      function grab() {
        syncCfg.url = (panel.querySelector('#su').value || '').trim();
        syncCfg.user = (panel.querySelector('#suser').value || '').trim();
        syncCfg.pass = (panel.querySelector('#spass').value || '');
        saveCfg();
      }

      panel.querySelector('#close').addEventListener('click', function () {
        ui.lastPanel = 'manager';
        saveUi();
        closeModal();
      });

      panel.querySelector('#reset-pos').addEventListener('click', function () {
        ui.btnPos = null;
        saveUi();
        applyBtnPos();
        toast('已重置把手位置');
      });

      panel.querySelector('#exp').addEventListener('click', function () {
        var txt = JSON.stringify(state, null, 1);
        try {
          navigator.clipboard.writeText(txt).then(function () { toast('已复制到剪贴板'); }, function () { prompt('复制失败，手动复制：', txt); });
        } catch (e) { prompt('复制失败，手动复制：', txt); }
      });
      panel.querySelector('#imp').addEventListener('click', function () {
        var txt = prompt('粘贴之前导出的 JSON');
        if (!txt) return;
        try {
          var obj = JSON.parse(txt);
          if (!Array.isArray(obj.tags) || !obj.map) throw new Error('格式不对');
          state = normalizeState(obj);
          save();
          toast('导入成功：' + Object.keys(state.map).length + ' 个仓库');
          render();
        } catch (err) { alert('导入失败：' + err.message); }
      });

      panel.querySelector('#ssave').addEventListener('click', function () { grab(); stat('设置已保存', 'ok'); });
      panel.querySelector('#sup').addEventListener('click', function () {
        grab(); stat('上传中…');
        doUpload(function (err, msg) { if (err) { stat(err, 'err'); return; } stat(msg, 'ok'); });
      });
      panel.querySelector('#sdown').addEventListener('click', function () {
        grab(); stat('下载中…');
        doDownload(function (err, msg) {
          if (err) { stat(err, 'err'); return; }
          stat(msg, 'ok'); refreshRepoButtons(); render();
        });
      });
      panel.querySelector('#smerge').addEventListener('click', function () {
        grab(); stat('合并中…');
        doMerge(function (err, msg) {
          if (err) { stat(err, 'err'); return; }
          stat(msg, 'ok'); refreshRepoButtons(); render();
        });
      });

      panel.querySelector('#tagmgr').addEventListener('click', function (e) {
        var row = e.target.closest('.trow');
        if (!row) return;
        var t = row.getAttribute('data-tag');
        var i = state.tags.indexOf(t);
        if (i === -1) return;
        if (e.target.closest('[data-up]')) { moveTag(i, -1); render(); return; }
        if (e.target.closest('[data-down]')) { moveTag(i, 1); render(); return; }
        if (e.target.closest('[data-ren]')) { renameTag(t); render(); return; }
        if (e.target.closest('[data-tdel]')) { deleteTag(t); render(); return; }
      });

      function addNewTag() {
        var inp = panel.querySelector('#newtag');
        var v = (inp.value || '').trim();
        if (!v) return;
        if (state.tags.indexOf(v) === -1) { state.tags.push(v); save(); }
        inp.value = '';
        render();
      }
      panel.querySelector('#newtagbtn').addEventListener('click', addNewTag);
      panel.querySelector('#newtag').addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); addNewTag(); }
      });
    }

    render();
  }

  // ---------- 管理面板 ----------
  function openManager() {
    var s = getShadow();
    var panel = s.querySelector('.panel');
    ui.lastPanel = 'manager';
    saveUi();
    var activeTag = '';
    var query = '';

    function listHtml() {
      var q = query.trim().toLowerCase();
      var repos = Object.keys(state.map).filter(function (r) {
        if (activeTag && (state.map[r] || []).indexOf(activeTag) === -1) return false;
        if (q && r.toLowerCase().indexOf(q) === -1) return false;
        return true;
      }).sort();
      if (!repos.length) return '<div class="muted">没有符合条件的仓库</div>';
      return repos.map(function (r) {
        var ts = (state.map[r] || []).map(function (t) { return '<span class="tg">' + esc(t) + '</span>'; }).join('');
        return '<div class="item"><a href="https://github.com/' + esc(r) + '" target="_blank" rel="noopener">' + esc(r) + '</a>' +
          '<span class="tags">' + ts + '</span>' +
          '<button data-edit="' + esc(r) + '">编辑</button>' +
          '<button data-del="' + esc(r) + '">移除</button></div>';
      }).join('');
    }

    function refreshList() {
      var el = panel.querySelector('#list');
      if (el) el.innerHTML = listHtml();
    }

    function render() {
      var cnt = countsMap();
      var tagsHtml = '<span class="chip' + (activeTag === '' ? ' on' : '') + '" data-tag="">全部（' + Object.keys(state.map).length + '）</span>';
      tagsHtml += state.tags.map(function (t) {
        return '<span class="chip' + (activeTag === t ? ' on' : '') + '" data-tag="' + esc(t) + '">' + esc(t) + '（' + (cnt[t] || 0) + '）</span>';
      }).join('');
      if (!state.tags.length) tagsHtml += '<span class="muted">还没有标签</span>';

      panel.innerHTML =
        '<div class="hd"><span>🏷 星标管理</span><button id="close">关闭</button></div>' +
        '<div class="bd">' +
          '<div class="chips" id="tagbar">' + tagsHtml + '</div>' +
          '<div class="row"><input type="text" id="q" placeholder="搜索仓库 owner/repo" value="' + esc(query) + '"><button id="scan">扫描本页星标</button></div>' +
          '<div class="list" id="list">' + listHtml() + '</div>' +
          '<div class="muted">备份、同步和标签管理在「⚙ 设置」里。</div>' +
        '</div>';
      s.querySelector('#modal-mask').style.display = 'flex';

      panel.querySelector('#close').addEventListener('click', closeModal);
      panel.querySelector('#q').addEventListener('input', function (e) {
        query = e.target.value || '';
        refreshList();
      });
      panel.querySelector('#tagbar').addEventListener('click', function (e) {
        var c = e.target.closest('.chip');
        if (!c) return;
        activeTag = c.getAttribute('data-tag') || '';
        render();
      });
      panel.querySelector('#scan').addEventListener('click', function () {
        var found = 0;
        document.querySelectorAll('a[href]').forEach(function (a) {
          var m = (a.getAttribute('href') || '').match(/^\/([^\/]+)\/([^\/]+)\/?$/);
          if (m && !RESERVED[m[1].toLowerCase()]) {
            var r = m[1] + '/' + m[2];
            if (!state.map[r]) { state.map[r] = []; found++; }
          }
        });
        save();
        toast('已收集 ' + found + ' 个新仓库（未打标签）');
        render();
      });
      panel.querySelector('#list').addEventListener('click', function (e) {
        var ed = e.target.closest('[data-edit]');
        if (ed) { openEditor(ed.getAttribute('data-edit'), render); return; }
        var dl = e.target.closest('[data-del]');
        if (dl) {
          var r = dl.getAttribute('data-del');
          if (confirm('移除 ' + r + ' 的全部标签？')) { delete state.map[r]; save(); render(); }
        }
      });
    }

    render();
  }

  // ---------- 仓库页打标签按钮 ----------
  function refreshRepoButtons() {
    if (!shadow) return;
    var btn = shadow.querySelector('#ghst-tagbtn');
    if (!btn) return;
    var repo = currentRepo();
    if (!repo) { btn.style.display = 'none'; return; }
    var tags = state.map[repo] || [];
    btn.textContent = tags.length ? '🏷 ' + tags.join(' / ') : '🏷 打标签';
    btn.title = '给这个仓库加分类标签';
    btn.className = 'repo-tagbtn' + (tags.length ? ' has' : '');
  }

  function injectRepoButton() {
    var repo = currentRepo();
    var s = getShadow();
    var btn = s.querySelector('#ghst-tagbtn');
    if (!btn) return;
    if (!repo) { btn.style.display = 'none'; return; }
    var starBtn = document.querySelector('#repo-stars-counter-star') ||
      document.querySelector('button[aria-label*="Star"][id]') ||
      document.querySelector('form[action$="/star"] button');
    if (!starBtn) { btn.style.display = 'none'; return; }
    btn.style.display = '';
    btn.setAttribute('data-repo', repo);
    refreshRepoButtons();
  }

  // ---------- 星标旁「加入列表」▾ 按钮（恢复 GitHub 移动端被移除的 Star Lists 入口） ----------
  // 思路参考 otnc/restore-github-starlist (MIT)：读 GitHub 自己的 /{owner}/{repo}/lists 片段，
  // 用同一套表单 POST 保存，全程同源请求，不需要 token。
  var AL_BTN = 'ghst-addlist-btn';
  var AL_PANEL = 'ghst-addlist-panel';
  var AL_CARET = '<svg aria-hidden="true" height="16" viewBox="0 0 16 16" width="16" fill="currentColor" style="display:block"><path d="m4.427 7.427 3.396 3.396a.25.25 0 0 0 .354 0l3.396-3.396A.25.25 0 0 0 11.396 7H4.604a.25.25 0 0 0-.177.427Z"></path></svg>';
  var AL_STAR_FILL = 'M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z';
  var AL_STAR_GOLD = '#e3b341';

  function alDark() {
    var attr = document.documentElement.getAttribute('data-color-mode');
    if (attr === 'dark') return true;
    if (attr === 'light') return false;
    return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  }

  function alFindStar() {
    var byLabel = document.querySelectorAll('button[aria-label^="Star "], button[aria-label^="Unstar "]');
    if (byLabel.length) return byLabel[0];
    var form = document.querySelector('form[action$="/star"]');
    if (form) return form.querySelector('button') || form;
    var cands = document.querySelectorAll('button, summary');
    for (var i = 0; i < cands.length; i++) {
      var label = cands[i].getAttribute('aria-label') || '';
      if (/^(Un)?[Ss]tar\b/.test(label)) return cands[i];
    }
    return null;
  }

  function alClose() {
    var p = document.getElementById(AL_PANEL);
    if (p) p.remove();
    document.removeEventListener('click', alOutside, true);
  }

  function alOutside(e) {
    var p = document.getElementById(AL_PANEL);
    var b = document.getElementById(AL_BTN);
    if (p && !p.contains(e.target) && b && !b.contains(e.target)) alClose();
  }

  function alEl(tag, text) {
    var n = document.createElement(tag);
    if (text != null) n.textContent = text;
    return n;
  }

  function alShowPanel(anchor, repo) {
    alClose();
    var dark = alDark();
    var p = alEl('div');
    p.id = AL_PANEL;
    p.style.cssText = [
      'position:fixed', 'left:12px', 'right:12px', 'z-index:2147483646',
      'max-height:60vh', 'overflow:auto', 'padding:8px 12px',
      'background:' + (dark ? '#161b22' : '#fff'),
      'color:' + (dark ? '#e6edf3' : '#1f2328'),
      'border:1px solid ' + (dark ? '#30363d' : '#d1d9e0'),
      'border-radius:12px', 'box-shadow:0 8px 24px rgba(1,4,9,.35)',
      'font-size:14px', '-webkit-overflow-scrolling:touch', 'pointer-events:auto'
    ].join(';');
    var rect = anchor.getBoundingClientRect();
    var top = rect.top > window.innerHeight * 0.6 ? Math.max(8, rect.top - 320) : rect.bottom + 8;
    p.style.top = Math.min(top, window.innerHeight - 160) + 'px';
    p.appendChild(alEl('div', '正在读取列表…'));
    document.body.appendChild(p);
    document.addEventListener('click', alOutside, true);
    alLoad(p, repo);
  }

  function alParse(html) {
    var doc = new DOMParser().parseFromString(html, 'text/html');
    var root = doc.querySelector('.js-user-list-menu-content-root') || doc;
    var form = null;
    var forms = doc.querySelectorAll('form');
    for (var i = 0; i < forms.length; i++) {
      if ((forms[i].getAttribute('action') || '').indexOf('/lists') !== -1) { form = forms[i]; break; }
    }
    var scope = form || root;

    var hidden = [], csrf = null;
    doc.querySelectorAll('input[type="hidden"]').forEach(function (input) {
      var pair = { name: input.name || '', value: input.value, csrf: input.getAttribute('data-csrf') === 'true' };
      hidden.push(pair);
      if (pair.csrf) csrf = pair;
    });

    var items = [];
    var checks = scope.querySelectorAll('input[type="checkbox"]');
    if (checks.length) {
      checks.forEach(function (input) {
        var label = input.closest('label');
        items.push({
          value: input.value, checked: input.checked,
          label: label ? label.textContent.replace(/\s+/g, ' ').trim() : String(input.value)
        });
      });
    } else {
      scope.querySelectorAll('[role="option"]').forEach(function (node) {
        var on = node.getAttribute('aria-selected') === 'true' ||
          node.getAttribute('aria-checked') === 'true' ||
          node.getAttribute('data-selected') === 'true';
        items.push({
          value: node.getAttribute('value') || node.getAttribute('data-value') || node.getAttribute('data-list-id') || '',
          checked: on,
          label: node.textContent.replace(/\s+/g, ' ').trim()
        });
      });
    }

    return {
      hidden: hidden, csrf: csrf, items: items,
      batchUrl: root.getAttribute && root.getAttribute('data-batch-update-url'),
      formAction: form && form.getAttribute('action')
    };
  }

  function alLoad(p, repo) {
    fetch('/' + repo + '/lists', {
      credentials: 'same-origin',
      headers: { 'Accept': 'text/html', 'X-Requested-With': 'XMLHttpRequest' }
    }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.text();
    }).then(function (html) {
      alRender(p, repo, alParse(html));
    }).catch(function (err) {
      p.textContent = '';
      p.appendChild(alEl('div', '读取列表失败（' + err.message + '）'));
      var a = alEl('a', '去星标页管理列表');
      a.href = 'https://github.com/stars';
      a.style.cssText = 'display:inline-block;margin-top:8px;color:#4493f8';
      p.appendChild(a);
    });
  }

  function alRender(p, repo, parsed) {
    p.textContent = '';
    var dark = alDark();
    var title = alEl('div', '加入列表');
    title.style.cssText = 'font-weight:600;padding:6px 0 2px';
    p.appendChild(title);

    if (!parsed.items.length) p.appendChild(alEl('div', '还没有任何列表。'));

    var status = alEl('div', '');
    status.style.cssText = 'margin-top:8px;min-height:1em;color:' + (dark ? '#9198a1' : '#59636e');

    parsed.items.forEach(function (item) {
      var row = alEl('label');
      row.style.cssText = 'display:flex;align-items:center;gap:10px;padding:9px 2px;border-top:1px solid ' + (dark ? '#30363d' : '#e6e8ea');
      var input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = item.checked;
      input.style.cssText = 'width:20px;height:20px;flex:none';
      input.addEventListener('change', function () {
        item.checked = input.checked;
        alSave(repo, parsed, status);
      });
      row.appendChild(input);
      row.appendChild(alEl('span', item.label));
      p.appendChild(row);
    });

    p.appendChild(status);

    var manage = alEl('a', '在星标页管理列表');
    manage.href = 'https://github.com/stars';
    manage.style.cssText = 'display:inline-block;margin:6px 0;color:#4493f8';
    p.appendChild(manage);
  }

  function alBuildData(parsed, mode) {
    var data = new FormData();
    var csrf = parsed.csrf;
    parsed.hidden.forEach(function (pair) {
      if (!pair.name || pair.csrf) return;
      if (pair.name === 'list_ids[]') return;
      if (mode !== 'form' && pair.name === 'authenticity_token') return;
      if (pair.name === 'user_list_menu_dirty') { data.append(pair.name, '1'); return; }
      data.append(pair.name, pair.value);
    });
    if (mode === 'csrf-param' && csrf) data.append('authenticity_token', csrf.value);
    parsed.items.forEach(function (item) {
      if (item.checked && item.value) data.append('list_ids[]', item.value);
    });
    return data;
  }

  // 加入任何列表时 GitHub 会顺带 star；同步顶部 Star 按钮状态（只置为已星标，不反向取消）
  function alSyncStar(parsed, starCount) {
    if (!parsed.items.some(function (i) { return i.checked; })) return;
    var sb = alFindStar();
    if (!sb) return;
    var label = sb.getAttribute('aria-label') || '';
    if (/^Star /.test(label)) sb.setAttribute('aria-label', label.replace(/^Star /, 'Unstar '));
    var svg = sb.querySelector('svg');
    if (svg) {
      var path = svg.querySelector('path');
      if (path) path.setAttribute('d', AL_STAR_FILL);
      svg.style.color = AL_STAR_GOLD;
    }
    sb.querySelectorAll('*').forEach(function (n) {
      if (n.children.length === 0 && n.textContent.trim() === 'Star') n.textContent = 'Starred';
    });
    if (starCount) {
      var scope = sb.closest('div') || document;
      var link = scope.querySelector('a[href$="/stargazers"]');
      if (link && /^[\d,.kKmM]+$/.test(link.textContent.trim())) link.textContent = starCount;
    }
  }

  function alRefreshTokens(parsed, repo) {
    fetch('/' + repo + '/lists', {
      credentials: 'same-origin',
      headers: { 'Accept': 'text/html', 'X-Requested-With': 'XMLHttpRequest' }
    }).then(function (res) { return res.ok ? res.text() : null; }).then(function (html) {
      if (!html) return;
      var fresh = alParse(html);
      parsed.hidden = fresh.hidden;
      parsed.csrf = fresh.csrf;
      parsed.batchUrl = fresh.batchUrl;
      parsed.formAction = fresh.formAction;
    }).catch(function () {});
  }

  function alSave(repo, parsed, status) {
    var formUrl = parsed.formAction || ('/' + repo + '/lists');
    var attempts = [{ url: formUrl, mode: 'form' }];
    if (parsed.batchUrl) {
      attempts.push({ url: parsed.batchUrl, mode: 'csrf-param' });
      attempts.push({ url: parsed.batchUrl, mode: 'csrf-header' });
    }
    status.textContent = '保存中…';
    var okBody = '';

    function run(i) {
      if (i >= attempts.length) return Promise.resolve(false);
      var a = attempts[i];
      var headers = { 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest' };
      if (a.mode === 'csrf-header' && parsed.csrf) headers['X-CSRF-Token'] = parsed.csrf.value;
      return fetch(a.url, {
        method: 'POST', credentials: 'same-origin', headers: headers,
        body: alBuildData(parsed, a.mode)
      }).then(function (res) {
        return res.text().then(function (body) {
          if (res.ok) { okBody = body; return true; }
          return run(i + 1);
        });
      }).catch(function () { return run(i + 1); });
    }

    run(0).then(function (saved) {
      if (!saved) { status.textContent = '保存失败，再点一次列表重试。'; return; }
      status.textContent = '已保存 ✓';
      toast('星标列表已更新 ✓');
      var count = null;
      try { var j = JSON.parse(okBody); if (j && j.starCount) count = j.starCount; } catch (e) {}
      alSyncStar(parsed, count);
      alRefreshTokens(parsed, repo);
    });
  }

  function alJoin(starBtn, btn) {
    // 只对「仅包含 Star 按钮 + 本 ▾」的小容器设单行布局；
    // 容器里还有 关注 / 复刻 等兄弟按钮时不动布局，避免窄屏被挤出
    var parent = starBtn.parentNode;
    if (parent && parent.nodeType === 1) {
      // 允许换行：窄屏三颗按钮（关注 / 复刻 / 星标）挤一行时，星标整块掉到第二行，
      // 不再被 flex 压扁成只有一个「星」字
      parent.style.display = 'flex';
      parent.style.flexDirection = 'row';
      parent.style.flexWrap = 'wrap';
      parent.style.alignItems = 'center';
    }
    starBtn.style.flex = '0 0 auto';
    btn.style.flex = '0 0 auto';
    starBtn.style.maxWidth = 'none';
    starBtn.style.overflow = 'visible';
    starBtn.style.borderTopRightRadius = '0';
    starBtn.style.borderBottomRightRadius = '0';
    starBtn.style.marginRight = '0';
    btn.style.borderTopLeftRadius = '0';
    btn.style.borderBottomLeftRadius = '0';
    btn.style.marginLeft = '0';
    btn.style.borderLeft = 'none';
  }

  // 宽屏下 GitHub 自己会渲染 Star Lists 的 ▾（<details>/<summary>），此时不能再插一个
  // 只认「Star 自己的」原生列表下拉：关注 / 复刻 的 dropdown 也是 details/summary，
  // 不能看到同类元素就当原生已提供。
  function alIsListMenuEl(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.classList && el.classList.contains('js-user-list-menu-content-root')) return true;
    var lab = ((el.getAttribute('aria-label') || '') + ' ' + (el.getAttribute('title') || '') + ' ' + (el.textContent || '')).toLowerCase();
    return /list|列表/.test(lab);
  }

  function alHasNativeCaret(starBtn) {
    var p = starBtn.parentNode;
    if (!p) return false;
    // 紧跟在 Star 之后的兄弟才是它的 caret
    var next = starBtn.nextElementSibling;
    if (next && (next.tagName === 'DETAILS' || next.tagName === 'SUMMARY' || next.querySelector('summary'))) return true;
    // 或在同一小组容器里出现 GitHub 的列表菜单节点
    var scope = [p, p.parentNode];
    for (var i = 0; i < scope.length; i++) {
      var g = scope[i];
      if (!g || g.nodeType !== 1 || g.children.length > 4) continue;
      var menus = g.querySelectorAll('.js-user-list-menu-content-root, details, summary');
      for (var j = 0; j < menus.length; j++) {
        if (menus[j].contains(starBtn) || starBtn.contains(menus[j])) continue;
        if (alIsListMenuEl(menus[j])) return true;
      }
    }
    return false;
  }

  // 竖屏下 GitHub 把 Star 按钮收成纯图标、星标数藏进「关于」区；把「星标 13.9k」补回按钮里
  function alStarCount() {
    var links = document.querySelectorAll('a[href$="/stargazers"]');
    for (var i = 0; i < links.length; i++) {
      var m = (links[i].textContent || '').match(/\d[\d.,]*\s*[kKmM]?/);
      if (m) return m[0].replace(/\s+/g, '');
    }
    return '';
  }

  function alEnsureStyle() {
    if (document.getElementById('ghst-al-style')) return;
    var st = document.createElement('style');
    st.id = 'ghst-al-style';
    st.textContent = [
      'button[data-ghst-al="1"]{width:auto!important;max-width:none!important;min-width:0!important;',
      'display:inline-flex!important;align-items:center!important;overflow:visible!important;',
      'text-overflow:clip!important;white-space:nowrap!important;padding-left:10px!important;padding-right:10px!important;flex:0 0 auto!important}',
      'button[data-ghst-al="1"] .ghst-al-label{margin-left:6px;font-size:12px;line-height:1;',
      'white-space:nowrap;font-weight:600;overflow:visible!important}',
      '#ghst-addlist-btn{width:auto!important;flex:0 0 auto!important;padding-left:6px!important;padding-right:6px!important}'
    ].join('');
    (document.head || document.documentElement).appendChild(st);
  }

  function alDecorateStar(starBtn) {
    alEnsureStyle();
    if (starBtn.getAttribute('data-ghst-al') !== '1') starBtn.setAttribute('data-ghst-al', '1');
    var label = starBtn.querySelector('.ghst-al-label');
    if (!label) {
      // 移动端按钮里带隐藏的 "Star" 文本，不能靠 textContent 判断是否已有文字；
      // 宽屏原生下拉存在时 alTryInit 已经 cleanup 不会再走到这里
      label = document.createElement('span');
      label.className = 'ghst-al-label';
      label.style.cssText = 'margin-left:6px;font-size:12px;line-height:1;white-space:nowrap;font-weight:600';
      starBtn.appendChild(label);
    }
    var count = alStarCount();
    var text = count ? ('星标 ' + count) : '星标';
    if (label.textContent !== text) label.textContent = text;
    // 仍被裁切时退化成只显示数量，保证百分比可见
    if (count && starBtn.scrollWidth > starBtn.clientWidth + 2) {
      var short = count;
      if (label.textContent !== short) label.textContent = short;
    }
  }

  function alCleanup() {
    var b = document.getElementById(AL_BTN);
    if (b) b.remove();
    var labels = document.querySelectorAll('.ghst-al-label');
    labels.forEach(function (n) {
      var host = n.parentNode;
      n.remove();
      if (host && host.getAttribute && host.getAttribute('data-ghst-al') === '1') {
        host.style.width = '';
        host.style.minWidth = '';
        host.style.paddingLeft = '';
        host.style.paddingRight = '';
        host.style.display = '';
        host.style.alignItems = '';
        host.removeAttribute('data-ghst-al');
      }
    });
    alClose();
  }

  function alTryInit() {
    // 已装过 restore-github-starlist 就不再插入
    if (document.getElementById('gh-add-to-list-btn')) { alCleanup(); return true; }
    var repo = currentRepo();
    if (!repo) { alCleanup(); return false; }
    var starBtn = alFindStar();
    if (!starBtn || !starBtn.parentNode) return false;
    if (alHasNativeCaret(starBtn)) { alCleanup(); return true; }

    alDecorateStar(starBtn);
    if (document.getElementById(AL_BTN)) return true;

    var btn = starBtn.cloneNode(false);
    btn.removeAttribute('id');
    btn.removeAttribute('data-testid');
    btn.removeAttribute('aria-label');
    btn.removeAttribute('data-ghst-al');
    btn.id = AL_BTN;
    btn.type = 'button';
    btn.title = '加入列表';
    btn.setAttribute('aria-label', '加入列表');
    btn.innerHTML = AL_CARET;
    btn.style.width = 'auto';
    btn.style.paddingLeft = '6px';
    btn.style.paddingRight = '6px';
    btn.style.minWidth = '0';
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (document.getElementById(AL_PANEL)) alClose();
      else alShowPanel(btn, currentRepo() || repo);
    });
    starBtn.parentNode.insertBefore(btn, starBtn.nextSibling);
    alJoin(starBtn, btn);
    return true;
  }

  var alScheduled = false;
  function alSchedule() {
    if (alScheduled) return;
    alScheduled = true;
    setTimeout(function () {
      alScheduled = false;
      if (!alTryInit()) return;
      var btn = document.getElementById(AL_BTN);
      var starBtn = alFindStar();
      if (btn && starBtn && starBtn.parentNode) {
        alDecorateStar(starBtn);
        if (btn.previousElementSibling !== starBtn) {
          starBtn.parentNode.insertBefore(btn, starBtn.nextSibling);
          alJoin(starBtn, btn);
        } else {
          var a = starBtn.getBoundingClientRect();
          var b = btn.getBoundingClientRect();
          if (Math.abs(a.top - b.top) > 4) alJoin(starBtn, btn);
        }
      }
    }, 300);
  }

  (function () {
    alTryInit();
    var obs = new MutationObserver(alSchedule);
    if (document.documentElement) obs.observe(document.documentElement, { childList: true, subtree: true });
    document.addEventListener('turbo:load', alTryInit);
    document.addEventListener('turbo:render', alTryInit);
    window.addEventListener('resize', alSchedule);
    window.addEventListener('orientationchange', alSchedule);
  })();

  // ---------- 悬浮入口 ----------
  function applyUi() {
    if (!shadow) return;
    var fab = shadow.querySelector('#ghst-fab');
    if (fab) fab.style.display = ui.fab ? '' : 'none';
    var mb = shadow.querySelector('#sbar-manage');
    if (mb) {
      mb.classList.toggle('on', ui.fab);
      mb.textContent = ui.fab ? '🏷 管理：开' : '🏷 管理：关';
    }
    applyBtnPos();
  }

  function tick() {
    getShadow();
    applyUi();
    injectRepoButton();
    renderNav();
    renderSortPanel();
    renderSidebar();
  }

  var lastPath = location.pathname;
  function onRoute() {
    if (location.pathname === lastPath) return;
    lastPath = location.pathname;
    tick();
  }
  window.addEventListener('resize', function () { applyBtnPos(); });
  window.addEventListener('orientationchange', function () { setTimeout(applyBtnPos, 300); });
  document.addEventListener('turbo:load', onRoute);
  document.addEventListener('pjax:end', onRoute);
  window.addEventListener('popstate', onRoute);

  // 低频率兜底：只在路径变化时才干活（2.5s 一次路径比较，可忽略）
  (function routeWatch() {
    setTimeout(function () { onRoute(); routeWatch(); }, 2500);
  })();

  tick();
})();
