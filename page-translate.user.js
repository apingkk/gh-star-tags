// ==UserScript==
// @name         网页翻译（双语对照 · 滚到哪翻到哪）
// @namespace    https://eta.local/page-translate
// @version      1.4.4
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
  function makeSheet(css) {
    try {
      if (typeof CSSStyleSheet === 'function') {
        const s = new CSSStyleSheet();
        if (typeof s.replaceSync !== 'function') return null;
        s.replaceSync(css);
        return s;
      }
    } catch (e) {}
    return null;
  }
  function addPageStyle(css) {
    // 优先 Constructable Stylesheet：不受页面 CSP 的 style-src 限制（1password.com 这类严格 CSP 站点也能生效）
    const sheet = makeSheet(css);
    if (sheet) {
      try { document.adoptedStyleSheets = document.adoptedStyleSheets.concat([sheet]); return; } catch (e) {}
    }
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
    llm: { preset: 'deepseek', baseUrl: 'https://api.deepseek.com/v1', key: '', model: 'deepseek-flash' },
    ball: true,
    ballPos: { edge: 'right', pos: 0.55 },   // 悬浮球吸附边与沿边位置（0-1）
    selOn: true,               // 划词翻译开关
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

  // LLM 服务商预设（官方 OpenAI 兼容端点 + 默认模型），用户只需填自己的 API Key
  const LLM_PRESETS = {
    deepseek:   { name: 'DeepSeek',      baseUrl: 'https://api.deepseek.com/v1',                        model: 'deepseek-flash' },
    openai:     { name: 'OpenAI',        baseUrl: 'https://api.openai.com/v1',                          model: 'gpt-5.4-nano' },
    gemini:     { name: 'Google Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-3.8-flash' },
    qwen:       { name: '通义千问',       baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',   model: 'qwen3.7-flash' },
    zhipu:      { name: '智谱 GLM',       baseUrl: 'https://open.bigmodel.cn/api/paas/v4',               model: 'glm-4.7-flash' },
    moonshot:   { name: 'Kimi 月之暗面',  baseUrl: 'https://api.moonshot.cn/v1',                         model: 'kimi-k2.6' },
    siliconflow:{ name: '硅基流动',       baseUrl: 'https://api.siliconflow.cn/v1',                      model: 'deepseek-ai/DeepSeek-V3.2' },
    groq:       { name: 'Groq',          baseUrl: 'https://api.groq.com/openai/v1',                     model: 'llama-3.3-70b-versatile' },
    openrouter: { name: 'OpenRouter',    baseUrl: 'https://openrouter.ai/api/v1',                       model: 'deepseek/deepseek-chat' },
    ollama:     { name: 'Ollama 本地',    baseUrl: 'http://127.0.0.1:11434/v1',                          model: 'qwen3:8b' },
    custom:     { name: '自定义',          baseUrl: '',                                                    model: '' }
  };

  function loadCfg() {
    const raw = gmGet(CFG_KEY, {}) || {};
    const c = Object.assign({}, DEFAULTS, raw);
    c.llm = Object.assign({}, DEFAULTS.llm, raw.llm || {});
    if (!LANGS[c.targetLang]) c.targetLang = 'zh-Hans';
    if (['below', 'inline', 'only'].indexOf(c.displayMode) < 0) c.displayMode = 'below';
    if (['google', 'microsoft', 'llm'].indexOf(c.engine) < 0) c.engine = 'google';
    if (!LLM_PRESETS[c.llm.preset]) c.llm.preset = 'custom';
    const pre = LLM_PRESETS[c.llm.preset];
    if (pre && pre.baseUrl && !c.llm.baseUrl) c.llm.baseUrl = pre.baseUrl;
    if (pre && pre.model && !c.llm.model) c.llm.model = pre.model;
    c.llm.key = cleanKey(c.llm.key);          // 老数据里可能带了空格 / Bearer 前缀
    c.llm.baseUrl = String(c.llm.baseUrl || '').trim();
    c.llm.model = String(c.llm.model || '').trim();
    if (!c.ballPos || typeof c.ballPos !== 'object') c.ballPos = { edge: 'right', pos: 0.55 };
    if (['left', 'right', 'top', 'bottom'].indexOf(c.ballPos.edge) < 0) c.ballPos.edge = 'right';
    c.ballPos.pos = Math.min(1, Math.max(0, Number(c.ballPos.pos)));
    if (isNaN(c.ballPos.pos)) c.ballPos.pos = 0.55;
    // 老默认值（右下 0.72）会让开 H5 视频工具箱的悬浮球，统一挪到 0.55
    if (c.ballPos.edge === 'right' && Math.abs(c.ballPos.pos - 0.72) < 0.005) c.ballPos.pos = 0.55;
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

  // API Key 清洗：去空白 / 零宽字符 / 误带的 Bearer 前缀
  function cleanKey(v) {
    return String(v || '')
      .replace(/[\s\u00a0\u200b-\u200f\ufeff]+/g, '')
      .replace(/^bearer/i, '');
  }

  // ---- LLM（OpenAI 兼容）----
  function llmTranslate(text, to) {
    const base = String(cfg.llm.baseUrl || '').trim().replace(/\/+$/, '');
    const key = cleanKey(cfg.llm.key);
    if (!base || !key) return Promise.reject(new Error('LLM 未配置 Base URL / API Key'));
    const url = /\/chat\/completions$/.test(base) ? base : base + '/chat/completions';
    const sys = 'You are a professional translation engine. Translate the user text into '
      + (LANGS[to] ? LANGS[to].llm : '简体中文')
      + '. Output ONLY the translation, no explanation, no quotes. Preserve numbers, URLs, code and proper nouns. If the text is already in the target language, output it unchanged.';
    return gmRequest({
      method: 'POST',
      url: url,
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key },
      data: JSON.stringify({
        model: cfg.llm.model || 'deepseek-flash',
        temperature: 0,
        messages: [{ role: 'system', content: sys }, { role: 'user', content: text }]
      }),
      timeout: 30000
    }).then(function (r) {
      if (r.status !== 200) {
        const tail = key.length > 4 ? '（当前 Key 尾号 ' + key.slice(-4) + '）' : '';
        let hint = '';
        if (r.status === 401 || r.status === 403) hint = ' · Key 无效或与服务商不匹配';
        else if (r.status === 404) hint = ' · 模型名或 Base URL 不对';
        else if (r.status === 429) hint = ' · 额度/并发受限';
        throw new Error('LLM ' + r.status + hint + tail + ' ' + r.text.slice(0, 90));
      }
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
    const ek = engine === 'llm' ? ('llm|' + cfg.llm.preset + '|' + cfg.llm.model) : engine;
    const out = new Array(texts.length).fill('');
    const uniq = new Map();
    for (let i = 0; i < texts.length; i++) {
      const t = texts[i];
      const key = ckey(ek, to, t);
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
        if (t.length <= 600) cacheSet(ckey(ek, to, t), zh);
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
  .ball{position:fixed;width:42px;height:42px;border-radius:50%;background:#2f6fe0;
    color:#fff;display:flex;align-items:center;justify-content:center;font:600 15px/1 -apple-system,
    "Noto Sans SC",system-ui,sans-serif;box-shadow:0 3px 12px rgba(0,0,0,.28);
    border:1px solid rgba(255,255,255,.24);touch-action:none;user-select:none;cursor:pointer;opacity:.94;}
  .ball.on{background:#1f8b4c;}
  .ball:active{transform:scale(.94);}
  .ball.drag{transform:scale(1.08);opacity:1;box-shadow:0 6px 18px rgba(0,0,0,.36);}
  .mask{position:fixed;inset:0;background:rgba(0,0,0,.3);opacity:0;pointer-events:none;
    transition:opacity .2s ease;z-index:2;}
  .mask.open{opacity:1;pointer-events:auto;}

  /* ---------- 底部抽屉 ---------- */
  .sheet{position:fixed;left:0;right:0;bottom:0;background:#f7f8fa;color:#1c2129;
    border-radius:22px 22px 0 0;box-shadow:0 -8px 32px rgba(0,0,0,.28);z-index:3;
    max-height:88vh;display:flex;flex-direction:column;
    transform:translateY(108%);transition:transform .26s cubic-bezier(.3,.8,.4,1);
    font:14px/1.5 -apple-system,"Noto Sans SC",system-ui,sans-serif;padding-bottom:env(safe-area-inset-bottom,0);}
  .sheet.open{transform:translateY(0);}
  .handle{width:42px;height:5px;border-radius:3px;background:#d3d9e2;margin:9px auto 4px;flex:0 0 auto;}
  .top{display:flex;align-items:center;gap:9px;padding:4px 14px 10px;flex:0 0 auto;}
  .logo{width:34px;height:34px;border-radius:10px;flex:0 0 auto;color:#fff;font-weight:700;font-size:15px;
    background:linear-gradient(135deg,#3f7ce8,#2fa3f0);display:flex;align-items:center;justify-content:center;}
  .tabs{display:flex;background:#e8ecf2;border-radius:16px;padding:3px;gap:2px;}
  .tabs button{border:none;background:transparent;border-radius:13px;padding:7px 13px;font:13px/1 inherit;
    color:#5b6675;cursor:pointer;}
  .tabs button.on{background:#fff;color:#1c2129;font-weight:600;box-shadow:0 1px 3px rgba(0,0,0,.1);}
  .iconbtn{margin-left:auto;width:34px;height:34px;border-radius:50%;display:flex;align-items:center;
    justify-content:center;color:#4a5568;font-size:17px;cursor:pointer;background:#eceff4;}
  .iconbtn:active{opacity:.7;}

  .body{overflow:auto;padding:0 14px 6px;flex:1 1 auto;}
  .pane{display:none;}
  .pane.on{display:block;}

  /* 站点卡片 */
  .card{background:#e4f0e7;border:1px solid #d2e6d8;border-radius:16px;padding:12px 12px 10px;margin-bottom:12px;}
  .cardtop{display:flex;align-items:center;justify-content:space-between;gap:10px;}
  .site{display:flex;align-items:center;gap:6px;font-size:15px;font-weight:600;color:#17211a;
    min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
  .site .globe{font-size:13px;opacity:.7;}
  .site .chev{font-size:12px;opacity:.55;}
  .gobtn{flex:0 0 auto;display:flex;flex-direction:column;align-items:center;gap:3px;border:none;
    background:none;cursor:pointer;padding:0;color:#2f7d4c;}
  .go-ico{width:46px;height:46px;border-radius:50%;background:#fff;border:2px solid #2f9b5c;
    display:flex;align-items:center;justify-content:center;font:600 13px/1 -apple-system,system-ui,sans-serif;
    color:#2f7d4c;box-shadow:0 2px 6px rgba(47,125,76,.18);}
  .gobtn.busy .go-ico{background:#2f9b5c;color:#fff;}
  .gobtn small{font-size:11px;color:#2f7d4c;}
  .langrow{display:flex;align-items:center;gap:8px;margin-top:10px;}
  .pill{flex:1;background:#fff;border-radius:10px;padding:8px 10px;font-size:13px;color:#1c2129;
    text-align:center;border:1px solid #dbe6de;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
  .swap{color:#7d8b95;font-size:14px;flex:0 0 auto;}

  /* 引擎 chips */
  .chips{display:flex;align-items:center;gap:6px;overflow-x:auto;padding:2px 0 10px;scrollbar-width:none;}
  .chips::-webkit-scrollbar{display:none;}
  .chip{flex:0 0 auto;display:flex;align-items:center;gap:5px;background:none;border:1px solid #e2e7ee;
    border-radius:10px;padding:8px 9px;font:12.5px/1 inherit;color:#37414d;cursor:pointer;}
  .chip.on{background:#e4f0e7;border-color:#bfdfc9;color:#1f7a44;font-weight:600;}
  .chip .dot{width:12px;height:12px;border-radius:50%;display:inline-block;flex:0 0 auto;}
  .dot.ms{background:#00a4ef;}
  .dot.gg{background:linear-gradient(135deg,#4285f4,#34a853,#fbbc05,#ea4335);}
  .dot.ds{background:#4d6bfe;}
  .dot.ai{background:linear-gradient(135deg,#7c5cff,#2fa3f0);}

  .segrow{display:flex;align-items:center;gap:8px;margin-bottom:10px;}
  .segrow label{font-size:13px;color:#5b6675;flex:0 0 auto;padding-left:2px;}
  .segrow select{flex:0 0 auto;background:#fff;border:1px solid #e2e7ee;border-radius:10px;
    padding:8px 10px;font:13px/1.2 inherit;color:#1c2129;outline:none;}
  .seg{flex:1;background:#e8ecf2;border:none;border-radius:10px;padding:9px 8px;font:13px/1 inherit;
    color:#4a5568;cursor:pointer;white-space:nowrap;}
  .seg.on{background:#e4f0e7;color:#1f7a44;font-weight:600;box-shadow:inset 0 0 0 1px #bfdfc9;}

  .grid2{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;}
  .toggle{display:flex;align-items:center;justify-content:space-between;gap:8px;background:#eef1f5;
    border:none;border-radius:12px;padding:9px 10px 9px 13px;font:13px/1.2 inherit;color:#37414d;
    cursor:pointer;text-align:left;}
  .toggle .sw{flex:0 0 auto;width:38px;height:22px;border-radius:11px;background:#cbd3dd;position:relative;
    transition:background .18s ease;}
  .toggle .sw::after{content:'';position:absolute;top:2px;left:2px;width:18px;height:18px;border-radius:50%;
    background:#fff;transition:transform .18s ease;box-shadow:0 1px 2px rgba(0,0,0,.25);}
  .toggle.on{background:#e4f0e7;color:#1f7a44;}
  .toggle.on .sw{background:#2f9b5c;}
  .toggle.on .sw::after{transform:translateX(16px);}

  .actrow{display:flex;gap:8px;margin-bottom:10px;}
  .actrow button{flex:1;background:#eef1f5;border:none;border-radius:11px;padding:11px 6px;font:13px/1 inherit;
    color:#37414d;cursor:pointer;white-space:nowrap;}
  .actrow button:active{opacity:.75;}
  .actrow button.primary{background:#2f6fe0;color:#fff;font-weight:600;}
  .actrow button.danger{color:#c0392b;}

  textarea.txtin{width:100%;min-height:120px;border:1px solid #e2e7ee;border-radius:12px;padding:12px;
    font:14px/1.6 inherit;color:#1c2129;background:#fff;outline:none;resize:vertical;}
  .textout{margin-top:10px;background:#fff;border:1px solid #e9edf3;border-radius:12px;padding:12px;
    font:14px/1.7 inherit;color:#1c2129;white-space:pre-wrap;word-break:break-word;min-height:44px;display:none;}
  .textout.on{display:block;}

  .foot{flex:0 0 auto;text-align:center;font-size:11px;color:#9aa4b2;padding:6px 0 10px;}

  /* ---------- 高级设置面板 ---------- */
  .panel{position:fixed;background:#fff;color:#1c2129;border-radius:18px;padding:0;
    box-shadow:0 12px 34px rgba(0,0,0,.3);font:13px/1.5 -apple-system,"Noto Sans SC",system-ui,sans-serif;
    max-height:82vh;overflow:hidden;display:none;border:1px solid rgba(0,0,0,.06);z-index:4;}
  .phead{display:flex;align-items:center;gap:10px;padding:13px 14px 10px;}
  .ptitle{font-size:15px;font-weight:600;line-height:1.3;}
  .pver{font-size:11px;color:#9aa4b2;line-height:1.3;}
  .x{margin-left:auto;cursor:pointer;padding:6px;color:#8b949e;font-size:16px;}
  .x:active{color:#1c2129;}
  .pg{display:none;padding:0 15px 16px;overflow:auto;max-height:calc(82vh - 58px);}
  .pg.on{display:block;}
  .searchbox{display:flex;align-items:center;gap:8px;background:#f1f4f8;border:1px solid #e6ebf1;
    border-radius:12px;padding:9px 12px;margin-bottom:12px;}
  .searchbox input{flex:1;min-width:0;background:none;border:none;padding:0;font:13px/1.3 inherit;
    color:#1c2129;outline:none;-webkit-appearance:none;appearance:none;}
  .empty{display:none;padding:18px 4px;text-align:center;font-size:13px;color:#9aa4b2;}
  .empty.on{display:block;}
  input.masked{-webkit-text-security:disc;text-security:disc;}
  .eye{flex:0 0 auto;padding:8px 10px;font-size:12px;}
  .sico{color:#9aa4b2;font-size:15px;}
  .gtitle{font-size:12px;color:#8b95a3;margin:15px 0 5px;letter-spacing:.02em;}
  .item{display:flex;align-items:center;gap:10px;padding:11px 12px;border-radius:12px;cursor:pointer;margin:0 -4px;}
  .item:hover,.item:active{background:#f2f5f9;}
  .ico{width:20px;text-align:center;color:#7d8da3;font-size:14px;flex:0 0 auto;}
  .itxt{flex:1;font-size:13.5px;}
  .ival{font-size:12px;color:#9aa4b2;max-width:48%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
  .chev{color:#b7c0cb;font-size:15px;}
  .back{display:flex;align-items:center;gap:6px;padding:6px 0 10px;color:#2f6fe0;cursor:pointer;font-size:13px;}
  .back:active{opacity:.7;}
  .kvt{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:9px 2px;
    border-bottom:1px solid #eef1f5;font-size:13px;color:#7b8794;}
  .kvt b{font-weight:500;color:#2b3440;text-align:right;}
  .row{display:flex;align-items:center;gap:8px;margin:7px 0;}
  .row label{flex:0 0 74px;color:#7b8794;font-size:12px;}
  select,input{flex:1;min-width:0;background:#fff;color:#1c2129;border:1px solid #dde3ea;
    border-radius:8px;padding:8px;font:13px/1.2 inherit;outline:none;}
  select:focus,input:focus,textarea:focus{border-color:#2f6fe0;}
  textarea{flex:1;min-width:0;background:#fff;color:#1c2129;border:1px solid #dde3ea;
    border-radius:8px;padding:7px 8px;font:12px/1.6 inherit;outline:none;resize:vertical;font-family:inherit;}
  .sw2{flex:1;padding:10px 10px;border-radius:10px;border:1px solid #dde3ea;background:#f2f5f9;
    text-align:center;cursor:pointer;font-size:13px;color:#37414d;}
  .sw2.on{background:#e4f0e7;border-color:#bfdfc9;color:#1f7a44;}
  .panel button{font:13px/1 inherit;border-radius:9px;padding:11px 12px;border:1px solid #dde3ea;
    background:#f2f5f9;color:#37414d;cursor:pointer;}
  .panel button:active{opacity:.8;}
  .big{flex:1;background:#2f6fe0;border-color:#2f6fe0;color:#fff;font-weight:600;}
  .big.stop{background:#fdecec;border-color:#f5c6c6;color:#c0392b;}
  .ghost{flex:0 0 auto;color:#37414d;}
  .small{font-size:12px;color:#8b95a3;justify-content:space-between;}
  .link{color:#2f6fe0;cursor:pointer;}
  .tip{margin-top:10px;font-size:11.5px;line-height:1.6;color:#8b95a3;}

  /* ---------- 划词按钮 / 气泡 / toast ---------- */
  .toast{position:fixed;left:50%;transform:translateX(-50%);background:rgba(28,33,41,.92);color:#fff;
    padding:9px 15px;border-radius:20px;font:13px/1.2 -apple-system,system-ui,sans-serif;display:none;
    max-width:86vw;text-align:center;}
  .selbtn{position:fixed;display:none;background:#2f6fe0;color:#fff;border-radius:20px;
    padding:9px 14px;font:600 13px/1 -apple-system,system-ui,sans-serif;box-shadow:0 3px 12px rgba(0,0,0,.3);
    cursor:pointer;white-space:nowrap;z-index:5;}
  .bubble{position:fixed;display:none;background:#fff;color:#1c2129;border-radius:13px;
    box-shadow:0 10px 30px rgba(0,0,0,.3);border:1px solid rgba(0,0,0,.06);z-index:5;
    font:14px/1.65 -apple-system,"Noto Sans SC",system-ui,sans-serif;overflow:hidden;}
  .bub-hd{display:flex;justify-content:space-between;align-items:center;padding:7px 10px;
    font-size:12px;color:#8b95a3;border-bottom:1px solid #eef1f5;}
  .bub-body{padding:11px 13px;max-height:44vh;overflow:auto;white-space:pre-wrap;word-break:break-word;}
  `;

  const UI_HTML = `
  <div class="ball" id="ball">译</div>
  <div class="mask" id="mask"></div>

  <div class="sheet" id="sheet">
    <div class="handle"></div>
    <div class="top">
      <span class="logo">译</span>
      <div class="tabs">
        <button id="tabPage" class="on">本页翻译</button>
        <button id="tabText">文本翻译</button>
      </div>
      <span class="iconbtn" id="gear">⚙</span>
    </div>

    <div class="body">
      <div class="pane on" id="panePage">
        <div class="card">
          <div class="cardtop">
            <span class="site"><span class="globe">🌐</span><b id="siteName">—</b><span class="chev">⌄</span></span>
            <button class="gobtn" id="goBtn"><span class="go-ico">文A</span><small id="goState">翻译</small></button>
          </div>
          <div class="langrow">
            <span class="pill" id="srcLang">自动检测</span>
            <span class="swap">⇄</span>
            <span class="pill" id="dstLang">简体中文</span>
          </div>
        </div>

        <div class="chips" id="chips">
          <button class="chip" data-eng="microsoft"><i class="dot ms"></i>Microsoft</button>
          <button class="chip" data-eng="google"><i class="dot gg"></i>Google</button>
          <button class="chip" data-eng="llm" data-preset="deepseek"><i class="dot ds"></i>DeepSeek</button>
          <button class="chip" id="moreEng">更多 ⌄</button>
        </div>

        <div class="segrow">
          <label>样式</label>
          <select id="modeSel">
            <option value="below">段落下方</option>
            <option value="inline">行内追加</option>
            <option value="only">仅译文</option>
          </select>
          <button class="seg" id="segDual" data-mode="below">双语对照</button>
          <button class="seg" id="segOnly" data-mode="only">仅译文</button>
        </div>

        <div class="grid2">
          <button class="toggle" id="tgAuto"><span>自动翻译</span><i class="sw"></i></button>
          <button class="toggle" id="tgForce"><span>强制本站</span><i class="sw"></i></button>
          <button class="toggle" id="tgSel"><span>划词翻译</span><i class="sw"></i></button>
          <button class="toggle" id="tgBall"><span>悬浮球</span><i class="sw"></i></button>
        </div>

        <div class="actrow">
          <button id="btnSaveSite">保存到本站</button>
          <button id="btnBanSite">在此站停用</button>
          <button id="btnClearCache">清除缓存</button>
        </div>
      </div>

      <div class="pane" id="paneText">
        <textarea class="txtin" id="textIn" placeholder="粘贴或输入要翻译的文字"></textarea>
        <div class="actrow" style="margin-top:10px">
          <button id="textGo" class="primary">翻译</button>
          <button id="textClear">清空</button>
        </div>
        <div class="textout" id="textOut"></div>
      </div>
    </div>

    <div class="foot"><span id="footVer">v1.4.0</span></div>
  </div>

  <div class="panel" id="panel">
    <div class="phead">
      <span class="logo">⚙</span>
      <div style="flex:1;min-width:0">
        <div class="ptitle">高级设置</div>
        <div class="pver" id="pver">v1.4.0</div>
      </div>
      <span class="x" id="close">✕</span>
    </div>

    <div class="pg on" id="pg-home">
      <div class="searchbox"><span class="sico">⌕</span><input id="search" type="search" name="ptq-8f2c" placeholder="在设置中搜索"
        autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"></div>
      <div class="empty" id="emptyHint">没有匹配的设置项</div>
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
      <div class="item" data-go="service" data-kw="服务配置 引擎 google 微软 llm 服务商 api key base url model 目标语言">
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
      <div class="row"><span class="sw2" id="autoSw">自动翻译：开启</span></div>
      <div class="tip">打开页面时自动检测页面语言，与目标语言不同就自动开始翻译，不用点悬浮球；已经是目标语言的页面不会触发。</div>
      <div class="gtitle">站点例外（每行一个，! 开头表示不自动翻译）</div>
      <div class="row"><textarea id="autoList" rows="4" placeholder="news.cn"></textarea></div>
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
          <option value="llm">LLM（AI 翻译）</option>
        </select>
      </div>
      <div class="row"><label>目标语言</label><select id="lang"></select></div>
      <div class="gtitle">LLM 服务商（接口已预置，只需填 API Key）</div>
      <div class="row"><label>服务商</label><select id="llmPreset"></select></div>
      <div class="row"><label>API Key</label>
        <input id="llmKey" type="text" class="masked" name="ptk-3d91" placeholder="sk-..." autocomplete="off"
          autocorrect="off" autocapitalize="off" spellcheck="false" data-form-type="other">
        <button class="ghost eye" id="llmEye" type="button">显示</button>
        <button class="ghost eye" id="llmClr" type="button">清空</button>
      </div>
      <div class="row"><label>模型</label><input id="llmModel" name="ptm-51ac" placeholder="deepseek-flash" autocomplete="off" spellcheck="false"></div>
      <div class="row"><label>Base URL</label><input id="llmBase" name="ptb-6e77" placeholder="https://api.deepseek.com/v1" autocomplete="off" spellcheck="false" inputmode="url"></div>
      <div class="row"><button class="ghost" id="llmTest" style="flex:1">测试连接</button></div>
      <div class="tip" id="llmTip">选好服务商后，Base URL 与默认模型会自动填好，填上你自己的 API Key 就能用。密钥只存在本机 GM 存储里，不会上传。</div>
    </div>

    <div class="pg" id="pg-data">
      <div class="back" data-back="home">‹ 缓存与数据</div>
      <div class="kvt"><span>缓存条数</span><b id="cacheInfo">0 条</b></div>
      <div class="actrow" style="margin-top:12px"><button id="clearCache" style="flex:1">清空缓存</button></div>
      <div class="actrow"><button id="hideBall" style="flex:1">隐藏悬浮球</button></div>
      <div class="actrow"><button id="resetBall" style="flex:1">重置悬浮球位置</button></div>
      <div class="tip">悬浮球隐藏后可从脚本菜单里选「翻译设置」重新打开面板。</div>
    </div>
  </div>

  <div class="selbtn" id="selBtn">翻译</div>
  <div class="bubble" id="bubble">
    <div class="bub-hd"><span id="bubTitle">译文</span><span class="x" id="bubClose">✕</span></div>
    <div class="bub-body" id="bubBody"></div>
  </div>
  <div class="toast" id="toast"></div>
  `;

  let host, shadow, elBall, elPanel, elSheet, elMask, elToast, elSelBtn, elBubble, elBubBody, elBubTitle;

  function buildUI() {
    if (host) return;
    host = document.createElement('div');
    host.id = 'pt-host';
    host.style.cssText = 'all:initial;position:fixed;top:0;left:0;z-index:2147483647;';
    (document.body || document.documentElement).appendChild(host);
    shadow = host.attachShadow({ mode: 'open' });
    let uiSheet = makeSheet(UI_CSS);
    if (uiSheet) {
      try { shadow.adoptedStyleSheets = [uiSheet]; } catch (e) { uiSheet = null; }
    }
    if (!uiSheet) {
      const st = document.createElement('style');
      st.textContent = UI_CSS;
      shadow.appendChild(st);
    }
    const wrap = document.createElement('div');
    wrap.innerHTML = UI_HTML;
    while (wrap.firstChild) shadow.appendChild(wrap.firstChild);

    elBall = shadow.getElementById('ball');
    elPanel = shadow.getElementById('panel');
    elSheet = shadow.getElementById('sheet');
    elMask = shadow.getElementById('mask');
    elToast = shadow.getElementById('toast');
    elSelBtn = shadow.getElementById('selBtn');
    elBubble = shadow.getElementById('bubble');
    elBubBody = shadow.getElementById('bubBody');
    elBubTitle = shadow.getElementById('bubTitle');

    // 统一加固：禁止浏览器自动填充（Edge/Chrome 会忽略 autocomplete=off，给随机 name 更保险）
    try {
      shadow.querySelectorAll('input, textarea').forEach(function (el, i) {
        if (!el.getAttribute('name')) el.setAttribute('name', 'ptf' + i + Math.random().toString(36).slice(2, 6));
        el.setAttribute('autocomplete', 'off');
        el.setAttribute('autocorrect', 'off');
        el.setAttribute('autocapitalize', 'off');
        el.setAttribute('spellcheck', 'false');
        el.setAttribute('data-form-type', 'other');
        el.setAttribute('data-lpignore', 'true');
      });
      shadow.querySelectorAll('select').forEach(function (el, i) {
        if (!el.getAttribute('name')) el.setAttribute('name', 'pts' + i + Math.random().toString(36).slice(2, 6));
        el.setAttribute('autocomplete', 'off');
      });
    } catch (e) {}

    const langSel = shadow.getElementById('lang');
    Object.keys(LANGS).forEach(function (k) {
      const o = document.createElement('option');
      o.value = k; o.textContent = LANGS[k].name;
      langSel.appendChild(o);
    });
    const preSel = shadow.getElementById('llmPreset');
    Object.keys(LLM_PRESETS).forEach(function (k) {
      const o = document.createElement('option');
      o.value = k; o.textContent = LLM_PRESETS[k].name;
      preSel.appendChild(o);
    });

    const ver = (typeof GM_info !== 'undefined' && GM_info && GM_info.script && GM_info.script.version) || '1.4.0';
    ['pver', 'footVer'].forEach(function (id) {
      const el = shadow.getElementById(id);
      if (el) el.textContent = 'v' + ver;
    });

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

  function ballSize() {
    const d = elBall && elBall.offsetWidth ? elBall.offsetWidth : 42;
    return d || 42;
  }

  // 按吸附边和沿边位置停下来
  function placeBall() {
    if (!elBall) return;
    const p = vp(), S = ballSize(), pad = 4;
    const bp = cfg.ballPos || { edge: 'right', pos: 0.55 };
    const pos = Math.min(1, Math.max(0, Number(bp.pos) || 0));
    const alongY = Math.max(0, p.h - S - pad * 2);
    const alongX = Math.max(0, p.w - S - pad * 2);
    let left, top;
    if (bp.edge === 'left') { left = p.x + pad; top = p.y + pad + pos * alongY; }
    else if (bp.edge === 'right') { left = p.x + p.w - S - pad; top = p.y + pad + pos * alongY; }
    else if (bp.edge === 'top') { top = p.y + pad; left = p.x + pad + pos * alongX; }
    else { top = p.y + p.h - S - pad; left = p.x + pad + pos * alongX; }
    elBall.style.left = Math.round(left) + 'px';
    elBall.style.top = Math.round(top) + 'px';
  }

  // 拖动：直接跟手，超出视口时贴住
  function setBallXY(x, y) {
    const p = vp(), S = ballSize(), pad = 2;
    const left = Math.min(Math.max(x, p.x + pad), p.x + p.w - S - pad);
    const top = Math.min(Math.max(y, p.y + pad), p.y + p.h - S - pad);
    elBall.style.left = Math.round(left) + 'px';
    elBall.style.top = Math.round(top) + 'px';
    return { left: left, top: top };
  }

  // 松手后吸附到最近的一条边
  function snapBall(x, y) {
    const p = vp(), S = ballSize();
    const dl = x - p.x, dr = (p.x + p.w) - (x + S);
    const dt = y - p.y, db = (p.y + p.h) - (y + S);
    const m = Math.min(dl, dr, dt, db);
    let edge, pos;
    const alongY = Math.max(1, p.h - S);
    const alongX = Math.max(1, p.w - S);
    if (m === dl) { edge = 'left'; pos = (y - p.y) / alongY; }
    else if (m === dr) { edge = 'right'; pos = (y - p.y) / alongY; }
    else if (m === dt) { edge = 'top'; pos = (x - p.x) / alongX; }
    else { edge = 'bottom'; pos = (x - p.x) / alongX; }
    cfg.ballPos = { edge: edge, pos: Math.min(1, Math.max(0, pos)) };
    saveCfg();
    if (elBall) {
      elBall.style.transition = 'left .18s ease, top .18s ease';
      placeBall();
      setTimeout(function () { if (elBall) elBall.style.transition = ''; }, 240);
    }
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
      const gs = shadow.getElementById('goState');
      if (gs) gs.textContent = state.running ? '已翻译' : '翻译';
      const gb = shadow.getElementById('goBtn');
      if (gb) gb.classList.toggle('busy', state.running);
      const vo = shadow.getElementById('v-overview');
      if (vo) vo.textContent = state.running ? '翻译中' : '未翻译';
      const os = shadow.getElementById('ov-state');
      if (os) os.textContent = state.running ? '翻译中' : '未翻译';
    }
  }

  /* ---------- 底部抽屉 ---------- */
  function openSheet() {
    if (!host) buildUI();
    elMask.classList.add('open');
    elSheet.classList.add('open');
    syncSheet();
  }
  function closeSheet() {
    if (!elSheet) return;
    elSheet.classList.remove('open');
    elMask.classList.remove('open');
  }
  function sheetOpen() { return elSheet && elSheet.classList.contains('open'); }

  function openPanel(page) {
    if (!host) buildUI();
    closeSheet();
    elPanel.style.display = 'block';
    const p = vp();
    const w = Math.min(430, p.w - 16);
    elPanel.style.width = w + 'px';
    elPanel.style.left = (p.x + (p.w - w) / 2) + 'px';
    elPanel.style.top = (p.y + Math.max(8, p.h * 0.1)) + 'px';
    resetSearch();          // 清掉可能被浏览器自动填充进来的内容
    syncPanel();
    showPage(page || 'home');
    setTimeout(resetSearch, 60);   // 有的浏览器在面板出现后一帧才填充
  }
  function closePanel() { if (elPanel) { elPanel.style.display = 'none'; } }

  const MODE_NAMES = { below: '段落下方', inline: '行内追加', only: '仅译文' };
  const ENGINE_NAMES = { google: 'Google', microsoft: '微软 Edge', llm: 'AI 翻译' };

  function engineLabel() {
    if (cfg.engine === 'llm') return (LLM_PRESETS[cfg.llm.preset] || {}).name || 'LLM';
    return ENGINE_NAMES[cfg.engine] || cfg.engine;
  }

  function syncSheet() {
    if (!elSheet) return;
    const $ = function (id) { return shadow.getElementById(id); };
    $('siteName').textContent = location.hostname || '当前页面';
    const dl = detectDocLang();
    $('srcLang').textContent = '自动检测' + (dl ? ' · ' + (LANG_NAMES[dl] || dl.toUpperCase()) : '');
    $('dstLang').textContent = LANGS[cfg.targetLang].name;

    // 引擎 chips
    const chips = shadow.querySelectorAll('#chips .chip');
    for (let i = 0; i < chips.length; i++) {
      const c = chips[i];
      const eng = c.getAttribute('data-eng');
      if (!eng) { c.classList.remove('on'); continue; }
      let on = cfg.engine === eng;
      if (on && eng === 'llm' && c.hasAttribute('data-preset')) {
        on = cfg.llm.preset === c.getAttribute('data-preset');
      }
      c.classList.toggle('on', on);
    }

    $('modeSel').value = cfg.displayMode;
    const dual = $('segDual'), onlySeg = $('segOnly');
    dual.classList.toggle('on', cfg.displayMode === 'below');
    onlySeg.classList.toggle('on', cfg.displayMode === 'only');

    const here = normHost(location.hostname);
    $('tgAuto').classList.toggle('on', !!cfg.autoOn);
    $('tgForce').classList.toggle('on', siteIn(cfg.autoSites, here));
    $('tgSel').classList.toggle('on', !!cfg.selOn);
    $('tgBall').classList.toggle('on', !!cfg.ball);
    updateBall();
  }

  /* ---------- 高级设置 ---------- */
  // 清空搜索框并把主列表恢复为全显示
  function resetSearch() {
    if (!shadow) return;
    const se = shadow.getElementById('search');
    if (se && se.value) se.value = '';
    applySearch('');
  }

  function applySearch(raw) {
    if (!shadow) return;
    const q = String(raw || '').trim().toLowerCase();
    const items = shadow.querySelectorAll('#pg-home .item');
    let shown = 0;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const hay = ((it.getAttribute('data-kw') || '') + ' ' + it.textContent).toLowerCase();
      const hit = !q || hay.indexOf(q) >= 0;
      it.style.display = hit ? '' : 'none';
      if (hit) shown++;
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
    const eh = shadow.getElementById('emptyHint');
    if (eh) eh.classList.toggle('on', !!q && shown === 0);
  }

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

    $('engine').value = cfg.engine;
    $('lang').value = cfg.targetLang;
    $('mode').value = cfg.displayMode;
    $('llmPreset').value = cfg.llm.preset;
    $('llmBase').value = cfg.llm.baseUrl;
    if (shadow.activeElement !== $('llmKey')) $('llmKey').value = cfg.llm.key;
    $('llmModel').value = cfg.llm.model;

    const here = normHost(location.hostname);
    const forced = siteIn(cfg.autoSites, here);
    const blocked = siteIn(cfg.neverSites, here);
    $('v-overview').textContent = state.running ? '翻译中' : '未翻译';
    $('v-display').textContent = modeName;
    $('v-auto').textContent = !cfg.autoOn ? '已关闭'
      : (blocked ? '本站已排除' : (forced ? '本站强制' : '按语言检测'));
    $('v-service').textContent = engineLabel() + ' · ' + langName;
    $('v-data').textContent = '缓存 ' + Object.keys(cache).length + ' 条';

    $('ov-state').textContent = state.running ? '翻译中' : '未翻译';
    const dl = detectDocLang();
    $('ov-lang').textContent = dl ? (LANG_NAMES[dl] || dl.toUpperCase()) : '未识别';
    $('ov-target').textContent = langName;
    $('ov-engine').textContent = engineLabel();
    $('ov-mode').textContent = modeName;
    $('ov-count').textContent = String(document.querySelectorAll('.pt-trans').length);

    const sw = $('autoSw');
    sw.textContent = '自动翻译：' + (cfg.autoOn ? '开启' : '关闭');
    sw.classList.toggle('on', !!cfg.autoOn);
    $('autoList').value = siteText();
    $('siteToggle').textContent = forced ? '移出本站（取消强制）' : '加入本站（强制自动翻译）';
    $('siteState').textContent = '强制 ' + cfg.autoSites.length + ' 个 · 排除 ' + cfg.neverSites.length + ' 个'
      + (blocked ? ' · 本站已排除' : (forced ? ' · 本站已强制' : ''));
    $('cacheInfo').textContent = Object.keys(cache).length + ' 条';

    // LLM 提示
    const pre = LLM_PRESETS[cfg.llm.preset];
    const tip = $('llmTip');
    if (tip) {
      tip.textContent = cfg.llm.key
        ? '已填 API Key，当前使用 ' + (pre ? pre.name : '自定义') + ' · ' + (cfg.llm.model || '未填模型')
        : '选好服务商后 Base URL 与模型已自动填好，填上你自己的 API Key 即可使用。密钥只存在本机 GM 存储里，不会上传。';
    }
  }

  /* ---------- 站点例外名单 ---------- */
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
    syncSheet();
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

  /* ---------- 引擎切换 / 重翻 ---------- */
  function setEngine(eng, preset) {
    const changed = cfg.engine !== eng || (eng === 'llm' && preset && cfg.llm.preset !== preset);
    cfg.engine = eng;
    if (eng === 'llm' && preset && LLM_PRESETS[preset]) {
      cfg.llm.preset = preset;
      const p = LLM_PRESETS[preset];
      if (p.baseUrl) cfg.llm.baseUrl = p.baseUrl;
      if (p.model) cfg.llm.model = p.model;
    }
    saveCfg();
    syncSheet();
    syncPanel();
    if (changed && state.running) { stopPageTranslate(); startPageTranslate(); }
  }

  function setDisplayMode(mode) {
    if (cfg.displayMode === mode) return;
    cfg.displayMode = mode;
    saveCfg();
    syncSheet();
    syncPanel();
    if (state.running) { stopPageTranslate(); startPageTranslate(); }
  }

  /* ---------- 事件绑定 ---------- */
  function bindUI() {
    const $ = function (id) { return shadow.getElementById(id); };
    // 绑定失败不该拖垮后面的所有控件
    const on = function (id, ev, fn) {
      const el = shadow.getElementById(id);
      if (el) el.addEventListener(ev, fn);
    };

    // 悬浮球：单击切换翻译，长按开抽屉，拖动后自动吸附到最近的边
    let drag = null;
    elBall.addEventListener('pointerdown', function (e) {
      drag = {
        sx: e.clientX, sy: e.clientY,
        ox: parseFloat(elBall.style.left) || 0,
        oy: parseFloat(elBall.style.top) || 0,
        moved: false, long: false, timer: 0, lastX: 0, lastY: 0
      };
      drag.timer = setTimeout(function () {
        if (drag && !drag.moved) { drag.long = true; openSheet(); }
      }, 550);
      try { elBall.setPointerCapture(e.pointerId); } catch (err) {}
    });
    elBall.addEventListener('pointermove', function (e) {
      if (!drag || drag.long) return;
      const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
      if (!drag.moved) {
        if (Math.sqrt(dx * dx + dy * dy) < 8) return;
        drag.moved = true;
        clearTimeout(drag.timer);
        elBall.style.transition = '';
        elBall.classList.add('drag');
      }
      drag.lastX = drag.ox + dx;
      drag.lastY = drag.oy + dy;
      const q = setBallXY(drag.lastX, drag.lastY);
      drag.lastX = q.left; drag.lastY = q.top;
    });
    elBall.addEventListener('pointerup', function () {
      if (!drag) return;
      const d = drag; drag = null;
      clearTimeout(d.timer);
      elBall.classList.remove('drag');
      if (d.moved) { snapBall(d.lastX, d.lastY); return; }
      if (d.long) return;
      if (state.running) stopPageTranslate(); else startPageTranslate();
      if (sheetOpen()) syncSheet();
    });
    elBall.addEventListener('pointercancel', function () {
      if (drag) { clearTimeout(drag.timer); drag = null; }
      elBall.classList.remove('drag');
    });

    elMask.addEventListener('click', closeSheet);

    // 顶部：tab 切换 / 齿轮
    on('tabPage', 'click', function () {
      $('tabPage').classList.add('on'); $('tabText').classList.remove('on');
      $('panePage').classList.add('on'); $('paneText').classList.remove('on');
    });
    on('tabText', 'click', function () {
      $('tabText').classList.add('on'); $('tabPage').classList.remove('on');
      $('paneText').classList.add('on'); $('panePage').classList.remove('on');
    });
    on('gear', 'click', function () { openPanel('home'); });

    // 站点卡片主按钮
    on('goBtn', 'click', function () {
      if (state.running) stopPageTranslate(); else startPageTranslate();
      syncSheet();
    });

    // 引擎 chips
    shadow.querySelectorAll('#chips .chip[data-eng]').forEach(function (c) {
      c.addEventListener('click', function () {
        setEngine(c.getAttribute('data-eng'), c.getAttribute('data-preset'));
      });
    });
    on('moreEng', 'click', function () { openPanel('service'); });

    // 样式
    on('modeSel', 'change', function (e) { setDisplayMode(e.target.value); });
    on('segDual', 'click', function () { setDisplayMode('below'); });
    on('segOnly', 'click', function () { setDisplayMode('only'); });

    // 开关
    on('tgAuto', 'click', function () {
      cfg.autoOn = !cfg.autoOn; saveCfg(); syncSheet(); syncPanel();
      toast('自动翻译已' + (cfg.autoOn ? '开启' : '关闭'));
    });
    on('tgForce', 'click', function () {
      const here = normHost(location.hostname);
      if (!here) return;
      if (siteIn(cfg.autoSites, here)) {
        cfg.autoSites = cfg.autoSites.filter(function (h) { return h !== here; });
        toast('已取消强制翻译本站');
      } else {
        cfg.autoSites.push(here);
        cfg.neverSites = cfg.neverSites.filter(function (h) { return h !== here; });
        toast('本站已加入强制翻译');
      }
      saveCfg(); syncSheet(); syncPanel();
    });
    on('tgSel', 'click', function () {
      cfg.selOn = !cfg.selOn; saveCfg(); syncSheet();
      if (!cfg.selOn) hideSelBtn();
      toast('划词翻译已' + (cfg.selOn ? '开启' : '关闭'));
    });
    on('tgBall', 'click', function () {
      cfg.ball = !cfg.ball; saveCfg();
      elBall.style.display = cfg.ball ? 'flex' : 'none';
      syncSheet();
      if (!cfg.ball) { closeSheet(); toast('悬浮球已隐藏，可从脚本菜单打开面板'); }
    });

    // 底部动作
    on('btnSaveSite', 'click', function () {
      const here = normHost(location.hostname);
      if (!here) return;
      cfg.neverSites = cfg.neverSites.filter(function (h) { return h !== here; });
      if (!siteIn(cfg.autoSites, here)) cfg.autoSites.push(here);
      saveCfg(); syncSheet(); syncPanel();
      toast('已保存到本站：' + here);
    });
    on('btnBanSite', 'click', function () {
      const here = normHost(location.hostname);
      if (!here) return;
      cfg.autoSites = cfg.autoSites.filter(function (h) { return h !== here; });
      if (!siteIn(cfg.neverSites, here)) cfg.neverSites.push(here);
      saveCfg(); syncSheet(); syncPanel();
      toast('已在此站点停用自动翻译');
    });
    on('btnClearCache', 'click', function () {
      cache = {}; cacheDirty = true; flushCache();
      toast('缓存已清空'); syncSheet(); syncPanel();
    });

    // 文本翻译
    on('textGo', 'click', function () {
      const txt = normalize($('textIn').value);
      const out = $('textOut');
      if (!txt) { toast('先输入要翻译的文字'); return; }
      out.classList.add('on');
      out.textContent = '翻译中…';
      translateMany([txt]).then(function (res) {
        out.textContent = res[0] || '（没有结果）';
        syncSheet();
      }).catch(function (e) {
        out.textContent = '失败：' + (e && e.message ? e.message : e);
      });
    });
    on('textClear', 'click', function () {
      $('textIn').value = '';
      $('textOut').textContent = '';
      $('textOut').classList.remove('on');
    });

    // ---- 高级设置 ----
    on('close', 'click', closePanel);
    shadow.querySelectorAll('#pg-home .item').forEach(function (it) {
      it.addEventListener('click', function () { showPage(it.getAttribute('data-go')); });
    });
    shadow.querySelectorAll('.back').forEach(function (b) {
      b.addEventListener('click', function () { showPage(b.getAttribute('data-back') || 'home'); });
    });
    // 搜索框：只在用户自己聚焦并输入时过滤，自动填充的内容一律忽略
    let searching = false;
    const searchEl = $('search');
    searchEl.addEventListener('focus', function () { searching = true; });
    searchEl.addEventListener('blur', function () {
      searching = false;
      if (searchEl.value && !searching) { /* 保留用户输入 */ }
    });
    searchEl.addEventListener('input', function () {
      if (!searching || shadow.activeElement !== searchEl) { resetSearch(); return; }
      applySearch(searchEl.value);
    });
    on('llmEye', 'click', function () {
      const k = $('llmKey');
      const masked = k.classList.toggle('masked');
      $('llmEye').textContent = masked ? '显示' : '隐藏';
    });
    on('llmClr', 'click', function () {
      $('llmKey').value = '';
      cfg.llm.key = '';
      saveCfg(); syncPanel();
      toast('API Key 已清空');
    });
    on('llmKey', 'input', function () {
      // 输入时立刻清洗并落盘，免得改了不切焦点就丢
      const v = cleanKey(this.value);
      if (v !== this.value) this.value = v;
      cfg.llm.key = v; saveCfg();
    });

    on('engine', 'change', function (e) { setEngine(e.target.value); });
    on('lang', 'change', function (e) {
      cfg.targetLang = e.target.value; saveCfg(); syncSheet(); syncPanel();
      if (state.running) { stopPageTranslate(); startPageTranslate(); }
    });
    on('mode', 'change', function (e) { setDisplayMode(e.target.value); });

    on('llmPreset', 'change', function (e) {
      const p = LLM_PRESETS[e.target.value];
      cfg.llm.preset = e.target.value;
      if (p) {
        if (p.baseUrl) cfg.llm.baseUrl = p.baseUrl;
        if (p.model) cfg.llm.model = p.model;
      }
      saveCfg(); syncPanel(); syncSheet();
      toast('已切换到 ' + (p ? p.name : '自定义') + '，填上 API Key 即可');
    });
    on('llmKey', 'change', function (e) {
      cfg.llm.key = cleanKey(e.target.value); e.target.value = cfg.llm.key;
      saveCfg(); syncPanel(); syncSheet();
    });
    on('llmModel', 'change', function (e) {
      cfg.llm.model = e.target.value.trim(); saveCfg(); syncPanel();
    });
    on('llmBase', 'change', function (e) {
      cfg.llm.baseUrl = e.target.value.trim(); saveCfg(); syncPanel();
    });
    on('llmTest', 'click', function () {
      const tip = $('llmTip');
      // 以输入框里的当前值为准，避免改了没触发 change 就用旧值测试
      cfg.llm.baseUrl = String($('llmBase').value || '').trim();
      cfg.llm.model = String($('llmModel').value || '').trim();
      cfg.llm.key = cleanKey($('llmKey').value);
      $('llmKey').value = cfg.llm.key;
      cfg.llm.preset = $('llmPreset').value;
      saveCfg();
      if (!cfg.llm.key) { tip.textContent = '还没填 API Key'; return; }
      const pre0 = LLM_PRESETS[cfg.llm.preset] || {};
      const needSk = /DeepSeek|OpenAI|硅基|Kimi|智谱|通义|Groq|OpenRouter/i.test(pre0.name || '');
      if (needSk && !/^sk-[A-Za-z0-9]/.test(cfg.llm.key)) {
        tip.textContent = '提示：' + pre0.name + ' 的 Key 一般以 sk- 开头（当前是 "' + cfg.llm.key.slice(0, 6) + '…"，尾号 ' + cfg.llm.key.slice(-4) + '），请确认没有贴错或被浏览器自动填充。';
        return;
      }
      tip.textContent = '正在测试 ' + (LLM_PRESETS[cfg.llm.preset] || {}).name + ' …';
      const savedEngine = cfg.engine;
      cfg.engine = 'llm';
      llmTranslate('Hello, this is a connection test.', cfg.targetLang).then(function (out) {
        tip.textContent = '连接成功 · 模型 ' + cfg.llm.model + '：' + out.slice(0, 60);
      }).catch(function (e) {
        const pn = (LLM_PRESETS[cfg.llm.preset] || {}).name || 'LLM';
        tip.textContent = '连接失败 · ' + pn + ' · ' + (e && e.message ? e.message : e);
      }).then(function () { cfg.engine = savedEngine; });
    });

    on('autoSw', 'click', function () {
      cfg.autoOn = !cfg.autoOn;
      saveCfg(); syncPanel(); syncSheet();
      toast('自动翻译已' + (cfg.autoOn ? '开启' : '关闭'));
    });
    on('siteToggle', 'click', function () {
      const here = normHost(location.hostname);
      if (!here) return;
      if (siteIn(cfg.autoSites, here)) {
        cfg.autoSites = cfg.autoSites.filter(function (h) { return h !== here; });
        toast('已移出强制名单：' + here);
      } else {
        cfg.autoSites.push(here);
        cfg.neverSites = cfg.neverSites.filter(function (h) { return h !== here; });
        toast('已加入强制名单：' + here);
      }
      cfg.autoSites = cfg.autoSites.map(normHost).filter(Boolean);
      saveCfg(); syncPanel(); syncSheet();
    });
    on('siteSave', 'click', function () {
      applySiteList(parseSiteText($('autoList').value));
    });
    on('siteExport', 'click', exportSiteList);
    on('siteImport', 'click', importSiteList);

    on('clearCache', 'click', function () {
      cache = {}; cacheDirty = true; flushCache();
      toast('缓存已清空'); syncPanel(); syncSheet();
    });
    on('resetBall', 'click', function () {
      cfg.ballPos = { edge: 'right', pos: 0.55 };
      saveCfg();
      if (elBall) {
        elBall.style.transition = 'left .18s ease, top .18s ease';
        placeBall();
        setTimeout(function () { if (elBall) elBall.style.transition = ''; }, 240);
      }
      toast('悬浮球位置已重置');
    });
    on('hideBall', 'click', function () {
      cfg.ball = false; saveCfg();
      elBall.style.display = 'none';
      closePanel();
      toast('悬浮球已隐藏，可从脚本菜单打开面板');
    });

    on('bubClose', 'click', function () { elBubble.style.display = 'none'; });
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
      if (!cfg.selOn) { hideSelBtn(); return; }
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
        GM_registerMenuCommand('翻译面板', openSheet);
        GM_registerMenuCommand('高级设置', function () { openPanel('home'); });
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
