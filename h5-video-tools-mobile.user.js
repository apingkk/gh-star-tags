// ==UserScript==
// @name         H5 视频工具箱（手机版）
// @namespace    https://eta.local/h5-video-tools-mobile
// @version      1.0.0
// @description  手机浏览器上的网页视频增强：悬浮球/双击手势，网页全屏自动横屏、倍速与记忆、快进快退、截图、画中画、缩放裁剪、媒体地址提取与下载；站点启用/排除可配置｜AI 生成的自用脚本
// @author       Eta (AI 生成)
// @match        *://*/*
// @run-at       document-start
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        GM_setClipboard
// @grant        GM_xmlhttpRequest
// @grant        unsafeWindow
// @connect      *
// @noframes
// @license      MIT
// ==/UserScript==

(function () {
  'use strict';

  var W = (typeof unsafeWindow !== 'undefined' && unsafeWindow) || window;
  var D = document;
  var HOST = (location.hostname || '').toLowerCase();

  /* ================== 配置与站点开关 ================== */

  var CFG_KEY = 'h5mt_cfg_v1';
  var DEFAULT_ALLOW = [
    'bilibili.com', 'youtube.com', 'douyin.com', 'iqiyi.com', 'youku.com',
    'mgtv.com', 'v.qq.com', 'weibo.com', 'acfun.cn', 'ixigua.com',
    'toutiao.com', 'miguvideo.com', 'huya.com', 'douyu.com', 'twitch.tv',
    'ted.com', 'vimeo.com'
  ];

  function normDomain(s) {
    s = String(s || '').trim().toLowerCase();
    s = s.replace(/^[a-z]+:\/\//, '').replace(/\/.*$/, '').split(':')[0];
    s = s.replace(/^\*\./, '').replace(/^\./, '');
    return s;
  }

  function loadCfg() {
    var c = GM_getValue(CFG_KEY, null);
    if (!c || typeof c !== 'object') c = {};
    if (!Array.isArray(c.allow)) c.allow = [];
    if (!Array.isArray(c.deny)) c.deny = [];
    if (typeof c.rate !== 'number' || !isFinite(c.rate) || c.rate <= 0) c.rate = 1;
    if (typeof c.ball !== 'boolean') c.ball = true;
    if (typeof c.gesture !== 'boolean') c.gesture = true;
    if (typeof c.crop !== 'boolean') c.crop = false;
    if (!c.ballPos || typeof c.ballPos.x !== 'number') c.ballPos = { x: -1, y: -1 };
    c.allow = c.allow.map(normDomain).filter(Boolean);
    c.deny = c.deny.map(normDomain).filter(Boolean);
    return c;
  }

  var cfg = loadCfg();
  function saveCfg() { GM_setValue(CFG_KEY, cfg); }

  function inList(host, list) {
    for (var i = 0; i < list.length; i++) {
      var d = list[i];
      if (host === d || host.slice(-(d.length + 1)) === '.' + d) return true;
    }
    return false;
  }
  function isAllowed(host) {
    if (inList(host, cfg.deny)) return false;
    if (inList(host, cfg.allow)) return true;
    return inList(host, DEFAULT_ALLOW);
  }

  function toggleCurrentSite() {
    var h = normDomain(HOST);
    if (isAllowed(HOST)) {
      cfg.deny = cfg.deny.filter(function (d) { return d !== h; });
      cfg.deny.push(h);
      cfg.allow = cfg.allow.filter(function (d) { return d !== h; });
    } else {
      cfg.deny = cfg.deny.filter(function (d) { return d !== h; });
      if (!inList(HOST, DEFAULT_ALLOW) && cfg.allow.indexOf(h) < 0) cfg.allow.push(h);
    }
    saveCfg();
    toast('已保存，即将刷新');
    setTimeout(function () { location.reload(); }, 400);
  }

  // 未启用站点：只挂一个“启用”菜单，然后立刻退出，不做任何副作用
  if (!isAllowed(HOST)) {
    try {
      GM_registerMenuCommand('在此站点启用「H5 视频工具箱」', toggleCurrentSite);
    } catch (e) {}
    return;
  }

  var SITE = /bilibili\.com$/.test(HOST) ? 'bilibili'
    : /youtube\.com$/.test(HOST) ? 'youtube'
    : /douyin\.com$/.test(HOST) ? 'douyin'
    : 'generic';

  /* ================== 媒体地址捕获 ================== */

  var MEDIA_RE = /\.(m3u8|mpd|mp4|flv|webm|mkv|mov|m4v|m4s|m4a|aac|mp3|ogg)$/i;
  var mediaList = [];
  var mediaSeen = {};

  function addMedia(url, label) {
    if (!url || typeof url !== 'string') return;
    if (url.indexOf('blob:') === 0 || url.indexOf('data:') === 0) return;
    var u;
    try {
      u = new URL(url, location.href);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return;
    } catch (e) { return; }
    if (!label) {
      if (!MEDIA_RE.test(u.pathname)) return;
      label = u.pathname.split('/').pop() || 'media';
      try { label = decodeURIComponent(label); } catch (e) {}
    }
    if (mediaSeen[u.href]) return;
    mediaSeen[u.href] = 1;
    mediaList.push({ url: u.href, label: label });
  }

  (function hookNet() {
    try {
      var f = W.fetch;
      if (typeof f === 'function') {
        W.fetch = function (input) {
          try {
            addMedia(typeof input === 'string' ? input : (input && input.url));
          } catch (e) {}
          return f.apply(this, arguments);
        };
      }
    } catch (e) {}
    try {
      var XO = W.XMLHttpRequest && W.XMLHttpRequest.prototype.open;
      if (XO) {
        W.XMLHttpRequest.prototype.open = function (m, url) {
          try { addMedia(typeof url === 'string' ? url : ''); } catch (e) {}
          return XO.apply(this, arguments);
        };
      }
    } catch (e) {}
  })();

  function collectResourceEntries() {
    try {
      var list = performance.getEntriesByType('resource') || [];
      for (var i = 0; i < list.length; i++) addMedia(list[i].name);
    } catch (e) {}
  }

  function collectSiteMedia() {
    if (SITE !== 'bilibili') return;
    try {
      var pi = W.__playinfo__;
      var data = pi && pi.data;
      if (!data) return;
      var dash = data.dash;
      if (dash) {
        (dash.video || []).forEach(function (t) {
          addMedia(t.baseUrl || t.base_url || (t.backupUrl && t.backupUrl[0]) || (t.backup_url && t.backup_url[0]),
            '视频 ' + (t.height || '?') + 'P ' + (t.codecs || ''));
        });
        (dash.audio || []).forEach(function (t) {
          addMedia(t.baseUrl || t.base_url || (t.backupUrl && t.backupUrl[0]) || (t.backup_url && t.backup_url[0]),
            '音频 ' + (t.codecs || ''));
        });
      }
      (data.durl || []).forEach(function (t, i) {
        addMedia(t.url || (t.backup_url && t.backup_url[0]), '视频源 ' + (i + 1));
      });
    } catch (e) {}
  }

  function guessExt(u) {
    try {
      var p = new URL(u).pathname.toLowerCase();
      var m = p.match(/\.([a-z0-9]{2,5})$/);
      return m ? '.' + m[1] : '';
    } catch (e) { return ''; }
  }

  function downloadMedia(item) {
    if (!item) return;
    if (typeof GM_xmlhttpRequest !== 'function') {
      try { GM_setClipboard(item.url, 'text'); } catch (e) {}
      return toast('无下载接口，已复制链接');
    }
    toast('开始下载…');
    var headers = /bilibili\.com$/.test(HOST)
      ? { Referer: 'https://www.bilibili.com/', Origin: 'https://www.bilibili.com' }
      : {};
    GM_xmlhttpRequest({
      method: 'GET',
      url: item.url,
      responseType: 'blob',
      headers: headers,
      onload: function (res) {
        if (res.status < 200 || res.status >= 300) return toast('下载失败 HTTP ' + res.status);
        try {
          var blob = res.response;
          var objUrl = URL.createObjectURL(blob);
          var a = D.createElement('a');
          var name = (item.label || 'media').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 60) + guessExt(item.url);
          a.href = objUrl;
          a.download = /\.\w{2,5}$/.test(name) ? name : name + '.mp4';
          a.style.display = 'none';
          D.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(function () { URL.revokeObjectURL(objUrl); }, 20000);
          toast('已开始下载');
        } catch (e) { toast('保存失败：' + e.message); }
      },
      onerror: function () { toast('下载失败（网络或跨域限制）'); }
    });
  }

  /* ================== 基础工具 ================== */

  var toastTimer = 0;
  function toast(msg) {
    if (!toastEl) {
      try { console.log('[H5MT]', msg); } catch (e) {}
      return;
    }
    toastEl.textContent = msg;
    toastEl.style.opacity = '1';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.style.opacity = '0'; }, 1600);
  }

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* ================== 视频 & 状态 ================== */

  var video = null;
  var zoom = 1, panX = 0, panY = 0, origTransform = null;
  var webFS = false, stage = null, rotated = false;

  function pickVideo() {
    var vids = D.getElementsByTagName('video');
    var best = null, bestScore = 0;
    var vw = innerWidth || 1, vh = innerHeight || 1;
    for (var i = 0; i < vids.length; i++) {
      var e = vids[i];
      var r = e.getBoundingClientRect();
      if (r.width < 60 || r.height < 30) continue;
      if (r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) continue;
      var score = r.width * r.height;
      if (score > bestScore) { bestScore = score; best = e; }
    }
    if (best !== video) {
      video = best;
      if (webFS) exitWebFS();
      resetZoom();
      applyRate();
      if (video) bindGestures(video);
    }
    return video;
  }

  function applyRate() {
    if (!video) return;
    try {
      if (cfg.rate && cfg.rate !== 1) video.playbackRate = cfg.rate;
    } catch (e) {}
  }

  function setRate(r) {
    r = Math.max(0.25, Math.min(4, Math.round(r * 100) / 100));
    cfg.rate = r;
    saveCfg();
    if (video) { try { video.playbackRate = r; } catch (e) {} }
    toast(r.toFixed(2) + 'x');
    refreshDynamic();
  }

  function seekBy(n) {
    if (!video) return;
    try {
      var d = video.duration;
      var t = video.currentTime + n;
      if (isFinite(d) && d > 0) t = Math.max(0, Math.min(d, t));
      else t = Math.max(0, t);
      video.currentTime = t;
      toast((n > 0 ? '+' : '') + n + 's  ' + fmtTime(t));
    } catch (e) {}
  }

  function fmtTime(s) {
    s = Math.floor(s || 0);
    var m = Math.floor(s / 60), r = s % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  }

  function togglePlay() {
    if (!video) return;
    if (video.paused) {
      var p = video.play();
      if (p && p.catch) p.catch(function () {});
    } else video.pause();
  }

  function shot() {
    if (!video || !video.videoWidth) return toast('无视频画面');
    try {
      var c = D.createElement('canvas');
      c.width = video.videoWidth;
      c.height = video.videoHeight;
      c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
      c.toBlob(function (blob) {
        if (!blob) return toast('截图失败（跨域限制）');
        var url = URL.createObjectURL(blob);
        var a = D.createElement('a');
        a.href = url;
        a.download = 'shot-' + Date.now() + '.png';
        a.style.display = 'none';
        D.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
        toast('已截图');
      }, 'image/png');
    } catch (e) { toast('截图失败：' + e.message); }
  }

  function togglePip() {
    if (!video) return;
    if (!D.pictureInPictureEnabled || !video.requestPictureInPicture) return toast('此浏览器不支持画中画');
    if (D.pictureInPictureElement) {
      D.exitPictureInPicture().catch(function () {});
    } else {
      video.requestPictureInPicture().catch(function (e) {
        toast('画中画失败：' + ((e && e.message) || e));
      });
    }
  }

  var NEXT_SEL = {
    bilibili: '.bpx-player-ctrl-next',
    youtube: '.ytp-next-button'
  };
  function nextVideo() {
    var sel = NEXT_SEL[SITE];
    var el = sel && D.querySelector(sel);
    if (el) el.click();
    else toast('未找到下一集按钮');
  }

  /* ================== 缩放 / 裁剪 ================== */

  function applyZoom() {
    if (!video) return;
    if (origTransform === null) origTransform = video.style.transform || '';
    if (zoom === 1 && !panX && !panY) {
      if (origTransform) video.style.setProperty('transform', origTransform, 'important');
      else video.style.removeProperty('transform');
      return;
    }
    video.style.setProperty('transform', 'translate(' + panX + 'px,' + panY + 'px) scale(' + zoom + ')', 'important');
    video.style.setProperty('transform-origin', 'center center', 'important');
  }

  function zoomBy(n) {
    zoom = Math.max(1, Math.min(4, Math.round((zoom + n) * 10) / 10));
    if (zoom === 1) { panX = 0; panY = 0; }
    applyZoom();
    toast('缩放 ' + zoom.toFixed(1) + 'x');
    refreshDynamic();
  }

  function resetZoom() {
    zoom = 1; panX = 0; panY = 0;
    if (video) {
      if (origTransform) video.style.setProperty('transform', origTransform, 'important');
      else video.style.removeProperty('transform');
    }
    origTransform = null;
  }

  function applyCrop() {
    D.documentElement.classList.toggle('h5mt-crop', !!cfg.crop);
  }

  /* ================== 网页全屏 / 旋转 / 系统全屏 ================== */

  var STAGE_SEL = {
    bilibili: ['#bilibili-player', '.bpx-player-container', '#playerWrap'],
    youtube: ['#player-container-outer', '#movie_player', '#player'],
    douyin: ['.xgplayer', '#video-player']
  };

  function findStage(v) {
    var sels = STAGE_SEL[SITE];
    if (sels) {
      for (var i = 0; i < sels.length; i++) {
        var e = D.querySelector(sels[i]);
        if (e && e.contains(v)) return e;
      }
    }
    var el = v, p = v.parentElement;
    var w0 = v.clientWidth, h0 = v.clientHeight;
    while (p && p !== D.body && p !== D.documentElement) {
      if (Math.abs(p.clientWidth - w0) < 8 && Math.abs(p.clientHeight - h0) < 8) {
        el = p;
        p = p.parentElement;
      } else break;
    }
    return el;
  }

  function bumpAncestors(el) {
    var p = el.parentElement;
    while (p && p !== D.body && p !== D.documentElement) {
      p.classList.add('h5mt-zt');
      p = p.parentElement;
    }
  }
  function unbumpAncestors(el) {
    var p = el.parentElement;
    while (p && p !== D.body && p !== D.documentElement) {
      p.classList.remove('h5mt-zt');
      p = p.parentElement;
    }
  }

  function syncRotation() {
    if (!webFS || !stage) return;
    rotated = (innerHeight || 0) >= (innerWidth || 0);
    stage.classList.toggle('h5mt-rot', rotated);
  }

  function tryLockLandscape() {
    try {
      if (screen.orientation && screen.orientation.lock) {
        var p = screen.orientation.lock('landscape');
        if (p && p.catch) p.catch(function () {});
      }
    } catch (e) {}
  }
  function tryUnlockOrientation() {
    try {
      if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock();
    } catch (e) {}
  }

  function enterWebFS() {
    if (!pickVideo()) return toast('未找到视频');
    stage = findStage(video);
    if (!stage) return;
    stage.classList.add('h5mt-stage');
    D.documentElement.classList.add('h5mt-fs');
    bumpAncestors(stage);
    webFS = true;
    syncRotation();
    tryLockLandscape();
    toast(rotated ? '网页全屏（横屏）' : '网页全屏');
  }

  function exitWebFS() {
    if (!webFS) return;
    if (stage) {
      stage.classList.remove('h5mt-stage', 'h5mt-rot');
      unbumpAncestors(stage);
    }
    D.documentElement.classList.remove('h5mt-fs');
    if (D.fullscreenElement && stage && D.fullscreenElement === stage) {
      try { D.exitFullscreen(); } catch (e) {}
    }
    webFS = false;
    stage = null;
    rotated = false;
    tryUnlockOrientation();
  }

  function toggleWebFS() {
    if (webFS) exitWebFS();
    else enterWebFS();
  }

  function toggleNativeFS() {
    if (!pickVideo()) return toast('未找到视频');
    if (D.fullscreenElement) {
      try { D.exitFullscreen(); } catch (e) {}
      return;
    }
    if (!webFS) enterWebFS();
    var el = stage || findStage(video);
    if (!el) return;
    var fs = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!fs) return toast('浏览器不支持全屏 API');
    try {
      var p = fs.call(el, { navigationUI: 'hide' });
      if (p && p.then) p.then(tryLockLandscape).catch(function () {});
    } catch (e) { toast('全屏失败'); }
  }

  D.addEventListener('fullscreenchange', function () {
    if (!D.fullscreenElement) tryUnlockOrientation();
    if (webFS) syncRotation();
  });
  window.addEventListener('resize', function () { if (webFS) syncRotation(); });
  window.addEventListener('orientationchange', function () {
    if (webFS) setTimeout(syncRotation, 200);
  });

  /* ================== 触摸手势 ================== */

  var pinch = null;
  var lastTap = 0, lastTapX = 0, lastTapY = 0;
  var boundSet = typeof WeakSet !== 'undefined' ? new WeakSet() : null;

  function touchDist(t) {
    var dx = t[0].clientX - t[1].clientX, dy = t[0].clientY - t[1].clientY;
    return Math.sqrt(dx * dx + dy * dy) || 1;
  }
  function touchMid(t) {
    return { x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 };
  }

  function bindGestures(v) {
    if (!v || !boundSet || boundSet.has(v)) return;
    boundSet.add(v);
    v.addEventListener('touchstart', onTouchStart, { capture: true, passive: false });
    v.addEventListener('touchmove', onTouchMove, { capture: true, passive: false });
    v.addEventListener('touchend', onTouchEnd, { capture: true, passive: false });
    v.addEventListener('touchcancel', onTouchCancel, { capture: true, passive: true });
  }

  function onTouchStart(e) {
    if (!cfg.gesture) return;
    if (e.touches.length === 2) {
      pinch = { d: touchDist(e.touches), z: zoom, px: panX, py: panY, m: touchMid(e.touches) };
      e.preventDefault();
    }
  }

  function onTouchMove(e) {
    if (!cfg.gesture || !pinch || e.touches.length !== 2) return;
    e.preventDefault();
    var d = touchDist(e.touches), m = touchMid(e.touches);
    zoom = Math.max(1, Math.min(4, Math.round(pinch.z * d / pinch.d * 100) / 100));
    var dx = m.x - pinch.m.x, dy = m.y - pinch.m.y;
    if (rotated) { var t = dx; dx = dy; dy = -t; }
    panX = pinch.px + dx;
    panY = pinch.py + dy;
    applyZoom();
  }

  function onTouchEnd(e) {
    if (e.touches.length === 0) pinch = null;
    if (!cfg.gesture) return;
    if (e.touches.length !== 0 || e.changedTouches.length !== 1) return;
    var t = e.changedTouches[0], now = Date.now();
    if (now - lastTap < 320 && Math.abs(t.clientX - lastTapX) < 48 && Math.abs(t.clientY - lastTapY) < 48) {
      lastTap = 0;
      if (SITE === 'youtube') return; // 交给 YouTube 原生双击
      e.preventDefault();
      e.stopPropagation();
      handleDoubleTap(t.clientX, t.clientY);
    } else {
      lastTap = now;
      lastTapX = t.clientX;
      lastTapY = t.clientY;
    }
  }

  function onTouchCancel() { pinch = null; }

  function handleDoubleTap(x, y) {
    if (!video) return;
    var r = video.getBoundingClientRect();
    var rel = rotated ? (y - r.top) / (r.height || 1) : (x - r.left) / (r.width || 1);
    if (rel < 0.3) seekBy(-5);
    else if (rel > 0.7) seekBy(5);
    else toggleWebFS();
  }

  /* ================== UI（Shadow DOM 隔离） ================== */

  var host = null, sh = null, ballEl = null, panelEl = null, toastEl = null;
  var showMedia = false, showCfg = false;

  var CSS = `
  :host { all: initial; }
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  .h5mt-ball { position: fixed; right: 10px; bottom: 130px; width: 46px; height: 46px; border-radius: 50%;
    background: rgba(28,28,30,.86); border: 1px solid rgba(255,255,255,.32); color: #fff;
    font: 16px/44px system-ui, sans-serif; text-align: center; z-index: 2147483647;
    touch-action: none; user-select: none; -webkit-user-select: none; opacity: .92; }
  .h5mt-panel { position: fixed; inset: 0; z-index: 2147483647; background: rgba(0,0,0,.5);
    display: flex; align-items: flex-end; justify-content: center; }
  .h5mt-sheet { width: 100%; max-width: 500px; max-height: 88vh; max-height: 88dvh; overflow: auto;
    background: #1b1c1f; color: #e9e9ea; border-radius: 16px 16px 0 0; padding: 12px 12px 20px;
    font: 14px/1.5 system-ui, -apple-system, sans-serif; }
  .h5mt-hd { display: flex; align-items: center; justify-content: space-between; font-weight: 600;
    font-size: 15px; margin-bottom: 8px; }
  .h5mt-row { display: flex; flex-wrap: wrap; gap: 8px; margin: 8px 0; }
  button { flex: 1 1 30%; min-height: 42px; padding: 8px 10px; border-radius: 10px;
    border: 1px solid #3a3d44; background: #2a2d33; color: #f1f1f2; font-size: 14px; }
  button:active { background: #3b4048; }
  button[data-act=close] { flex: 0 0 auto; min-width: 42px; min-height: 34px; }
  .h5mt-val { text-align: center; padding: 6px 0; color: #9fd3ff; font-weight: 600; }
  .h5mt-sub { margin-top: 10px; border-top: 1px solid #34373d; padding-top: 8px; }
  .h5mt-hint { color: #9aa0a6; font-size: 12px; margin: 6px 0 2px; }
  .h5mt-chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .h5mt-chip { display: inline-flex; align-items: center; gap: 2px; background: #2a2d33;
    border: 1px solid #3a3d44; border-radius: 20px; padding: 3px 4px 3px 10px; font-size: 12px; }
  .h5mt-chip button { min-height: 26px; width: 26px; padding: 0; border-radius: 50%; font-size: 12px; flex: 0 0 auto; }
  input { flex: 1 1 45%; min-height: 40px; padding: 6px 10px; border-radius: 10px;
    border: 1px solid #3a3d44; background: #121316; color: #eee; font-size: 14px; }
  .h5mt-mi { border: 1px solid #34373d; border-radius: 10px; padding: 8px; margin-bottom: 8px; }
  .h5mt-mi .l { font-size: 13px; font-weight: 600; margin-bottom: 2px; word-break: break-all; }
  .h5mt-mi .u { word-break: break-all; color: #8ab4f8; font-size: 12px; margin-bottom: 6px; }
  .h5mt-empty { color: #777; font-size: 12px; }
  .h5mt-toast { position: fixed; left: 50%; bottom: 22%; transform: translateX(-50%);
    background: rgba(0,0,0,.82); color: #fff; padding: 6px 14px; border-radius: 18px;
    font: 13px system-ui, sans-serif; opacity: 0; transition: opacity .18s; pointer-events: none;
    z-index: 2147483647; white-space: nowrap; }
  `;

  var PAGE_CSS = `
  html.h5mt-fs, html.h5mt-fs body { overflow: hidden !important; }
  .h5mt-stage { position: fixed !important; top: 0 !important; left: 0 !important;
    width: 100vw !important; height: 100vh !important; height: 100dvh !important;
    max-width: none !important; max-height: none !important; min-width: 0 !important; min-height: 0 !important;
    margin: 0 !important; padding: 0 !important; background: #000 !important;
    z-index: 2147483640 !important; transform: none !important; }
  .h5mt-stage.h5mt-rot { width: 100vh !important; width: 100dvh !important;
    height: 100vw !important; height: 100dvw !important;
    transform-origin: 0 0 !important; transform: translate(100vw, 0) rotate(90deg) !important; }
  .h5mt-stage video { width: 100% !important; height: 100% !important; max-width: 100% !important;
    max-height: 100% !important; object-fit: contain !important; }
  .h5mt-crop .h5mt-stage video { object-fit: cover !important; }
  .h5mt-zt { position: relative !important; z-index: 2147483645 !important; }
  `;

  function ensureHost() {
    if (host) return true;
    var root = D.documentElement;
    if (!root) return false;
    host = D.createElement('div');
    host.id = 'h5mt-host';
    host.style.cssText = 'all:initial;position:fixed;top:0;left:0;width:0;height:0;';
    if (!host.attachShadow) return false;
    sh = host.attachShadow({ mode: 'open' });
    root.appendChild(host);

    var pageStyle = D.createElement('style');
    pageStyle.id = 'h5mt-page-css';
    pageStyle.textContent = PAGE_CSS;
    root.appendChild(pageStyle);

    var st = D.createElement('style');
    st.textContent = CSS;
    sh.appendChild(st);

    ballEl = D.createElement('div');
    ballEl.className = 'h5mt-ball';
    ballEl.textContent = '▦';
    if (!cfg.ball) ballEl.style.display = 'none';
    if (cfg.ballPos.x >= 0) {
      ballEl.style.left = cfg.ballPos.x + 'px';
      ballEl.style.top = cfg.ballPos.y + 'px';
      ballEl.style.right = 'auto';
      ballEl.style.bottom = 'auto';
    }
    sh.appendChild(ballEl);

    panelEl = D.createElement('div');
    panelEl.className = 'h5mt-panel';
    panelEl.style.display = 'none';
    sh.appendChild(panelEl);

    toastEl = D.createElement('div');
    toastEl.className = 'h5mt-toast';
    sh.appendChild(toastEl);

    bindBall();
    panelEl.addEventListener('click', onPanelClick);
    applyCrop();
    return true;
  }

  function bindBall() {
    var sx = 0, sy = 0, ox = 0, oy = 0, dragging = false, moved = false;
    ballEl.addEventListener('pointerdown', function (e) {
      dragging = true; moved = false;
      var r = ballEl.getBoundingClientRect();
      ox = r.left; oy = r.top; sx = e.clientX; sy = e.clientY;
      try { ballEl.setPointerCapture(e.pointerId); } catch (err) {}
      e.preventDefault();
    });
    ballEl.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      var dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) + Math.abs(dy) > 6) moved = true;
      if (!moved) return;
      var x = Math.max(0, Math.min(innerWidth - 46, ox + dx));
      var y = Math.max(0, Math.min(innerHeight - 46, oy + dy));
      ballEl.style.left = x + 'px';
      ballEl.style.top = y + 'px';
      ballEl.style.right = 'auto';
      ballEl.style.bottom = 'auto';
    });
    ballEl.addEventListener('pointerup', function () {
      if (!dragging) return;
      dragging = false;
      if (moved) {
        var r = ballEl.getBoundingClientRect();
        cfg.ballPos = { x: Math.round(r.left), y: Math.round(r.top) };
        saveCfg();
      } else openPanel();
    });
    ballEl.addEventListener('pointercancel', function () { dragging = false; });
  }

  function openPanel() {
    if (!ensureHost()) return;
    panelEl.style.display = 'flex';
    renderPanel();
  }
  function closePanel() {
    if (panelEl) panelEl.style.display = 'none';
  }

  function refreshDynamic() {
    if (panelEl && panelEl.style.display !== 'none') renderPanel();
  }

  function renderMediaHtml() {
    var h = '';
    if (!mediaList.length) h += '<div class="h5mt-empty">暂未捕获到媒体地址（可先播放一段再打开）</div>';
    var max = Math.min(mediaList.length, 40);
    for (var i = 0; i < max; i++) {
      var it = mediaList[i];
      h += '<div class="h5mt-mi">';
      h += '<div class="l">' + esc(it.label) + '</div>';
      h += '<div class="u">' + esc(it.url) + '</div>';
      h += '<div class="h5mt-row" style="margin:0">';
      h += '<button data-act="copy" data-i="' + i + '">复制</button>';
      h += '<button data-act="openm" data-i="' + i + '">打开</button>';
      h += '<button data-act="dl" data-i="' + i + '">下载</button>';
      h += '</div></div>';
    }
    if (mediaList.length > max) h += '<div class="h5mt-empty">…还有 ' + (mediaList.length - max) + ' 条未显示</div>';
    return h;
  }

  function renderCfgHtml() {
    var h = '';
    h += '<div class="h5mt-hint">当前站点：' + esc(HOST) + '（' + (isAllowed(HOST) ? '已启用' : '未启用') + '）</div>';
    h += '<div class="h5mt-row"><button data-act="toggleSite">' + (isAllowed(HOST) ? '排除当前站点' : '启用当前站点') + '</button></div>';
    h += '<div class="h5mt-hint">启用列表（自定义）</div><div class="h5mt-chips">';
    if (!cfg.allow.length) h += '<span class="h5mt-empty">无</span>';
    cfg.allow.forEach(function (d) {
      h += '<span class="h5mt-chip">' + esc(d) + '<button data-act="delAllow" data-d="' + esc(d) + '">✕</button></span>';
    });
    h += '</div>';
    h += '<div class="h5mt-hint">排除列表</div><div class="h5mt-chips">';
    if (!cfg.deny.length) h += '<span class="h5mt-empty">无</span>';
    cfg.deny.forEach(function (d) {
      h += '<span class="h5mt-chip">' + esc(d) + '<button data-act="delDeny" data-d="' + esc(d) + '">✕</button></span>';
    });
    h += '</div>';
    h += '<div class="h5mt-row"><input id="h5mt-dom" placeholder="example.com" autocapitalize="off" autocomplete="off" spellcheck="false">';
    h += '<button data-act="addAllow">加入启用</button><button data-act="addDeny">加入排除</button></div>';
    h += '<div class="h5mt-row"><button data-act="tgGesture">触摸手势：' + (cfg.gesture ? '开' : '关') + '</button>';
    h += '<button data-act="tgBall">悬浮球：' + (cfg.ball ? '开' : '关') + '</button></div>';
    return h;
  }

  function renderPanel() {
    if (!panelEl) return;
    var h = '<div class="h5mt-sheet">';
    h += '<div class="h5mt-hd"><span>H5 视频工具箱</span><button data-act="close">✕</button></div>';
    h += '<div class="h5mt-row">' +
      '<button data-act="toggle">▶ / ⏸</button>' +
      '<button data-act="rw">◀ 5s</button>' +
      '<button data-act="ff">5s ▶</button>' +
      '<button data-act="full">⛶ 全屏</button>' +
      '<button data-act="webfull">▣ 网页全屏</button>' +
      '<button data-act="pip">⧉ 画中画</button>' +
      '<button data-act="shot">📷 截图</button>' +
      '<button data-act="next">⏭ 下一集</button>' +
      '</div>';
    h += '<div class="h5mt-row">' +
      '<button data-act="r-">－ 倍速</button>' +
      '<span class="h5mt-val" style="flex:1 1 20%">' + (Number(cfg.rate) || 1).toFixed(2) + 'x</span>' +
      '<button data-act="r+">＋ 倍速</button>' +
      '</div>';
    h += '<div class="h5mt-row">' +
      '<button data-act="z-">缩小</button>' +
      '<button data-act="z+">放大</button>' +
      '<button data-act="z0">重置缩放</button>' +
      '<button data-act="crop">裁剪填充：' + (cfg.crop ? '开' : '关') + '</button>' +
      '</div>';
    h += '<div class="h5mt-row">' +
      '<button data-act="media">' + (showMedia ? '▾' : '▸') + ' 媒体地址 (' + mediaList.length + ')</button>' +
      '<button data-act="cfg">' + (showCfg ? '▾' : '▸') + ' 站点设置</button>' +
      '</div>';
    if (showMedia) h += '<div class="h5mt-sub">' + renderMediaHtml() + '</div>';
    if (showCfg) h += '<div class="h5mt-sub">' + renderCfgHtml() + '</div>';
    h += '</div>';
    panelEl.innerHTML = h;
  }

  function onPanelClick(e) {
    if (e.target === panelEl) { closePanel(); return; }
    var t = e.target && e.target.closest ? e.target.closest('button, [data-act]') : null;
    if (!t) return;
    var act = t.getAttribute('data-act');
    if (!act) return;
    e.preventDefault();
    doAct(act, t);
  }

  function doAct(act, el) {
    switch (act) {
      case 'close': closePanel(); break;
      case 'toggle': togglePlay(); break;
      case 'rw': seekBy(-5); break;
      case 'ff': seekBy(5); break;
      case 'full': toggleNativeFS(); break;
      case 'webfull': toggleWebFS(); break;
      case 'pip': togglePip(); break;
      case 'shot': shot(); break;
      case 'next': nextVideo(); break;
      case 'r-': setRate((cfg.rate || 1) - 0.1); break;
      case 'r+': setRate((cfg.rate || 1) + 0.1); break;
      case 'z-': zoomBy(-0.2); break;
      case 'z+': zoomBy(0.2); break;
      case 'z0': resetZoom(); toast('已重置缩放'); refreshDynamic(); break;
      case 'crop': cfg.crop = !cfg.crop; saveCfg(); applyCrop(); refreshDynamic(); break;
      case 'media':
        showMedia = !showMedia;
        if (showMedia) { collectResourceEntries(); collectSiteMedia(); }
        renderPanel();
        break;
      case 'cfg': showCfg = !showCfg; renderPanel(); break;
      case 'toggleSite': toggleCurrentSite(); break;
      case 'addAllow':
      case 'addDeny': {
        var inp = sh.querySelector('#h5mt-dom');
        var dv = normDomain(inp ? inp.value : '');
        if (!dv || dv.indexOf('.') < 0) { toast('请输入域名，如 example.com'); break; }
        if (act === 'addAllow') {
          cfg.deny = cfg.deny.filter(function (d) { return d !== dv; });
          if (cfg.allow.indexOf(dv) < 0) cfg.allow.push(dv);
        } else {
          cfg.allow = cfg.allow.filter(function (d) { return d !== dv; });
          if (cfg.deny.indexOf(dv) < 0) cfg.deny.push(dv);
        }
        saveCfg();
        renderPanel();
        toast('已保存');
        break;
      }
      case 'delAllow':
      case 'delDeny': {
        var dd = el.getAttribute('data-d');
        cfg.allow = cfg.allow.filter(function (x) { return x !== dd; });
        cfg.deny = cfg.deny.filter(function (x) { return x !== dd; });
        saveCfg();
        renderPanel();
        break;
      }
      case 'tgGesture': cfg.gesture = !cfg.gesture; saveCfg(); renderPanel(); break;
      case 'tgBall':
        cfg.ball = !cfg.ball;
        saveCfg();
        if (ballEl) ballEl.style.display = cfg.ball ? '' : 'none';
        renderPanel();
        break;
      case 'copy': {
        var it = mediaList[+el.getAttribute('data-i')];
        if (it) { try { GM_setClipboard(it.url, 'text'); } catch (e) {} toast('已复制'); }
        break;
      }
      case 'openm': {
        var it2 = mediaList[+el.getAttribute('data-i')];
        if (it2) {
          var a = D.createElement('a');
          a.href = it2.url;
          a.target = '_blank';
          a.rel = 'noopener';
          a.style.display = 'none';
          D.body.appendChild(a);
          a.click();
          a.remove();
        }
        break;
      }
      case 'dl': downloadMedia(mediaList[+el.getAttribute('data-i')]); break;
    }
  }

  /* ================== 菜单 ================== */

  try {
    GM_registerMenuCommand('⚙ 打开 H5 视频工具箱', openPanel);
    GM_registerMenuCommand('启用/排除当前站点', toggleCurrentSite);
    GM_registerMenuCommand('显示/隐藏悬浮球', function () {
      cfg.ball = !cfg.ball;
      saveCfg();
      if (ballEl) ballEl.style.display = cfg.ball ? '' : 'none';
      toast('悬浮球：' + (cfg.ball ? '开' : '关'));
    });
    GM_registerMenuCommand('开启/关闭触摸手势', function () {
      cfg.gesture = !cfg.gesture;
      saveCfg();
      toast('触摸手势：' + (cfg.gesture ? '开' : '关'));
    });
  } catch (e) {}

  /* ================== 启动轮询 ================== */

  setInterval(function () {
    ensureHost();
    pickVideo();
  }, 700);

})();
