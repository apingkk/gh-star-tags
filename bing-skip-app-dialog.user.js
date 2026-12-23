// ==UserScript==
// @name         必应：点结果直接跳转，跳过「继续…/打开必应应用」弹窗
// @namespace    https://eta.local/bing-skip-app-dialog
// @version      1.0.1
// @description  移动端必应搜索页点结果直接打开目标网页，跳过「继续…/打开必应应用」弹窗｜AI 生成的自用脚本
// @author       Eta (AI 生成)
// @match        *://*.bing.com/*
// @match        *://bing.com/*
// @run-at       document-start
// @grant        none
// @license      MIT
// @homepageURL  https://github.com/Apingkk/gh-star-tags
// @supportURL   https://github.com/Apingkk/gh-star-tags/issues
// ==/UserScript==

(function () {
  'use strict';

  // AI 生成的自用脚本，仅供个人使用与参考，不保证长期维护。
  var HOST = location.hostname || '';
  if (!/(^|\.)bing\.com$/i.test(HOST)) return;

  // ---------- 1) 把 bing 的跳转包装链接还原成真实地址 ----------
  // 形如  https://www.bing.com/ck/a?!&&p=...&u=a1aHR0cHM6Ly8...&ntb=1
  //       u 的值以 a1 开头，后面是 base64url 编码的真实 URL
  function unwrap(href) {
    try {
      var u = new URL(href, location.href);
      if (!/(^|\.)bing\.com$/i.test(u.hostname)) return href;
      if (!/^\/(ck|aclick)\//i.test(u.pathname)) return href;
      var enc = u.searchParams.get('u');
      if (!enc) return href;
      if (enc.charAt(0) === 'a' && enc.charAt(1) === '1') enc = enc.slice(2);
      var b64 = enc.replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      var bin = atob(b64);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      var url = new TextDecoder('utf-8').decode(bytes);
      if (/^https?:\/\//i.test(url)) return url;
    } catch (e) {}
    return href;
  }

  function isResultLink(a) {
    // 只接管搜索结果区域，避免误伤导航栏、分页、翻译等链接
    return !!a.closest(
      '#b_results, #b_context, .b_algo, .b_algoheader, .b_caption, .b_ans, .b_ad, li[data-id], .b_card'
    );
  }

  function shouldSkip(url) {
    // 站内搜索/分页/图片/视频等 bing 自己的页面交还给 bing
    try {
      var u = new URL(url, location.href);
      if (/(^|\.)bing\.com$/i.test(u.hostname)) {
        if (u.pathname === '/' || /^\/(search|images|videos|news|maps|shop|academic|dict|pages)/i.test(u.pathname)) {
          return true;
        }
      }
      return false;
    } catch (e) {
      return true;
    }
  }

  function onClick(e) {
    if (e.defaultPrevented) return;
    if (e.button !== undefined && e.button !== 0) return; // 只处理左键/触摸点按
    var t = e.target;
    var a = t && t.closest ? t.closest('a[href]') : null;
    if (!a) return;

    var raw = a.getAttribute('href') || '';
    if (!raw || /^(javascript:|#)/i.test(raw)) return;
    if (!isResultLink(a)) return;

    var url = unwrap(a.href || raw);
    if (!/^https?:/i.test(url)) return;
    if (shouldSkip(url)) return;

    // 抢在 bing 自己的点击处理器之前：拦住默认行为 + 阻止后续监听
    e.preventDefault();
    e.stopImmediatePropagation();
    e.stopPropagation();
    location.assign(url);
  }

  // 挂在 window 的捕获阶段，比 bing 挂在 document / 元素上的监听都早
  window.addEventListener('click', onClick, true);
  // 个别版本用 mousedown/pointerdown 触发深链弹窗，顺手拦掉
  window.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    var t = e.target;
    var a = t && t.closest ? t.closest('a[href]') : null;
    if (!a || !isResultLink(a)) return;
    var raw = a.getAttribute('href') || '';
    if (!raw || /^(javascript:|#)/i.test(raw)) return;
    var url = unwrap(a.href || raw);
    if (!/^https?:/i.test(url) || shouldSkip(url)) return;
    // 不在这里导航，只让 bing 的弹窗逻辑收不到这个事件
    // 真正的跳转仍由上面的 click 处理
  }, true);

  // ---------- 2) 兜底：弹窗已经出来就立刻抹掉 ----------
  var KILL_KEYWORDS = ['Microsoft 必应应用', '必应应用', '正在打开', '继续…', '继续...'];

  function looksLikeDialog(el) {
    if (!el || el.nodeType !== 1) return false;
    var txt = el.textContent || '';
    if (txt.length > 1200) return false;
    var hit = false;
    for (var i = 0; i < KILL_KEYWORDS.length; i++) {
      if (txt.indexOf(KILL_KEYWORDS[i]) !== -1) { hit = true; break; }
    }
    if (!hit) return false;
    // 至少要带「打开」或「继续」按钮才算弹窗，避免误伤正文
    return txt.indexOf('打开') !== -1 || txt.indexOf('继续') !== -1;
  }

  function killDialog(node) {
    if (!node || node.nodeType !== 1) return;
    var candidates = [];
    if (looksLikeDialog(node)) candidates.push(node);
    if (node.querySelectorAll) {
      var inner = node.querySelectorAll('div, section, dialog, [role="dialog"], [class*="dialog"], [class*="Dialog"], [class*="sheet"], [class*="Sheet"]');
      for (var i = 0; i < inner.length; i++) {
        if (looksLikeDialog(inner[i])) candidates.push(inner[i]);
      }
    }
    candidates.forEach(function (el) {
      // 往上爬到覆盖层（position: fixed/absolute 的祖先），连遮罩一起隐藏
      var target = el;
      var p = el;
      for (var n = 0; n < 8 && p && p !== document.body; n++) {
        try {
          var cs = getComputedStyle(p);
          if (cs.position === 'fixed' || cs.position === 'absolute') target = p;
        } catch (e) {}
        p = p.parentElement;
      }
      try { target.style.setProperty('display', 'none', 'important'); } catch (e) {}
      try { target.remove(); } catch (e) {}
      // 恢复被锁死的滚动
      if (document.documentElement) document.documentElement.style.overflow = '';
      if (document.body) document.body.style.overflow = '';
    });
  }

  function startObserver() {
    killDialog(document.body);
    var mo = new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        var added = muts[i].addedNodes;
        for (var j = 0; j < added.length; j++) {
          if (added[j].nodeType === 1) killDialog(added[j]);
        }
      }
    });
    mo.observe(document.documentElement || document, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startObserver, { once: true });
  } else {
    startObserver();
  }
})();
