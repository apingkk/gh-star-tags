// ==UserScript==
// @name         网页剪贴板写入拦截
// @namespace    eta.clipguard
// @version      1.1.1
// @description  拦截网页静默向系统剪贴板写入内容（百度/B 站/网盘塞推广口令），内置常见移动站点名单，支持黑/白名单切换与名单文件导入导出｜AI 生成的自用脚本
// @author       Eta (AI 生成)
// @match        *://*/*
// @run-at       document-start
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// @license      MIT
// @homepageURL  https://github.com/Apingkk/gh-star-tags
// @supportURL   https://github.com/Apingkk/gh-star-tags/issues
// ==/UserScript==

(function () {
  'use strict';

  var pageWin = (typeof unsafeWindow !== 'undefined' && unsafeWindow) || window;
  var STORE_KEY = 'clipguard.config.v1';

  // 内置默认名单：国内常见移动站点。只写主域，子域自动匹配
  var DEFAULT_SITES = [
    // 搜索
    'baidu.com', 'sm.cn', 'sogou.com', 'so.com',
    // 视频 / 社交
    'bilibili.com', 'b23.tv', 'zhihu.com', 'weibo.com', 'weibo.cn',
    'xiaohongshu.com', 'xhslink.com', 'douban.com', 'toutiao.com', 'ixigua.com',
    'douyin.com', 'iesdouyin.com', 'kuaishou.com',
    // 购物
    'taobao.com', 'tmall.com', 'jd.com', 'pinduoduo.com', 'yangkeduo.com',
    // 网盘
    '123pan.com', '123pan.cn', '123684.com', '123865.com',
    'quark.cn', 'aliyundrive.com', 'alipan.com',
    'lanzou.com', 'lanzoui.com', 'lanzouw.com', 'lanzoux.com',
    'lanzoup.com', 'lanzouy.com', 'lanzn.com'
  ];

  function norm(d) {
    return String(d || '').trim().toLowerCase()
      .replace(/^[a-z]+:\/\//, '')
      .replace(/^www\./, '')
      .replace(/[/?#].*$/, '')
      .replace(/:\d+$/, '');
  }
  function validDomain(d) {
    return /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(d);
  }
  function uniq(arr) {
    var seen = Object.create(null);
    return arr.filter(function (d) {
      if (seen[d]) return false;
      seen[d] = 1;
      return true;
    });
  }
  function msg(t) {
    try { alert(t); } catch (e) {}
  }

  function loadCfg() {
    try {
      var raw = GM_getValue(STORE_KEY, '');
      var o = raw ? JSON.parse(raw) : null;
      if (o && Array.isArray(o.sites)) {
        return {
          mode: o.mode === 'whitelist' ? 'whitelist' : 'blacklist',
          sites: uniq(o.sites.map(norm).filter(validDomain))
        };
      }
    } catch (e) {}
    return { mode: 'blacklist', sites: DEFAULT_SITES.slice() };
  }

  var cfg = loadCfg();
  function saveCfg() {
    try { GM_setValue(STORE_KEY, JSON.stringify(cfg)); } catch (e) {}
  }

  var host = '';
  try { host = String(pageWin.location.hostname || '').toLowerCase(); } catch (e) {}

  function inList() {
    return cfg.sites.some(function (d) {
      return host === d || (host.length > d.length && host.slice(-d.length - 1) === '.' + d);
    });
  }

  // allow : 信任站点，不拦截
  // strict: 拦截所有脚本写入（手动选词复制仍放行）
  // soft  : 只拦截「没有用户手势」的写入
  var listed = inList();
  var policy = cfg.mode === 'whitelist'
    ? (listed ? 'allow' : 'strict')
    : (listed ? 'strict' : 'soft');

  function hasGesture() {
    try {
      var ua = pageWin.navigator.userActivation;
      return !!(ua && ua.isActive);
    } catch (e) { return true; }
  }
  function blocked(api, detail) {
    if (policy === 'allow') return false;
    if (policy === 'soft' && hasGesture()) return false;
    try {
      pageWin.console.warn('[clipguard] blocked ' + api,
        typeof detail === 'string' ? detail.slice(0, 80) : '');
    } catch (e) {}
    return true;
  }
  function cancelEvent(e, why) {
    e.stopImmediatePropagation();
    e.preventDefault();
    try { pageWin.console.warn('[clipguard] blocked ' + why); } catch (err) {}
  }

  function install() {
    // 1) 异步 Clipboard API
    var CP = pageWin.Clipboard && pageWin.Clipboard.prototype;
    if (CP) {
      var _writeText = CP.writeText;
      var _write = CP.write;
      if (_writeText) {
        CP.writeText = function (text) {
          return blocked('clipboard.writeText', text) ? Promise.resolve() : _writeText.call(this, text);
        };
      }
      if (_write) {
        CP.write = function (items) {
          return blocked('clipboard.write', '[items]') ? Promise.resolve() : _write.call(this, items);
        };
      }
    }

    // 2) 传统 execCommand('copy' / 'cut')
    var DocProto = pageWin.Document && pageWin.Document.prototype;
    if (DocProto && DocProto.execCommand) {
      var _exec = DocProto.execCommand;
      DocProto.execCommand = function (cmd) {
        var c = String(cmd).toLowerCase();
        if ((c === 'copy' || c === 'cut') && blocked('execCommand:' + c, '')) return false;
        return _exec.apply(this, arguments);
      };
    }

    // 3) copy 事件捕获阶段兜底
    pageWin.addEventListener('copy', function (e) {
      if (!e.isTrusted) { cancelEvent(e, 'synthetic-copy'); return; }
      if (policy === 'soft') {
        if (hasGesture()) return;
        cancelEvent(e, 'copy-event');
        return;
      }
      // strict：真正的手动复制放行（有选区，或焦点在可编辑控件里）
      var a = pageWin.document.activeElement;
      var editable = a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable);
      var sel = '';
      try { sel = String(pageWin.getSelection ? pageWin.getSelection() : ''); } catch (err) {}
      if (sel || editable) return;
      cancelEvent(e, 'copy-event');
    }, true);
  }

  if (policy !== 'allow') install();

  // ===== 脚本菜单 =====

  function toggleMode() {
    cfg.mode = cfg.mode === 'whitelist' ? 'blacklist' : 'whitelist';
    saveCfg();
    msg('已切换为' + (cfg.mode === 'whitelist'
      ? '白名单模式（名单内放行，名单外严格拦截）'
      : '黑名单模式（名单内严格拦截，名单外只拦无手势写入）') + '。\n刷新页面后生效。');
  }

  function addSites() {
    var s = prompt('输入要加入名单的域名，多个用空格、逗号或换行分隔：', '');
    if (s === null) return;
    var parts = s.split(/[\s,，;；]+/).map(norm).filter(validDomain);
    if (!parts.length) { msg('没有识别到有效域名。'); return; }
    var before = cfg.sites.length;
    cfg.sites = uniq(cfg.sites.concat(parts));
    saveCfg();
    msg('名单已更新：新增 ' + (cfg.sites.length - before) + ' 项，共 ' + cfg.sites.length + ' 项。\n刷新页面后生效。');
  }

  function removeSites() {
    var s = prompt('当前名单共 ' + cfg.sites.length + ' 项：\n' + cfg.sites.join(' ') +
      '\n\n输入要移除的域名（多个用空格或逗号分隔）：', '');
    if (s === null) return;
    var dels = s.split(/[\s,，;；]+/).map(norm).filter(Boolean);
    if (!dels.length) { msg('没有输入要移除的域名。'); return; }
    var drop = Object.create(null);
    dels.forEach(function (d) { drop[d] = 1; });
    var before = cfg.sites.length;
    cfg.sites = cfg.sites.filter(function (d) { return !drop[d]; });
    saveCfg();
    msg('已移除 ' + (before - cfg.sites.length) + ' 项，剩 ' + cfg.sites.length + ' 项。\n刷新页面后生效。');
  }

  // 导出：生成 JSON 文件并触发浏览器下载（不写剪贴板）
  function exportCfg() {
    var data = {
      format: 'clip-guard-sites',
      version: 1,
      mode: cfg.mode,
      sites: cfg.sites
    };
    var json = JSON.stringify(data, null, 2);
    var blob = new Blob([json], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var d = new Date();
    var stamp = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' +
      String(d.getDate()).padStart(2, '0');
    var name = 'clip-guard-sites-' + stamp + '.json';
    var doc = pageWin.document;
    var a = doc.createElement('a');
    a.href = url;
    a.download = name;
    a.style.display = 'none';
    (doc.body || doc.documentElement).appendChild(a);
    try { a.click(); } catch (e) {}
    setTimeout(function () {
      try { a.remove(); URL.revokeObjectURL(url); } catch (e) {}
    }, 10000);
    msg('已触发下载：' + name + '\n文件保存在浏览器下载目录。');
  }

  // 导入：选择本地 JSON 文件读取
  function importCfg() {
    var doc = pageWin.document;
    var input = doc.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json,text/plain';
    input.style.display = 'none';
    input.addEventListener('change', function () {
      var f = input.files && input.files[0];
      if (!f) { try { input.remove(); } catch (e) {} return; }
      var reader = new pageWin.FileReader();
      reader.onload = function () {
        try { input.remove(); } catch (e) {}
        handleImport(String(reader.result || ''));
      };
      reader.onerror = function () {
        try { input.remove(); } catch (e) {}
        msg('读取文件失败。');
      };
      reader.readAsText(f);
    });
    (doc.body || doc.documentElement).appendChild(input);
    input.click();
  }

  function handleImport(text) {
    var data;
    try { data = JSON.parse(text); } catch (e) { msg('不是有效的 JSON 文件。'); return; }
    var arr = Array.isArray(data) ? data : (data && Array.isArray(data.sites) ? data.sites : null);
    if (!arr) { msg('文件里没有找到 sites 列表。'); return; }
    var sites = uniq(arr.map(norm).filter(validDomain));
    if (!sites.length) { msg('名单里没有有效域名。'); return; }
    var hasMode = !Array.isArray(data) && (data.mode === 'whitelist' || data.mode === 'blacklist');
    var mode = hasMode ? data.mode : cfg.mode;
    if (!confirm('将导入 ' + sites.length + ' 个域名' +
      (hasMode ? '，模式：' + (mode === 'whitelist' ? '白名单' : '黑名单') : '') +
      '，并覆盖当前名单（' + cfg.sites.length + ' 项）。\n继续？')) return;
    cfg.sites = sites;
    cfg.mode = mode;
    saveCfg();
    msg('导入完成，共 ' + sites.length + ' 项。\n刷新页面后生效。');
  }

  function resetCfg() {
    if (!confirm('恢复内置默认名单（' + DEFAULT_SITES.length + ' 项，黑名单模式）？')) return;
    cfg = { mode: 'blacklist', sites: DEFAULT_SITES.slice() };
    saveCfg();
    msg('已恢复默认。\n刷新页面后生效。');
  }

  if (typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('切换黑名单 / 白名单模式', toggleMode);
    GM_registerMenuCommand('添加站点到名单…', addSites);
    GM_registerMenuCommand('移除名单中的站点…', removeSites);
    GM_registerMenuCommand('导出名单（下载 JSON）', exportCfg);
    GM_registerMenuCommand('导入名单（选择本地文件）', importCfg);
    GM_registerMenuCommand('恢复内置默认名单', resetCfg);
  }
})();
