// ==UserScript==
// @name         网页翻译（双语对照 · 滚到哪翻到哪）
// @namespace    https://eta.local/page-translate
// @version      1.3.0
// @description  整页懒加载双语翻译 + 动态菜单跟随 + 划词即译，支持 Google / 微软 / 自填 LLM 三种后端，可切换仅显示译文，自动检测页面语言触发自动翻译，桌面模式可用｜AI 生成的自用脚本
// @author       Eta (AI 生成)
// @match        *://*/*
// @run-at       document-end
// @noframes
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        GM_addStyle
// @connect      *
// @license      MIT
// @homepageURL  https://github.com/Apingkk/gh-star-tags
// @supportURL   https://github.com/Apingkk/gh-star-tags/issues
// ==/UserScript==

(function () {
  'use strict';
  if (window.top !== window.self) return;
  if (!document.body) return;

  /* ============================================================
   * 0. 脚本管理器适配层（Tampermonkey / Violentmonkey 通用）
   * ============================================================ */
  const HANDLER = (typeof GM_info !== 'undefined' && GM_info && GM_info.scriptHandler) || 'unknown';
  const IS_VM = /violentmonkey/i.test(HANDLER);
  const IS_TM = /tampermonkey/i.test(HANDLER);
  const XHR = (typeof GM_xmlhttpRequest === 'function')
    ? GM_xmlhttpRequest
    : (typeof GM === 'object' && GM && typeof GM.xmlHttpRequest === 'function' ? GM.xmlHttpRequest : null);

  function gmRequest(opt) {
    return new Promise(function (resolve, reject) {
      if (!XHR) { reject(new Error('当前脚本管理器没有 GM_xmlhttpRequest')); return; }
      let done = false;
      const fin = function (fn, v) { if (!done) { done = true; fn(v); } };
      try {
        XHR({
          method: opt.method || 'GET',
          url: opt.url,
          headers: opt.headers || {},
          data: opt.data,
          timeout: opt.timeout || 20000,
          onload: function (r) { fin(resolve, { status: r.status, text: r.responseText || '' }); },
          onerror: function () { fin(reject, new Error('网络错误')); },
          ontimeout: function () { fin(reject, new Error('请求超时')); },
          onabort: function () { fin(reject, new Error('请求中止')); }
        });
      } catch (e) { fin(reject, e); }
    });
  }

  function gmGet(k, d) {
    try { if (typeof GM_getValue === 'function') return GM_getValue(k, d); } catch (e) {}
    return d;
  }
  function gmSet(k, v) {
    try { if (typeof GM_setValue === 'function') { GM_setValue(k, v); return; } } catch (e) {}
  }
  function addPageStyle(css) {
    if (typeof GM_addStyle === 'function') { try { GM_addStyle(css); return; } catch (e) {} }
    const s = document.createElement('style');
    s.textContent = css;
    (document.head || document.documentElement).appendChild(s);
  }

  /* ============================================================
   * 1. 配置
   * ============================================================ */
  const CFG_KEY = 'pt_cfg_v1';
  const DEFAULTS = {
    engine: 'google',          // google | microsoft | llm
    targetLang: 'zh-Hans',
    displayMode: 'below',      // below（段落下方）| inline（行内追加）| only（仅译文）
    llm: { baseUrl: 'https://api.deepseek.com/v1', key: '', model: 'deepseek-chat' },
    ball: true,
    autoOn: true,              // 自动翻译：页面语言 ≠ 目标语言时自动开始
    autoSites: [],             // 强制自动翻译的站点
    neverSites: []             // 不自动翻译的站点
  };

  const LANGS = {
    'zh-Hans': { name: '简体中文', google: 'zh-CN', ms: 'zh-Hans', llm: '简体中文' },
    'zh-Hant': { name: '繁體中文', google: 'zh-TW', ms: 'zh-Hant', llm: '繁體中文' },
    'en':      { name: 'English', google: 'en',    ms: 'en',  llm: 'English' },
    'ja':      { name: '日本語',   google: 'ja',    ms: 'ja',  llm: '日本語' },
    'ko':      { name: '한국어',   google: 'ko',    ms: 'ko', llm: '한국어' },
    'ru':      { name: 'Русский', google: 'ru',    ms: 'ru',  llm: 'Русский' },
    'fr':      { name: 'Français', google: 'fr',   ms: 'fr', llm: 'Français' },
    'de':      { name: 'Deutsch',  google: 'de',   ms: 'de',  llm: 'Deutsch' },
    'es':      { name: 'Español',  google: 'es',   ms: 'es', llm: 'Español' }
  };

  function loadCfg() {
    const raw = gmGet(CFG_KEY, {}) || {};
    const c = Object.assign({}, DEFAULTS, raw);
    c.llm = Object.assign({}, DEFAULTS.llm, raw.llm || {});
    if (!LANGS[c.targetLang]) c.targetLang = 'zh-Hans';
    if (['below', 'inline', 'only'].indexOf(c.displayMode) < 0) c.displayMode = 'below';
    if (['google', 'microsoft', 'llm'].indexOf(c.engine) < 0) c.engine = 'google';
    if (!Array.isArray(c.autoSites)) c.autoSites = [];
    if (!Array.isArray(c.neverSites)) c.neverSites = [];
    c.autoSites = c.autoSites.map(normHost).filter(Boolean);
    c.neverSites = c.neverSites.map(normHost).filter(Boolean);
    return c;
  }
  function saveCfg() { gmSet(CFG_KEY, cfg); }
  let cfg = loadCfg();

  // 站点名归一化：去协议 / 路径 / 端口 / 前导 www.
  function normHost(v) {
    var s = String(v || '').trim().toLowerCase();
    if (!s) return '';
    s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, '');
    s = s.replace(/[/?#].*$/, '');
    s = s.replace(/:\d+$/, '');
    s = s.replace(/^www\./, '');
    return s;
  }

  // 站点是否命中某个名单（支持子域）
  function siteIn(list, host) {
    if (!list || !list.length) return false;
    host = normHost(host || location.hostname);
    if (!host) return false;
    for (var i = 0; i < list.length; i++) {
      var s = normHost(list[i]);
      if (!s) continue;
      if (host === s || host.slice(-(s.length + 1)) === '.' + s) return true;
    }
    return false;
  }
  function siteMatch(host) { return siteIn(cfg.autoSites, host); }

  // ---------- 页面语言检测 ----------
  const LANG_NAMES = {
    zh: '中文', ja: '日本語', ko: '한국어', ru: 'Русский',
    en: 'English', fr: 'Français', de: 'Deutsch', es: 'Español', th: 'ไทย', ar: 'العربية'
  };

  function langBase(code) {
    return String(code || '').toLowerCase().split(/[-_]/)[0];
  }

  // 返回语言学代码（zh / ja / ko / ru / en / fr / de / es ...），检测不出返回 ''
  function detectDocLang() {
    let langAttr = '';
    try {
      langAttr = String(document.documentElement.lang
        || document.documentElement.getAttribute('xml:lang') || '').toLowerCase().trim();
    } catch (e) {}

    let text = '';
    try {
      text = document.body ? (document.body.innerText || document.body.textContent || '') : '';
    } catch (e) { text = ''; }
    const smp = text.replace(/\s+/g, '').slice(0, 4000);

    let han = 0, kana = 0, hangul = 0, cyr = 0, lat = 0;
    for (let i = 0; i < smp.length; i++) {
      const c = smp.charCodeAt(i);
      if (c >= 0x4e00 && c <= 0x9fff) han++;
      else if (c >= 0x3040 && c <= 0x30ff) kana++;
      else if (c >= 0xac00 && c <= 0xd7af) hangul++;
      else if (c >= 0x0400 && c <= 0x04ff) cyr++;
      else if ((c >= 65 && c <= 90) || (c >= 97 && c <= 122)) lat++;
    }
    const total = han + kana + hangul + cyr + lat;

    let byText = '';
    if (total >= 30) {
      if (kana >= 6 && kana / (kana + han + 1) > 0.05) byText = 'ja';
      else if (hangul / total > 0.25) byText = 'ko';
      else if (han / total > 0.25) byText = 'zh';
      else if (cyr / total > 0.25) byText = 'ru';
      else if (lat / total > 0.25) {
        const b = langBase(langAttr);
        byText = (b && b !== 'zh' && b !== 'ja' && b !== 'ko' && b !== 'ru') ? b : 'en';
      }
    }
    if (byText) return byText;
    return langAttr ? langBase(langAttr) : '';
  }

  // 页面语言和目标语言是否一致（一致就不必自动翻译）
  function pageLangMatchesTarget() {
    const d = detectDocLang();
    if (!d) return false;
    return d === langBase(cfg.targetLang);
  }

  // 是否应该自动开始翻译
  function shouldAutoTranslate() {
    if (!cfg.autoOn) return false;
    const here = normHost(location.hostname);
    if (siteIn(cfg.neverSites, here)) return false;     // 明确排除
    if (siteIn(cfg.autoSites, here)) return true;       // 强制翻译
    const d = detectDocLang();
    if (!d) return false;                               // 检测不出语言，别乱翻
    return d !== langBase(cfg.targetLang);
  }

  /* ============================================================
   * 2. 缓存（FNV-1a 哈希 + 条数上限）
   * ============================================================ */
  const CACHE_KEY = 'pt_cache_v1';
  const CACHE_MAX = 600;
  let cache = gmGet(CACHE_KEY, {});
  if (!cache || typeof cache !== 'object') cache = {};
  let cacheDirty = false;
  let cacheTimer = 0;

  function hashStr(s) {
    let h1 = 0x811c9dc5, h2 = 0x9e3779b1;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
      h2 = Math.imul(h2 + c * (i + 1), 2246822519) >>> 0;
    }
    return h1.toString(36) + h2.toString(36) + s.length.toString(36);
  }
  function ckey(engine, to, text) { return hashStr(engine + '|' + to + '|' + text); }

  function cacheSet(k, v) {
    cache[k] = v;
    cacheDirty = true;
    if (!cacheTimer) cacheTimer = setTimeout(flushCache, 2000);
  }
  function flushCache() {
    cacheTimer = 0;
    if (!cacheDirty) return;
    cacheDirty = false;
    const keys = Object.keys(cache);
    if (keys.length > CACHE_MAX) {
      const drop = keys.length - CACHE_MAX;
      for (let i = 0; i < drop; i++) delete cache[keys[i]];
    }
    gmSet(CACHE_KEY, cache);
  }

  /* ============================================================
   * 3. 翻译引擎
   * ============================================================ */
  function pool(items, limit, worker) {
    const results = new Array(items.length);
    let i = 0, active = 0, failed = false;
    return new Promise(function (resolve, reject) {
      function next() {
        if (failed) return;
        if (i >= items.length && active === 0) { resolve(results); return; }
        while (active < limit && i < items.length) {
          const idx = i++;
          active++;
          Promise.resolve(worker(items[idx], idx)).then(function (v) {
            results[idx] = v; active--; next();
          }).catch(function (e) { failed = true; reject(e); });
        }
      }
      next();
    });
  }

  // ---- Google（免 key，非官方公共接口）----
  function gTranslate(text, to) {
    const tl = LANGS[to].google;
    const url = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&dt=t&dj=1'
      + '&tl=' + encodeURIComponent(tl) + '&q=' + encodeURIComponent(text);
    return gmRequest({ url: url }).then(function (r) {
      if (r.status !== 200) throw new Error('Google ' + r.status);
      const j = JSON.parse(r.text);
      const segs = j.sentences || [];
      let s = '';
      for (let i = 0; i < segs.length; i++) s += (segs[i].trans || '');
      return s.trim();
    });
  }

  // ---- 微软 Edge（免 key，非官方公共接口，支持批量）----
  let msToken = { v: '', exp: 0 };
  function msGetToken() {
    if (msToken.v && Date.now() < msToken.exp) return Promise.resolve(msToken.v);
    return gmRequest({ url: 'https://edge.microsoft.com/translate/auth' }).then(function (r) {
      if (r.status !== 200 || !r.text) throw new Error('微软鉴权失败 ' + r.status);
      msToken = { v: r.text.trim(), exp: Date.now() + 8 * 60 * 1000 };
      return msToken.v;
    });
  }
  function msBatch(texts, to) {
    const groups = chunkByChars(texts, 4000, 20);
    const out = [];
    let chain = Promise.resolve();
    groups.forEach(function (g) {
      chain = chain.then(function () {
        return msGetToken().then(function (tk) {
          return gmRequest({
            method: 'POST',
            url: 'https://api-edge.cognitive.microsofttranslator.com/translate?api-version=3.0&to=' + encodeURIComponent(LANGS[to].ms),
            headers: { 'Authorization': 'Bearer ' + tk, 'Content-Type': 'application/json' },
            data: JSON.stringify(g.map(function (t) { return { Text: t }; }))
          });
        }).then(function (r) {
          if (r.status !== 200) throw new Error('微软 ' + r.status);
          const arr = JSON.parse(r.text);
          for (let i = 0; i < g.length; i++) {
            const x = arr[i];
            out.push(x && x.translations && x.translations[0] ? x.translations[0].text : '');
          }
        });
      });
    });
    return chain.then(function () { return out; });
  }

  // ---- LLM（OpenAI 兼容）----
  function llmTranslate(text, to) {
    const base = String(cfg.llm.baseUrl || '').replace(/\/+$/, '');
    if (!base || !cfg.llm.key) return Promise.reject(new Error('LLM 未配置 Base URL / API Key'));
    const url = /\/chat\/completions$/.test(base) ? base : base + '/chat/completions';
    const sys = 'You are a professional translation engine. Translate the user text into '
      + (LANGS[to] ? LANGS[to].llm : '简体中文')
      + '. Output ONLY the translation, no explanation, no quotes. Preserve numbers, URLs, code and proper nouns. If the text is already in the target language, output it unchanged.';
    return gmRequest({
      method: 'POST',
      url: url,
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.llm.key },
      data: JSON.stringify({
        model: cfg.llm.model || 'deepseek-chat',
        temperature: 0,
        messages: [{ role: 'system', content: sys }, { role: 'user', content: text }]
      }),
      timeout: 30000
    }).then(function (r) {
      if (r.status !== 200) throw new Error('LLM ' + r.status + ' ' + r.text.slice(0, 100));
      const j = JSON.parse(r.text);
      const out = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
      if (!out) throw new Error('LLM 返回为空');
      return String(out).trim();
    });
  }

  function chunkByChars(texts, maxChars, maxItems) {
    const groups = [];
    let cur = [], chars = 0;
    for (let i = 0; i < texts.length; i++) {
      const t = texts[i];
      if (cur.length && (chars + t.length > maxChars || cur.length >= maxItems)) {
        groups.push(cur); cur = []; chars = 0;
      }
      cur.push(t); chars += t.length;
    }
    if (cur.length) groups.push(cur);
    return groups;
  }

  function runEngine(engine, texts, to) {
    if (engine === 'google') return pool(texts, 2, function (t) { return gTranslate(t, to); });
    if (engine === 'microsoft') return msBatch(texts, to);
    if (engine === 'llm') return pool(texts, 2, function (t) { return llmTranslate(t, to); });
    return Promise.reject(new Error('未知引擎 ' + engine));
  }

  // 批量翻译：去重 + 命中缓存
  function translateMany(texts) {
    const engine = cfg.engine, to = cfg.targetLang;
    const out = new Array(texts.length).fill('');
    const uniq = new Map();
    for (let i = 0; i < texts.length; i++) {
      const t = texts[i];
      const key = ckey(engine, to, t);
      if (cache[key] !== undefined) { out[i] = cache[key]; continue; }
      if (!uniq.has(t)) uniq.set(t, []);
      uniq.get(t).push(i);
    }
    if (!uniq.size) return Promise.resolve(out);
    const list = Array.from(uniq.keys());
    return runEngine(engine, list, to).then(function (res) {
      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        const zh = String(res[i] || '').trim();
        if (!zh) continue;
        const idxs = uniq.get(t);
        for (let k = 0; k < idxs.length; k++) out[idxs[k]] = zh;
        if (t.length <= 600) cacheSet(ckey(engine, to, t), zh);
      }
      return out;
    });
  }

  /* ============================================================
   * 4. 页面翻译（IntersectionObserver 懒加载 + MutationObserver 跟随）
   * ============================================================ */
  const BLOCK_TAGS = {
    P: 1, DIV: 1, LI: 1, H1: 1, H2: 1, H3: 1, H4: 1, H5: 1, H6: 1,
    TD: 1, TH: 1, DD: 1, DT: 1, BLOCKQUOTE: 1, FIGCAPTION: 1, SECTION: 1,
    ARTICLE: 1, CAPTION: 1, SUMMARY: 1, LEGEND: 1, ADDRESS: 1, ASIDE: 1,
    HEADER: 1, FOOTER: 1, NAV: 1, MAIN: 1, UL: 1, OL: 1, DL: 1, TABLE: 1,
    FORM: 1, FIELDSET: 1, DETAILS: 1, DIALOG: 1, CENTER: 1
  };
  const INLINE_ONLY = { TD: 1, TH: 1, LI: 1, DT: 1, DD: 1, LABEL: 1, BUTTON: 1, OPTION: 1, SUMMARY: 1, LEGEND: 1 };
  const BLOCK_CHILD_SEL = 'p,div,li,h1,h2,h3,h4,h5,h6,td,th,ul,ol,dl,table,section,article,blockquote,pre,form,nav,header,footer,main,aside,figure,details,hgroup,menu';
  const EXCLUDE_SEL = 'script,style,noscript,textarea,option,code,pre,kbd,samp,svg,math,canvas,iframe,'
    + '[translate="no"],[contenteditable=""],[contenteditable="true"],.pt-trans,.pt-orig,.pt-skip,.pt-ignore';
  const NEED_TRANS_RE = /[A-Za-z\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF\u0590-\u06FF\u0900-\u097F\u0E00-\u0E7F\u1E00-\u1EFF\u3040-\u30FF\uAC00-\uD7AF]/;

  const state = {
    running: false,
    io: null,
    mo: null,
    queue: [],
    flushTimer: 0,
    pending: new WeakSet(),
    scanRoots: new Set(),
    scanTimer: 0,
    inflight: 0,
    autoDone: false
  };

  function normalize(s) {
    return String(s || '').replace(/\s+/g, ' ').trim();
  }

  function skipText(t) {
    if (!t) return true;
    if (!/\p{L}/u.test(t)) return true;
    if (cfg.targetLang === 'zh-Hans' || cfg.targetLang === 'zh-Hant') {
      if (!NEED_TRANS_RE.test(t)) return true;   // 本来就是中文，跳过
    }
    if (t.length < 2) return true;
    return false;
  }

  function isExcluded(el) {
    if (!el || !el.closest) return true;
    if (el.isContentEditable) return true;
    if (el.closest('.pt-hide')) return true;
    try { if (el.closest(EXCLUDE_SEL)) return true; } catch (e) { return true; }
    return false;
  }

  function nearestBlock(el) {
    let n = el;
    while (n && n !== document.body) {
      if (BLOCK_TAGS[n.tagName]) return n;
      n = n.parentElement;
    }
    return null;
  }

  function hasBlockChild(block) {
    try { return !!block.querySelector(BLOCK_CHILD_SEL); } catch (e) { return true; }
  }

  function collect(root) {
    if (!root || root.nodeType !== 1) return;
    if (!root.isConnected) return;
    if (isExcluded(root)) {
      // 根自身被排除，但内部可能有可翻译内容（如 body）
      if (root === document.body) { /* 继续 */ } else return;
    }
    let walker;
    try {
      walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    } catch (e) { return; }

    const tasks = [];
    let n, count = 0;
    while ((n = walker.nextNode())) {
      if (++count > 20000) break;
      if (state.pending.has(n)) continue;
      const el = n.parentElement;
      if (!el) continue;
      if (isExcluded(el)) continue;
      const text = normalize(n.nodeValue);
      if (skipText(text)) continue;

      let block = nearestBlock(el);
      if (block && block.hasAttribute('data-pt-done')) continue;
      let blockMode = false;
      let useText = text;

      if (block && cfg.displayMode !== 'inline'
        && !INLINE_ONLY[block.tagName]
        && !block.hasAttribute('data-pt-done')
        && !hasBlockChild(block)) {
        const bt = normalize(block.textContent);
        const shortOk = /^(P|H[1-6]|BLOCKQUOTE|FIGCAPTION)$/.test(block.tagName) && bt.length >= 2;
        if (bt.length <= 900 && (bt.length >= 25 || shortOk)) {
          blockMode = true;
          useText = bt;
          block.setAttribute('data-pt-done', '1');
        }
      }

      state.pending.add(n);
      const task = {
        node: n,
        block: blockMode ? block : null,
        blockMode: blockMode,
        text: useText,
        target: blockMode ? block : el
      };
      tasks.push(task);
      if (blockMode) {
        // 同块内的其他文本节点一并跳过
        const inner = document.createTreeWalker(block, NodeFilter.SHOW_TEXT, null);
        let m;
        while ((m = inner.nextNode())) state.pending.add(m);
      }
    }

    if (!tasks.length) return;

    if (!state.io) {
      state.io = new IntersectionObserver(onIntersect, { rootMargin: '400px 0px', threshold: 0 });
    }
    for (let i = 0; i < tasks.length; i++) {
      const t = tasks[i];
      t.target.__ptTasks = t.target.__ptTasks || [];
      t.target.__ptTasks.push(t);
      state.io.observe(t.target);
    }
  }

  function onIntersect(entries) {
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      if (!e.isIntersecting) continue;
      const list = e.target.__ptTasks;
      if (list) {
        for (let k = 0; k < list.length; k++) state.queue.push(list[k]);
        e.target.__ptTasks = null;
      }
      try { state.io.unobserve(e.target); } catch (err) {}
    }
    if (state.queue.length) scheduleFlush(120);
  }

  function scheduleFlush(delay) {
    if (state.flushTimer) return;
    state.flushTimer = setTimeout(flushQueue, delay || 120);
  }

  function flushQueue() {
    state.flushTimer = 0;
    if (!state.running || !state.queue.length) return;
    const batch = state.queue.splice(0, 40).filter(function (t) {
      return t.blockMode ? !!(t.block && t.block.isConnected) : t.node.isConnected;
    });
    if (!batch.length) { if (state.queue.length) scheduleFlush(60); return; }
    const texts = batch.map(function (t) { return t.text; });
    translateMany(texts).then(function (res) {
      for (let i = 0; i < batch.length; i++) {
        if (res[i]) applyTranslation(batch[i], res[i]);
      }
      if (state.queue.length) scheduleFlush(60);
    }).catch(function (e) {
      toast('翻译失败：' + (e && e.message ? e.message : e));
    });
  }

  // 把原块的排版量抄到译文元素上（only 模式下译文承担原文的角色）
  function copyTypography(src, dst) {
    let cs = null;
    try { cs = getComputedStyle(src); } catch (e) { return; }
    if (!cs) return;
    const set = function (k, v) {
      if (v) try { dst.style.setProperty(k, v, 'important'); } catch (e) {}
    };
    set('font-size', cs.fontSize);
    set('line-height', cs.lineHeight);
    set('font-family', cs.fontFamily);
    set('font-weight', cs.fontWeight);
    set('letter-spacing', cs.letterSpacing);
    set('text-align', cs.textAlign);
    set('margin-top', cs.marginTop);
    set('margin-bottom', cs.marginBottom);
  }

  function applyTranslation(task, zh) {
    const clean = normalize(zh);
    if (!clean) return;
    if (normalize(task.text).toLowerCase() === clean.toLowerCase()) return;
    const only = cfg.displayMode === 'only';

    // ---- 块模式：整段翻译，译文自成一块 ----
    if (task.blockMode && task.block && task.block.isConnected) {
      const block = task.block;
      let pdisp = '';
      try { pdisp = getComputedStyle(block.parentElement).display; } catch (e) {}
      if (!/flex|grid/i.test(pdisp)) {
        const nx = block.nextElementSibling;
        if (nx && nx.classList && nx.classList.contains('pt-trans') && normalize(nx.textContent) === clean) {
          if (only) block.classList.add('pt-hide');
          return;                                   // 已有同样译文，不重复插入
        }
        const tag = /^H[1-6]$/.test(block.tagName) ? block.tagName : 'DIV';
        const el = document.createElement(tag);
        el.className = 'pt-trans pt-block';
        el.setAttribute('translate', 'no');
        el.textContent = clean;
        if (only) copyTypography(block, el);   // 仅译文：译文就是正文，沿用原块字号 / 行高 / 段间距
        block.insertAdjacentElement('afterend', el);
        if (only) block.classList.add('pt-hide');
        return;
      }
    }

    // ---- 行内模式：文本节点后追加译文 ----
    const node = task.node;
    if (!node || !node.isConnected || !node.parentNode) return;

    let nx = node.nextSibling;
    if (nx && nx.nodeType === 1 && nx.classList && nx.classList.contains('pt-trans') && normalize(nx.textContent) === clean) {
      return;                                       // 已翻译过
    }

    let host = node;
    if (only) {
      // 原文包一层，方便隐藏，译文顶替原位置
      if (!node.__ptWrap || !node.__ptWrap.isConnected) {
        const w = document.createElement('span');
        w.className = 'pt-orig';
        node.parentNode.insertBefore(w, node);
        w.appendChild(node);
        node.__ptWrap = w;
      }
      host = node.__ptWrap;
    }

    const sp = document.createElement('span');
    sp.className = 'pt-trans pt-inline';
    sp.setAttribute('translate', 'no');
    sp.textContent = clean;
    host.parentNode.insertBefore(sp, host.nextSibling);
  }

  function startPageTranslate() {
    if (state.running) return;
    state.running = true;
    state.pending = new WeakSet();
    state.queue.length = 0;
    document.documentElement.classList.toggle('pt-mode-only', cfg.displayMode === 'only');
    collect(document.body);
    observeMutations();
    updateBall();
    toast('开始翻译本页');
  }

  function stopPageTranslate() {
    state.running = false;
    if (state.io) { try { state.io.disconnect(); } catch (e) {} state.io = null; }
    if (state.mo) { try { state.mo.disconnect(); } catch (e) {} state.mo = null; }
    if (state.flushTimer) { clearTimeout(state.flushTimer); state.flushTimer = 0; }
    state.queue.length = 0;
    state.pending = new WeakSet();
    state.scanRoots.clear();
    const trans = document.querySelectorAll('.pt-trans');
    for (let i = 0; i < trans.length; i++) trans[i].remove();
    const done = document.querySelectorAll('[data-pt-done]');
    for (let i = 0; i < done.length; i++) done[i].removeAttribute('data-pt-done');
    const hidden = document.querySelectorAll('.pt-hide');
    for (let i = 0; i < hidden.length; i++) hidden[i].classList.remove('pt-hide');
    const wraps = document.querySelectorAll('.pt-orig');
    for (let i = 0; i < wraps.length; i++) {
      const w = wraps[i], p = w.parentNode;
      if (!p) continue;
      while (w.firstChild) p.insertBefore(w.firstChild, w);
      p.removeChild(w);
    }
    document.documentElement.classList.remove('pt-mode-only');
    updateBall();
  }

  function observeMutations() {
    if (state.mo) return;
    state.mo = new MutationObserver(function (muts) {
      if (!state.running) return;
      for (let i = 0; i < muts.length; i++) {
        const m = muts[i];
        if (m.type === 'childList') {
          for (let k = 0; k < m.addedNodes.length; k++) {
            const node = m.addedNodes[k];
            if (node.nodeType === 1) {
              if (node.classList && node.classList.contains('pt-trans')) continue;
              queueScan(node);
            } else if (node.nodeType === 3 && node.parentElement) {
              queueScan(node.parentElement);
            }
          }
        } else if (m.type === 'characterData' && m.target.parentElement) {
          queueScan(m.target.parentElement);
        }
      }
    });
    state.mo.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  function queueScan(root) {
    if (!root || root.nodeType !== 1) return;
    state.scanRoots.add(root);
    if (state.scanTimer) return;
    state.scanTimer = setTimeout(function () {
      state.scanTimer = 0;
      if (!state.running) { state.scanRoots.clear(); return; }
      const roots = Array.from(state.scanRoots);
      state.scanRoots.clear();
      for (let i = 0; i < roots.length; i++) {
        if (roots[i].isConnected) collect(roots[i]);
      }
    }, 160);
  }

  /* ============================================================
   * 5. 页面内译文样式
   * ============================================================ */
  addPageStyle([
    /* 段落下方译文块：左侧细强调线 + 略微收窄的字号，保持行距与原文一致 */
    '.pt-block{display:block!important;margin:2px 0 14px!important;padding:0 0 0 11px!important;',
    'border-left:3px solid rgba(74,144,255,.55)!important;border-radius:2px!important;',
    'color:inherit!important;opacity:.94!important;font-size:.96em!important;line-height:1.68!important;',
    'text-align:inherit!important;text-indent:0!important;white-space:normal!important;',
    'font-family:inherit!important;letter-spacing:inherit!important;word-break:break-word!important;}',
    /* 行内/短文本：译文另起一行，弱化颜色，不再用虚线下划线 */
    '.pt-inline{display:block!important;margin:3px 0 0!important;padding:0!important;',
    'color:inherit!important;opacity:.76!important;font-size:.88em!important;line-height:1.5!important;',
    'font-weight:inherit!important;text-decoration:none!important;white-space:normal!important;',
    'word-break:break-word!important;}',
    '.pt-hide{display:none!important;}',
    'html.pt-mode-only .pt-orig{display:none!important;}',
    /* 仅译文：隐藏原文，译文顶替原样式 */
    'html.pt-mode-only .pt-block{margin:0 0 1em!important;padding:0!important;border-left:none!important;',
    'opacity:1!important;font-size:1em!important;line-height:inherit!important;}',
    'html.pt-mode-only .pt-inline{display:inline!important;margin:0!important;opacity:1!important;',
    'font-size:inherit!important;line-height:inherit!important;text-decoration:inherit!important;}'
  ].join(''));

  /* ============================================================
   * 6. UI（Shadow DOM 隔离）
   * ============================================================ */
  const UI_CSS = `
  :host{all:initial;}
  *{box-sizing:border-box;-webkit-tap-highlight-color:transparent;}
  .ball{position:fixed;width:40px;height:40px;border-radius:50%;background:rgba(28,34,46,.82);
    color:#fff;display:flex;align-items:center;justify-content:center;font:600 14px/1 -apple-system,
    "Noto Sans SC",system-ui,sans-serif;box-shadow:0 2px 10px rgba(0,0,0,.35);
    border:1px solid rgba(255,255,255,.18);touch-action:none;user-select:none;cursor:pointer;opacity:.92;}
  .ball.on{background:#2d7ff9;}
  .ball:active{transform:scale(.94);}
  .panel{position:fixed;background:#15181d;color:#e9edf2;border-radius:16px;padding:0;
    box-shadow:0 8px 28px rgba(0,0,0,.5);font:13px/1.5 -apple-system,"Noto Sans SC",system-ui,sans-serif;
    max-height:80vh;overflow:hidden;display:none;border:1px solid rgba(255,255,255,.08);}
  .phead{display:flex;align-items:center;gap:10px;padding:13px 14px 10px;}
  .logo{width:34px;height:34px;border-radius:10px;background:linear-gradient(135deg,#2d7ff9,#37b0f5);
    display:flex;align-items:center;justify-content:center;font:700 15px/1 -apple-system,system-ui,sans-serif;
    color:#fff;flex:0 0 auto;}
  .ptitle{font-size:15px;font-weight:600;line-height:1.3;}
  .pver{font-size:11px;color:#6b7684;line-height:1.3;}
  .x{margin-left:auto;cursor:pointer;padding:6px;color:#8b949e;font-size:16px;}
  .x:active{color:#fff;}
  .pg{display:none;padding:0 15px 16px;overflow:auto;max-height:calc(80vh - 58px);}
  .pg.on{display:block;}
  .searchbox{display:flex;align-items:center;gap:8px;background:#1c2129;border:1px solid #2a3038;
    border-radius:12px;padding:9px 12px;margin-bottom:12px;}
  .searchbox input{flex:1;min-width:0;background:none;border:none;padding:0;font:13px/1.3 inherit;
    color:#e9edf2;outline:none;}
  .sico{color:#7b8794;font-size:15px;}
  .gtitle{font-size:12px;color:#7b8794;margin:15px 0 5px;letter-spacing:.02em;}
  .item{display:flex;align-items:center;gap:10px;padding:11px 12px;border-radius:12px;cursor:pointer;
    margin:0 -4px;}
  .item:hover,.item:active{background:#1c2129;}
  .ico{width:20px;text-align:center;color:#8fa3bf;font-size:14px;flex:0 0 auto;}
  .itxt{flex:1;font-size:13.5px;}
  .ival{font-size:12px;color:#6b7684;max-width:48%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
  .chev{color:#4a5563;font-size:15px;}
  .back{display:flex;align-items:center;gap:6px;padding:6px 0 10px;color:#4d9bff;cursor:pointer;
    font-size:13px;}
  .back:active{opacity:.7;}
  .kvt{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:9px 2px;
    border-bottom:1px solid #1e242c;font-size:13px;color:#9aa4b2;}
  .kvt b{font-weight:500;color:#c9d3df;text-align:right;}
  .row{display:flex;align-items:center;gap:8px;margin:7px 0;}
  .row label{flex:0 0 74px;color:#9aa4b2;font-size:12px;}
  select,input{flex:1;min-width:0;background:#0e1116;color:#e9edf2;border:1px solid #2a3038;
    border-radius:8px;padding:7px 8px;font:13px/1.2 inherit;outline:none;}
  select:focus,input:focus,textarea:focus{border-color:#2d7ff9;}
  textarea{flex:1;min-width:0;background:#0e1116;color:#e9edf2;border:1px solid #2a3038;
    border-radius:8px;padding:7px 8px;font:12px/1.6 inherit;outline:none;resize:vertical;
    font-family:inherit;}
  .sw{flex:1;padding:10px 10px;border-radius:10px;border:1px solid #2a3038;background:#1c2129;
    text-align:center;cursor:pointer;font-size:13px;}
  .sw.on{background:#16281a;border-color:#2e5b3a;color:#7fe0a0;}
  button{font:13px/1 inherit;border-radius:9px;padding:11px 12px;border:1px solid #2a3038;
    background:#1c2129;color:#e9edf2;cursor:pointer;}
  button:active{opacity:.8;}
  .big{flex:1;background:#2d7ff9;border-color:#2d7ff9;font-weight:600;}
  .big.stop{background:#3a2020;border-color:#7a3030;color:#ffb4b4;}
  .ghost{flex:0 0 auto;color:#c8d0da;}
  .small{font-size:12px;color:#8b949e;justify-content:space-between;}
  .link{color:#4d9bff;cursor:pointer;}
  .tip{margin-top:10px;font-size:11.5px;line-height:1.6;color:#6b7684;}
  .toast{position:fixed;left:50%;transform:translateX(-50%);background:rgba(20,24,30,.94);color:#fff;
    padding:8px 14px;border-radius:20px;font:13px/1.2 -apple-system,system-ui,sans-serif;display:none;
    max-width:86vw;text-align:center;border:1px solid rgba(255,255,255,.1);}
  .selbtn{position:fixed;display:none;background:#2d7ff9;color:#fff;border-radius:20px;
    padding:9px 13px;font:600 13px/1 -apple-system,system-ui,sans-serif;box-shadow:0 3px 12px rgba(0,0,0,.4);
    cursor:pointer;white-space:nowrap;border:1px solid rgba(255,255,255,.2);}
  .bubble{position:fixed;display:none;background:#15181d;color:#e9edf2;border-radius:12px;
    box-shadow:0 8px 28px rgba(0,0,0,.5);border:1px solid rgba(255,255,255,.08);
    font:14px/1.65 -apple-system,"Noto Sans SC",system-ui,sans-serif;overflow:hidden;}
  .bub-hd{display:flex;justify-content:space-between;align-items:center;padding:7px 10px;
    font-size:12px;color:#7b8794;border-bottom:1px solid #232830;}
  .bub-body{padding:10px 12px;max-height:44vh;overflow:auto;white-space:pre-wrap;word-break:break-word;}
  `;

  const UI_HTML = `
  <div class="ball" id="ball">译</div>
  <div class="panel" id="panel">
    <div class="phead">
      <span class="logo">译</span>
      <div style="flex:1;min-width:0">
        <div class="ptitle">网页翻译</div>
        <div class="pver" id="pver">v1.3.0</div>
      </div>
      <span class="x" id="close">✕</span>
    </div>

    <div class="pg on" id="pg-home">
      <div class="searchbox"><span class="sico">⌕</span><input id="search" placeholder="在设置中搜索" autocomplete="off"></div>
      <div class="row">
        <button class="big" id="toggle">翻译本页</button>
        <button class="ghost" id="clear">还原</button>
      </div>
      <div class="gtitle">通用</div>
      <div class="item" data-go="overview" data-kw="概览 状态 页面语言 目标语言 引擎 缓存">
        <span class="ico">◉</span><span class="itxt">概览</span>
        <span class="ival" id="v-overview"></span><span class="chev">›</span>
      </div>
      <div class="item" data-go="display" data-kw="译文显示 外观 样式 段落下方 行内追加 仅译文 隐藏原文">
        <span class="ico">◐</span><span class="itxt">译文显示</span>
        <span class="ival" id="v-display"></span><span class="chev">›</span>
      </div>
      <div class="item" data-go="auto" data-kw="自动翻译 语言检测 站点例外 名单 强制 排除">
        <span class="ico">⟳</span><span class="itxt">自动翻译</span>
        <span class="ival" id="v-auto"></span><span class="chev">›</span>
      </div>
      <div class="gtitle">服务与接口</div>
      <div class="item" data-go="service" data-kw="服务配置 引擎 google 微软 llm 目标语言 api key base url model">
        <span class="ico">{ }</span><span class="itxt">服务配置</span>
        <span class="ival" id="v-service"></span><span class="chev">›</span>
      </div>
      <div class="item" data-go="data" data-kw="缓存 清空 悬浮球 数据">
        <span class="ico">⛁</span><span class="itxt">缓存与数据</span>
        <span class="ival" id="v-data"></span><span class="chev">›</span>
      </div>
    </div>

    <div class="pg" id="pg-overview">
      <div class="back" data-back="home">‹ 概览</div>
      <div class="kvt"><span>翻译状态</span><b id="ov-state">未翻译</b></div>
      <div class="kvt"><span>页面语言</span><b id="ov-lang">—</b></div>
      <div class="kvt"><span>目标语言</span><b id="ov-target">简体中文</b></div>
      <div class="kvt"><span>翻译引擎</span><b id="ov-engine">Google</b></div>
      <div class="kvt"><span>译文显示</span><b id="ov-mode">段落下方</b></div>
      <div class="kvt"><span>已译段落</span><b id="ov-count">0</b></div>
      <div class="row" style="margin-top:14px">
        <button class="big" id="toggle2">翻译本页</button>
        <button class="ghost" id="clear2">还原</button>
      </div>
    </div>

    <div class="pg" id="pg-display">
      <div class="back" data-back="home">‹ 译文显示</div>
      <div class="row"><label>显示方式</label>
        <select id="mode">
          <option value="below">段落下方</option>
          <option value="inline">行内追加</option>
          <option value="only">仅译文（隐藏原文）</option>
        </select>
      </div>
      <div class="tip">段落下方：整段译文跟在原文后面，左侧细竖线标记。<br>行内追加：译文另起一行弱化显示，适合目录与短标签。<br>仅译文：隐藏原文，译文顶替原位置并沿用原文的字号与行距。</div>
    </div>

    <div class="pg" id="pg-auto">
      <div class="back" data-back="home">‹ 自动翻译</div>
      <div class="row"><span class="sw" id="autoSw">自动翻译：开启</span></div>
      <div class="tip">打开页面时自动检测页面语言，与目标语言不同就自动开始翻译，不用点悬浮球；已经是目标语言的页面不会触发。</div>
      <div class="gtitle">站点例外</div>
      <div class="row">
        <textarea id="autoList" rows="4" placeholder="每行一个站点，! 开头表示不自动翻译"></textarea>
      </div>
      <div class="row small">
        <span id="siteState">名单 0 个</span>
        <span class="link" id="siteSave">保存</span>
        <span class="link" id="siteExport">导出</span>
        <span class="link" id="siteImport">导入</span>
      </div>
      <div class="row"><button class="ghost" id="siteToggle" style="flex:1">加入本站（强制自动翻译）</button></div>
    </div>

    <div class="pg" id="pg-service">
      <div class="back" data-back="home">‹ 服务配置</div>
      <div class="row"><label>引擎</label>
        <select id="engine">
          <option value="google">Google（免配置）</option>
          <option value="microsoft">微软 Edge（免配置）</option>
          <option value="llm">LLM（自填）</option>
        </select>
      </div>
      <div class="row"><label>目标语言</label><select id="lang"></select></div>
      <div class="gtitle">LLM（OpenAI 兼容）</div>
      <div class="row"><label>Base URL</label><input id="llmBase" placeholder="https://api.deepseek.com/v1"></div>
      <div class="row"><label>API Key</label><input id="llmKey" type="password" placeholder="sk-..."></div>
      <div class="row"><label>Model</label><input id="llmModel" placeholder="deepseek-chat"></div>
      <div class="tip">Google / 微软走免密钥公共接口，可能因网络或官方调整失效；LLM 需自填密钥，密钥只存在本机 GM 存储里，不会上传。</div>
    </div>

    <div class="pg" id="pg-data">
      <div class="back" data-back="home">‹ 缓存与数据</div>
      <div class="kvt"><span>缓存条数</span><b id="cacheInfo">0 条</b></div>
      <div class="row" style="margin-top:12px"><button class="ghost" id="clearCache" style="flex:1">清空缓存</button></div>
      <div class="row"><button class="ghost" id="hideBall" style="flex:1">隐藏悬浮球</button></div>
      <div class="tip">悬浮球隐藏后可从脚本管理器的脚本菜单里选「翻译设置」重新打开面板。</div>
    </div>
  </div>
  <div class="selbtn" id="selBtn">翻译</div>
  <div class="bubble" id="bubble">
    <div class="bub-hd"><span id="bubTitle">译文</span><span class="x" id="bubClose">✕</span></div>
    <div class="bub-body" id="bubBody"></div>
  </div>
  <div class="toast" id="toast"></div>
  `;

  let host, shadow, elBall, elPanel, elToast, elSelBtn, elBubble, elBubBody, elBubTitle;

  function buildUI() {
    if (host) return;
    host = document.createElement('div');
    host.id = 'pt-host';
    host.style.cssText = 'all:initial;position:fixed;top:0;left:0;z-index:2147483647;';
    (document.body || document.documentElement).appendChild(host);
    shadow = host.attachShadow({ mode: 'open' });
    const st = document.createElement('style');
    st.textContent = UI_CSS;
    shadow.appendChild(st);
    const wrap = document.createElement('div');
    wrap.innerHTML = UI_HTML;
    while (wrap.firstChild) shadow.appendChild(wrap.firstChild);

    elBall = shadow.getElementById('ball');
    elPanel = shadow.getElementById('panel');
    elToast = shadow.getElementById('toast');
    elSelBtn = shadow.getElementById('selBtn');
    elBubble = shadow.getElementById('bubble');
    elBubBody = shadow.getElementById('bubBody');
    elBubTitle = shadow.getElementById('bubTitle');

    const langSel = shadow.getElementById('lang');
    Object.keys(LANGS).forEach(function (k) {
      const o = document.createElement('option');
      o.value = k; o.textContent = LANGS[k].name;
      langSel.appendChild(o);
    });

    const ver = (typeof GM_info !== 'undefined' && GM_info && GM_info.script && GM_info.script.version) || '';
    if (ver) {
      const pv = shadow.getElementById('pver');
      if (pv) pv.textContent = 'v' + ver;
    }

    elBall.style.display = cfg.ball ? 'flex' : 'none';
    bindUI();
    placeBall();
    updateBall();
  }

  function vp() {
    const v = window.visualViewport;
    if (v) return { x: v.offsetLeft, y: v.offsetTop, w: v.width, h: v.height };
    return { x: 0, y: 0, w: window.innerWidth, h: window.innerHeight };
  }

  function placeBall() {
    if (!elBall) return;
    const p = vp();
    elBall.style.left = Math.max(p.x + 4, p.x + p.w - 50) + 'px';
    elBall.style.top = (p.y + p.h - 150) + 'px';
  }

  function toast(msg) {
    if (!elToast) return;
    elToast.textContent = msg;
    const p = vp();
    elToast.style.display = 'block';
    elToast.style.left = (p.x + p.w / 2) + 'px';
    elToast.style.top = (p.y + p.h - 90) + 'px';
    elToast.style.transform = 'translateX(-50%)';
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { elToast.style.display = 'none'; }, 2200);
  }

  function updateBall() {
    if (!elBall) return;
    elBall.classList.toggle('on', state.running);
    if (shadow) {
      ['toggle', 'toggle2'].forEach(function (id) {
        const b = shadow.getElementById(id);
        if (!b) return;
        b.textContent = state.running ? '停止翻译' : '翻译本页';
        b.classList.toggle('stop', state.running);
      });
    }
  }

  function openPanel() {
    if (!host) buildUI();
    elPanel.style.display = 'block';
    const p = vp();
    const w = Math.min(420, p.w - 16);
    elPanel.style.width = w + 'px';
    elPanel.style.left = (p.x + (p.w - w) / 2) + 'px';
    elPanel.style.top = (p.y + Math.max(8, p.h * 0.12)) + 'px';
    elPanel.style.bottom = 'auto';
    syncPanel();
  }
  function closePanel() { if (elPanel) elPanel.style.display = 'none'; }

  const MODE_NAMES = { below: '段落下方', inline: '行内追加', only: '仅译文' };
  const ENGINE_NAMES = { google: 'Google', microsoft: '微软 Edge', llm: 'LLM' };

  // 设置面板内页面切换（home / overview / display / auto / service / data）
  function showPage(name) {
    if (!shadow) return;
    const pages = shadow.querySelectorAll('.pg');
    for (let i = 0; i < pages.length; i++) {
      pages[i].classList.toggle('on', pages[i].id === 'pg-' + name);
    }
    if (name !== 'home') syncPanel();
  }

  function syncPanel() {
    if (!elPanel) return;
    const $ = function (id) { return shadow.getElementById(id); };
    const langName = LANGS[cfg.targetLang].name;
    const modeName = MODE_NAMES[cfg.displayMode] || cfg.displayMode;
    const engName = ENGINE_NAMES[cfg.engine] || cfg.engine;

    $('engine').value = cfg.engine;
    $('lang').value = cfg.targetLang;
    $('mode').value = cfg.displayMode;
    $('llmBase').value = cfg.llm.baseUrl;
    $('llmKey').value = cfg.llm.key;
    $('llmModel').value = cfg.llm.model;

    // 主列表摘要
    const here = normHost(location.hostname);
    const forced = siteIn(cfg.autoSites, here);
    const blocked = siteIn(cfg.neverSites, here);
    $('v-overview').textContent = state.running ? '翻译中' : '未翻译';
    $('v-display').textContent = modeName;
    $('v-auto').textContent = !cfg.autoOn ? '已关闭'
      : (blocked ? '本站已排除' : (forced ? '本站强制' : '按语言检测'));
    $('v-service').textContent = engName + ' · ' + langName;
    $('v-data').textContent = '缓存 ' + Object.keys(cache).length + ' 条';

    // 概览页
    const dl = detectDocLang();
    $('ov-state').textContent = state.running ? '翻译中' : '未翻译';
    $('ov-lang').textContent = dl ? (LANG_NAMES[dl] || dl.toUpperCase()) : '未识别';
    $('ov-target').textContent = langName;
    $('ov-engine').textContent = engName;
    $('ov-mode').textContent = modeName;
    $('ov-count').textContent = String(document.querySelectorAll('.pt-trans').length);

    // 自动翻译页
    const sw = $('autoSw');
    sw.textContent = '自动翻译：' + (cfg.autoOn ? '开启' : '关闭');
    sw.classList.toggle('on', !!cfg.autoOn);
    $('autoList').value = siteText();
    $('siteToggle').textContent = forced ? '移出本站（取消强制）' : '加入本站（强制自动翻译）';
    $('siteState').textContent = '强制 ' + cfg.autoSites.length + ' 个 · 排除 ' + cfg.neverSites.length + ' 个'
      + (blocked ? ' · 本站已排除' : (forced ? ' · 本站已强制' : ''));

    // 数据页
    $('cacheInfo').textContent = Object.keys(cache).length + ' 条';
  }

  // 名单解析 / 保存 / 导入导出（! 前缀 = 不自动翻译）
  function parseSiteText(text) {
    const always = [], never = [];
    String(text || '').split(/[\s,，;；]+/).forEach(function (raw) {
      if (!raw) return;
      let v = raw, neg = false;
      if (v.charAt(0) === '!' || v.charAt(0) === '！') { neg = true; v = v.slice(1); }
      const h = normHost(v);
      if (!h) return;
      if (neg) { if (never.indexOf(h) < 0) never.push(h); }
      else if (always.indexOf(h) < 0) always.push(h);
    });
    // 同一站点同时出现时，排除优先
    for (let i = always.length - 1; i >= 0; i--) {
      if (never.indexOf(always[i]) >= 0) always.splice(i, 1);
    }
    return { always: always, never: never };
  }

  function siteText() {
    return cfg.autoSites.concat(cfg.neverSites.map(function (h) { return '!' + h; })).join('\n');
  }

  function applySiteList(parsed, quiet) {
    cfg.autoSites = parsed.always || [];
    cfg.neverSites = parsed.never || [];
    saveCfg();
    syncPanel();
    if (!quiet) toast('站点例外已保存');
  }

  function exportSiteList() {
    const payload = {
      format: 'page-translate-auto-sites',
      version: 2,
      autoOn: !!cfg.autoOn,
      sites: cfg.autoSites,
      never: cfg.neverSites
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'page-translate-auto-sites.json';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      try { a.remove(); URL.revokeObjectURL(url); } catch (e) {}
    }, 3000);
    toast('已导出（强制 ' + cfg.autoSites.length + ' · 排除 ' + cfg.neverSites.length + '）');
  }

  function importSiteList() {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.json,application/json,text/plain';
    inp.style.display = 'none';
    inp.addEventListener('change', function () {
      const f = inp.files && inp.files[0];
      if (!f) { inp.remove(); return; }
      const fr = new FileReader();
      fr.onload = function () {
        let parsed = { always: [], never: [] };
        let autoOn = null;
        try {
          const j = JSON.parse(String(fr.result));
          if (Array.isArray(j)) parsed = parseSiteText(j.join('\n'));
          else if (j && Array.isArray(j.sites)) {
            parsed = parseSiteText(j.sites.join('\n'));
            if (Array.isArray(j.never)) {
              parsed.never = j.never.map(normHost).filter(Boolean);
              parsed.always = parsed.always.filter(function (h) { return parsed.never.indexOf(h) < 0; });
            }
            autoOn = j.autoOn;
          } else parsed = parseSiteText(String(fr.result));
        } catch (e) {
          parsed = parseSiteText(String(fr.result));
        }
        if (autoOn !== null && autoOn !== undefined) cfg.autoOn = !!autoOn;
        applySiteList(parsed, true);
        toast('已导入（强制 ' + parsed.always.length + ' · 排除 ' + parsed.never.length + '）');
      };
      fr.onerror = function () { toast('读取文件失败'); };
      fr.readAsText(f);
      inp.remove();
    });
    document.body.appendChild(inp);
    inp.click();
  }

  function bindUI() {
    const $ = function (id) { return shadow.getElementById(id); };

    // 悬浮球：单击切换翻译，长按打开面板
    let pressTimer = 0, longPressed = false;
    elBall.addEventListener('pointerdown', function (e) {
      longPressed = false;
      pressTimer = setTimeout(function () { longPressed = true; openPanel(); }, 550);
    });
    elBall.addEventListener('pointerup', function (e) {
      clearTimeout(pressTimer);
      if (longPressed) return;
      if (state.running) stopPageTranslate(); else startPageTranslate();
    });
    elBall.addEventListener('pointercancel', function () { clearTimeout(pressTimer); });

    $('close').addEventListener('click', closePanel);
    ['toggle', 'toggle2'].forEach(function (id) {
      const b = $(id);
      if (b) b.addEventListener('click', function () {
        if (state.running) stopPageTranslate(); else startPageTranslate();
        syncPanel();
      });
    });
    ['clear', 'clear2'].forEach(function (id) {
      const b = $(id);
      if (b) b.addEventListener('click', function () { stopPageTranslate(); syncPanel(); });
    });

    // 列表项 → 二级页；返回箭头 → 主页
    shadow.querySelectorAll('#pg-home .item').forEach(function (it) {
      it.addEventListener('click', function () { showPage(it.getAttribute('data-go')); });
    });
    shadow.querySelectorAll('.back').forEach(function (b) {
      b.addEventListener('click', function () { showPage(b.getAttribute('data-back') || 'home'); });
    });

    // 搜索过滤
    $('search').addEventListener('input', function () {
      const q = this.value.trim().toLowerCase();
      const items = shadow.querySelectorAll('#pg-home .item');
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const hay = ((it.getAttribute('data-kw') || '') + ' ' + it.textContent).toLowerCase();
        it.style.display = (!q || hay.indexOf(q) >= 0) ? '' : 'none';
      }
      const gtitles = shadow.querySelectorAll('#pg-home .gtitle');
      for (let i = 0; i < gtitles.length; i++) {
        const g = gtitles[i];
        let n = g.nextElementSibling, any = false;
        while (n && !n.classList.contains('gtitle')) {
          if (n.classList.contains('item') && n.style.display !== 'none') any = true;
          n = n.nextElementSibling;
        }
        g.style.display = any ? '' : 'none';
      }
    });

    $('engine').addEventListener('change', function (e) { cfg.engine = e.target.value; saveCfg(); });
    $('lang').addEventListener('change', function (e) {
      cfg.targetLang = e.target.value; saveCfg();
      if (state.running) { stopPageTranslate(); startPageTranslate(); }
    });
    $('mode').addEventListener('change', function (e) {
      cfg.displayMode = e.target.value; saveCfg();
      if (state.running) { stopPageTranslate(); startPageTranslate(); }
    });
    $('llmBase').addEventListener('change', function (e) { cfg.llm.baseUrl = e.target.value.trim(); saveCfg(); });
    $('llmKey').addEventListener('change', function (e) { cfg.llm.key = e.target.value.trim(); saveCfg(); });
    $('llmModel').addEventListener('change', function (e) { cfg.llm.model = e.target.value.trim(); saveCfg(); });

    $('autoSw').addEventListener('click', function () {
      cfg.autoOn = !cfg.autoOn;
      saveCfg(); syncPanel();
      toast('自动翻译已' + (cfg.autoOn ? '开启' : '关闭'));
    });
    $('siteToggle').addEventListener('click', function () {
      const here = normHost(location.hostname);
      if (!here) return;
      const i = cfg.autoSites.indexOf(here);
      if (i >= 0) {
        cfg.autoSites.splice(i, 1);
        toast('已移出强制名单：' + here);
      } else {
        cfg.autoSites.push(here);
        const j = cfg.neverSites.indexOf(here);
        if (j >= 0) cfg.neverSites.splice(j, 1);
        toast('已加入强制名单：' + here);
      }
      cfg.autoSites = cfg.autoSites.map(normHost).filter(Boolean);
      saveCfg(); syncPanel();
    });
    $('siteSave').addEventListener('click', function () {
      applySiteList(parseSiteText($('autoList').value));
    });
    $('siteExport').addEventListener('click', exportSiteList);
    $('siteImport').addEventListener('click', importSiteList);

    $('clearCache').addEventListener('click', function () {
      cache = {}; cacheDirty = true; flushCache();
      toast('缓存已清空'); syncPanel();
    });
    $('hideBall').addEventListener('click', function () {
      cfg.ball = false; saveCfg();
      elBall.style.display = 'none';
      closePanel();
      toast('悬浮球已隐藏，可从脚本菜单打开设置');
    });

    $('bubClose').addEventListener('click', function () { elBubble.style.display = 'none'; });
  }

  /* ============================================================
   * 7. 划词翻译（选区旁浮出按钮 → 气泡）
   * ============================================================ */
  let selTimer = 0;
  let lastSel = null;

  function getSelInfo() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    const text = normalize(sel.toString());
    if (text.length < 2 || text.length > 2000) return null;
    let rect = null;
    try {
      const range = sel.getRangeAt(0);
      rect = range.getBoundingClientRect();
      if (!rect || (!rect.width && !rect.height)) {
        const rects = range.getClientRects();
        if (rects && rects.length) rect = rects[rects.length - 1];
      }
    } catch (e) { rect = null; }
    if (!rect || (!rect.width && !rect.height)) return null;
    return { text: text, rect: rect };
  }

  function showSelBtn(info) {
    if (!elSelBtn) return;
    lastSel = info;
    const p = vp();
    const bw = 68, bh = 34;
    let left = p.x + Math.min(Math.max(info.rect.right - bw, p.x + 4), p.x + p.w - bw - 4);
    let top = info.rect.bottom + 10;
    if (top + bh > p.y + p.h - 4) top = Math.max(p.y + 4, info.rect.top - bh - 10);
    elSelBtn.style.left = left + 'px';
    elSelBtn.style.top = top + 'px';
    elSelBtn.style.display = 'block';
  }
  function hideSelBtn() { if (elSelBtn) elSelBtn.style.display = 'none'; }

  function onSelectionChange() {
    clearTimeout(selTimer);
    selTimer = setTimeout(function () {
      if (!elSelBtn) return;
      const info = getSelInfo();
      if (!info) { hideSelBtn(); return; }
      const ae = document.activeElement;
      if (ae && ae.id === 'pt-host') return;
      showSelBtn(info);
    }, 380);
  }

  function showBubble(text, zh, loading) {
    const p = vp();
    const w = Math.min(420, p.w - 16);
    elBubble.style.display = 'block';
    elBubble.style.width = w + 'px';
    elBubTitle.textContent = loading ? '翻译中…' : '译文';
    elBubBody.textContent = text;
    let left = p.x + (p.w - w) / 2;
    elBubble.style.left = left + 'px';
    elBubble.style.top = (p.y + 60) + 'px';
    elBubble.style.bottom = 'auto';
    elBubble.style.maxHeight = (p.h - 120) + 'px';
  }

  function translateSelection() {
    if (!lastSel) return;
    const text = lastSel.text;
    hideSelBtn();
    showBubble('翻译中…', '', true);
    translateMany([text]).then(function (res) {
      const zh = res[0] || '';
      showBubble(zh || '（没有结果）', '', false);
      if (zh) elBubBody.textContent = zh;
    }).catch(function (e) {
      showBubble('失败：' + (e && e.message ? e.message : e), '', false);
    });
  }

  /* ============================================================
   * 8. 启动
   * ============================================================ */
  function boot() {
    buildUI();
    document.addEventListener('selectionchange', onSelectionChange);
    elSelBtn.addEventListener('click', translateSelection);
    window.addEventListener('scroll', function () {
      if (!elSelBtn || elSelBtn.style.display !== 'block') return;
      const info = getSelInfo();
      if (!info) { hideSelBtn(); return; }
      showSelBtn(info);
    }, { passive: true, capture: true });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', function () { placeBall(); });
      window.visualViewport.addEventListener('scroll', function () { placeBall(); });
    }
    window.addEventListener('resize', placeBall);

    if (typeof GM_registerMenuCommand === 'function') {
      try {
        GM_registerMenuCommand('翻译设置', openPanel);
        GM_registerMenuCommand('翻译 / 还原本页', function () {
          if (state.running) stopPageTranslate(); else startPageTranslate();
        });
      } catch (e) {}
    }

    // 自动翻译：等页面有正文后检测语言，与目标语言不同才翻
    if (cfg.autoOn) autoStart();
  }

  function autoStart() {
    if (state.autoDone) return;
    state.autoDone = true;
    const tryStart = function (n) {
      if (state.running) return;
      if (!document.body) {
        if (n < 30) setTimeout(function () { tryStart(n + 1); }, 300);
        return;
      }
      let len = 0;
      try { len = (document.body.innerText || '').replace(/\s+/g, '').length; } catch (e) {}
      if (len < 80 && n < 20) { setTimeout(function () { tryStart(n + 1); }, 350); return; }
      if (!shouldAutoTranslate()) return;
      startPageTranslate();
    };
    setTimeout(function () { tryStart(0); }, 400);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
