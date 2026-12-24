// ==UserScript==
// @name         微软 Rewards 每日任务（自用版）
// @namespace    eta.bingrewards
// @version      1.0.0
// @description  自动完成 Microsoft Rewards 每日搜索与活动：进度跨域全程走 GM 存储不丢、间隔与暂停可配、随机词库内置并可用百度热搜补充、词库可导入导出｜改写自 huaisha2049 的「Microsoft Bing Rewards每日任务脚本」（GPL-3.0）｜AI 生成的自用脚本
// @author       Eta (AI 生成)
// @match        *://www.bing.com/*
// @match        *://cn.bing.com/*
// @match        *://bing.com/*
// @match        *://rewards.bing.com/*
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        GM_xmlhttpRequest
// @connect      top.baidu.com
// @license      GPL-3.0-or-later
// @homepageURL  https://github.com/Apingkk/gh-star-tags
// @supportURL   https://github.com/Apingkk/gh-star-tags/issues
// @downloadURL  https://raw.githubusercontent.com/Apingkk/gh-star-tags/main/bing-rewards.user.js
// @updateURL    https://raw.githubusercontent.com/Apingkk/gh-star-tags/main/bing-rewards.user.js
// ==/UserScript==

(function () {
  'use strict';

  const CFG_KEY = 'bing_rewards_cfg_v1';
  const STATE_KEY = 'bing_rewards_state_v1';
  const REWARDS = 'https://rewards.bing.com/dashboard';
  const HOT_API = 'https://top.baidu.com/api/board?platform=wise&tab=realtime';

  const DEFAULT_CFG = {
    searchCount: 20,   // 每日搜索次数（手机端算移动搜索，通常上限 20 次）
    delayMin: 15,      // 每次搜索前随机等待下限（秒）
    delayMax: 45,      // 上限（秒）
    pauseEvery: 5,     // 每搜 N 次插入一次长暂停，0 = 不暂停
    pauseSec: 300,     // 长暂停时长（秒）
    actWait: 12,       // 打开每日活动后停留时长（秒）
    maxActivity: 10,   // 每日最多打开的活动数
    maxRunMin: 60,     // 单轮总时长上限（分钟），超时自动收尾
    autoStart: false,  // 打开 bing 时自动开始
    useHot: true,      // 用百度热搜补充当日词库（失败自动回落内置词库）
    extraWords: []     // 自己导入/追加的词
  };

  const WORDS = [
    '今天的天气怎么样', '附近好吃的火锅店', '红烧肉的家常做法', '番茄炒蛋怎么做', '空气炸锅食谱大全',
    '减脂餐一周食谱', '电饭煲蛋糕做法', '凉拌黄瓜怎么做好吃', '咖啡和茶哪个更提神', '酸奶什么时候喝最好',
    'Python 列表推导式', 'JavaScript async await 原理', 'Linux 查看端口占用', 'git 撤销最近一次提交',
    '正则表达式 匹配手机号', 'SQL 分组统计 用法', 'Docker 常用命令', 'Markdown 表格语法',
    'VS Code 常用快捷键', 'Nginx 反向代理配置', '大理旅游攻略', '成都周边三日游', '北京秋天去哪玩',
    '上海博物馆推荐', '杭州一日游路线', '厦门鼓浪屿怎么玩', '西安美食地图', '青岛看海最佳季节',
    '拉萨高原反应预防', '长沙夜宵推荐', '空气质量指数怎么算', '熬夜后怎么补觉', '跑步膝盖疼怎么办',
    '久坐腰疼拉伸动作', '血压正常范围', '每天喝多少水合适', '耳机听久了耳朵痛', '肩周炎锻炼方法',
    '近视手术有哪些类型', '体检报告怎么看', '新手养猫注意事项', '猫粮怎么挑', '狗狗掉毛严重怎么办',
    '多肉植物怎么养活', '绿萝叶子发黄', '乌龟冬天怎么养', '仓鼠饲养指南', '鱼缸换水频率',
    '发财树浇水频率', '薄荷怎么养才旺盛', '乒乓球的发球技巧', '羽毛球拍怎么选', '篮球运球训练方法',
    '游泳换气技巧教学', '马拉松新手训练计划', '跳绳每天多少个', '瑜伽入门动作', '八段锦教学',
    '跑步机配速怎么调', '健身增肌吃什么', '红楼梦人物关系', '三体剧情梳理', '唐诗三百首背诵方法',
    '苏轼的词有哪些', '明朝那些事儿读后感', '历史的温度值得看吗', '悬疑小说推荐', '科幻电影推荐',
    '纪录片推荐', '航拍中国拍摄地', '手机续航变差怎么办', '电池健康度怎么看', 'Wi-Fi 速度慢怎么排查',
    '路由器放在哪信号好', '蓝牙耳机连不上', '屏幕烧屏怎么避免', '手机拍照构图技巧', '延时摄影怎么拍',
    '照片压缩不损坏画质', '手机清理内存', '车险怎么买划算', '新能源车保养周期', '自驾游行前检查',
    '胎压多少合适', '驾驶证换证流程', '高铁儿童票标准', '机票退改签规则', '护照办理需要什么',
    '签证材料清单', '个税专项附加扣除', 'Excel 数据透视表', 'PPT 排版技巧', '考研数学复习计划',
    '英语四级单词量', '雅思口语题库', '托福写作模板', '初级会计备考顺序', '行测答题技巧',
    '教师资格证笔试时间', '历史大事年表', '红烧排骨怎么做', '如何提高睡眠质量', '室内除湿方法',
    '牛仔裤怎么洗不褪色', '白衬衫发黄怎么办', '不锈钢锅烧黑怎么洗', '青花瓷的历史', '五行相生相克',
    '象棋开局技巧', '围棋官子技巧', '怎么挑西瓜', '空调温度开多少合适', '冰箱异味怎么去除'
  ];

  /* ==================== 配置与状态 ==================== */

  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function today() {
    const d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function randInt(a, b) {
    const lo = Math.min(a, b), hi = Math.max(a, b);
    return Math.floor(Math.random() * (hi - lo + 1)) + lo;
  }
  function hex(len) {
    const chars = '0123456789ABCDEF';
    let s = '';
    for (let i = 0; i < len; i++) s += chars[Math.floor(Math.random() * 16)];
    return s;
  }
  function toast(msg) {
    try {
      const el = document.createElement('div');
      el.textContent = msg;
      el.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483647;' +
        'max-width:80vw;padding:10px 16px;border-radius:10px;font:14px/1.5 sans-serif;' +
        'background:rgba(20,20,20,.88);color:#fff;box-shadow:0 4px 16px rgba(0,0,0,.3);';
      (document.body || document.documentElement).appendChild(el);
      setTimeout(() => { try { el.remove(); } catch (e) {} }, 4000);
    } catch (e) {}
  }

  let CFG = loadCfg();
  function loadCfg() {
    let o = null;
    try { o = JSON.parse(GM_getValue(CFG_KEY, '')); } catch (e) {}
    const cfg = Object.assign({}, DEFAULT_CFG);
    if (o && typeof o === 'object') {
      Object.keys(DEFAULT_CFG).forEach((k) => {
        if (o[k] === undefined || o[k] === null) return;
        if (k === 'extraWords') {
          if (Array.isArray(o[k])) cfg[k] = o[k].filter((w) => typeof w === 'string' && w.trim()).map((w) => w.trim());
        } else if (typeof o[k] === typeof DEFAULT_CFG[k]) {
          cfg[k] = o[k];
        }
      });
    }
    return cfg;
  }
  function saveCfg() {
    try { GM_setValue(CFG_KEY, JSON.stringify(CFG)); } catch (e) {}
  }

  function loadState() {
    let s = null;
    try { s = JSON.parse(GM_getValue(STATE_KEY, '')); } catch (e) {}
    const fresh = {
      date: today(), count: 0, phase: 'idle', actVisited: [], actDone: false,
      returnPending: false, hot: [], hotDate: '', startedAt: 0
    };
    if (!s || typeof s !== 'object' || s.date !== today()) return fresh;
    return Object.assign(fresh, {
      count: Number(s.count) || 0,
      phase: ['idle', 'search', 'activity', 'done', 'stopped'].indexOf(s.phase) !== -1 ? s.phase : 'idle',
      actVisited: Array.isArray(s.actVisited) ? s.actVisited : [],
      actDone: !!s.actDone,
      returnPending: !!s.returnPending,
      hot: Array.isArray(s.hot) ? s.hot : [],
      hotDate: s.hotDate || '',
      startedAt: Number(s.startedAt) || 0
    });
  }
  function saveState(s) {
    try { GM_setValue(STATE_KEY, JSON.stringify(s)); } catch (e) {}
  }

  /* ==================== 词库 ==================== */

  function daySeed(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // 当天固定的乱序词库：同一天各页面结果一致，换天自动变序
  function buildPool(s) {
    const all = WORDS.concat(CFG.extraWords || [], s.hot || []);
    const seen = Object.create(null);
    const uniq = [];
    all.forEach((w) => {
      const t = String(w || '').trim();
      if (!t || seen[t]) return;
      seen[t] = 1;
      uniq.push(t);
    });
    const rnd = mulberry32(daySeed(s.date));
    for (let i = uniq.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const t = uniq[i]; uniq[i] = uniq[j]; uniq[j] = t;
    }
    return uniq;
  }
  function pickWord(s, index) {
    const pool = buildPool(s);
    if (!pool.length) return 'Microsoft Rewards';
    return pool[index % pool.length];
  }

  function fetchHotWords(cb) {
    try {
      GM_xmlhttpRequest({
        method: 'GET',
        url: HOT_API,
        timeout: 8000,
        onload(res) {
          const words = [];
          try {
            const data = JSON.parse(res.responseText || '{}');
            const cards = (data && data.data && data.data.cards) || [];
            cards.forEach((c) => {
              (c.content || []).forEach((item) => {
                const w = item && (item.word || item.query);
                if (typeof w === 'string' && w.length >= 2 && w.length <= 20) words.push(w.trim());
              });
            });
          } catch (e) {}
          cb(words.slice(0, 30));
        },
        onerror() { cb([]); },
        ontimeout() { cb([]); }
      });
    } catch (e) { cb([]); }
  }

  /* ==================== 搜索流程 ==================== */

  function showProgress(s) {
    try {
      if (!document.title) return;
      if (s.phase === 'search') {
        document.title = '[' + s.count + '/' + CFG.searchCount + '] ' + document.title.replace(/^\[[^\]]*\]\s*/, '');
      }
    } catch (e) {}
  }

  function continueSearch(s) {
    if (s.phase !== 'search') return;
    if (s.startedAt && Date.now() - s.startedAt > CFG.maxRunMin * 60000) {
      finishRun(s, '超时收尾');
      return;
    }
    if (s.count >= CFG.searchCount) {
      s.phase = 'activity';
      s.actDone = false;
      s.returnPending = false;
      saveState(s);
      location.href = REWARDS + '?auto=1&t=' + Date.now();
      return;
    }
    const word = pickWord(s, s.count);
    const url = 'https://www.bing.com/search?q=' + encodeURIComponent(word) +
      '&form=' + hex(4) + '&cvid=' + hex(32);
    let wait = randInt(CFG.delayMin, CFG.delayMax) * 1000;
    if (CFG.pauseEvery > 0 && s.count > 0 && s.count % CFG.pauseEvery === 0) {
      wait += CFG.pauseSec * 1000;
    }
    s.count += 1;
    saveState(s);
    showProgress(s);
    setTimeout(() => { location.href = url; }, wait);
  }

  /* ==================== 每日活动 ==================== */

  function collectActivities() {
    const out = [];
    const bad = /(\/refer|referral|signin|sign-in|signup|sign-up|privacy|terms|settings|dashboard|pointsbreakdown|redeem|about|help|support|mobileapp)/i;
    const good = /(quiz|poll|challenge|activity|earn|search\?q=|\+10|\+5|奖励|活动|测验|问答|积分|打卡)/i;
    document.querySelectorAll('a[href]').forEach((a) => {
      const href = a.href || '';
      if (!/^https?:\/\//i.test(href)) return;
      if (bad.test(href)) return;
      const text = (a.textContent || '').replace(/\s+/g, ' ').trim();
      if (!text || text.length > 60) return;
      if (!good.test(href + ' ' + text)) return;
      out.push(a);
    });
    return out;
  }

  function doNextActivity(s) {
    if (s.actDone) return;
    const links = collectActivities();
    let next = null;
    for (let i = 0; i < links.length; i++) {
      const h = links[i].href;
      if (s.actVisited.indexOf(h) === -1) { next = links[i]; break; }
    }
    if (!next || s.actVisited.length >= CFG.maxActivity) {
      finishRun(s, '搜索与活动均已完成');
      return;
    }
    s.actVisited.push(next.href);
    s.returnPending = true;
    saveState(s);
    toast('正在打开第 ' + s.actVisited.length + ' 个活动，' + CFG.actWait + ' 秒后返回');
    setTimeout(() => { location.href = next.href; }, 2000);
  }

  function finishRun(s, why) {
    s.phase = 'done';
    s.actDone = true;
    s.returnPending = false;
    saveState(s);
    try { document.title = '✓ ' + why + ' ' + document.title.replace(/^\[[^\]]*\]\s*/, ''); } catch (e) {}
    toast('Rewards 任务已完成（今日搜索 ' + s.count + ' 次）');
  }

  /* ==================== 启动 / 停止 ==================== */

  function preparePool(s, done) {
    if (!CFG.useHot || s.hotDate === s.date) { done(); return; }
    fetchHotWords((words) => {
      if (words && words.length) {
        const st = loadState();
        st.hot = words;
        st.hotDate = st.date;
        saveState(st);
      }
      done();
    });
  }

  function startTask() {
    const s = loadState();
    s.count = 0;
    s.phase = 'search';
    s.actVisited = [];
    s.actDone = false;
    s.returnPending = false;
    s.startedAt = Date.now();
    saveState(s);
    preparePool(s, () => {
      const st = loadState();
      if (st.phase !== 'search') return;
      continueSearch(st);
    });
  }

  function stopTask() {
    const s = loadState();
    s.phase = 'stopped';
    s.returnPending = false;
    saveState(s);
    toast('已停止今日任务，刷新后不再接管页面');
  }

  /* ==================== 页面入口 ==================== */

  function main() {
    const s = loadState();
    const host = (location.hostname || '').toLowerCase();
    const isBing = /(^|\.)bing\.com$/.test(host);
    if (!isBing) return;
    const isRewards = host === 'rewards.bing.com';
    const isDash = isRewards && (location.pathname === '/' || location.pathname.indexOf('/dashboard') === 0);
    const isSearch = /\/search\/?$/.test(location.pathname) || location.pathname.indexOf('/search') === 0;

    // 自动开始（只在当天尚未开始时触发一次）
    if (CFG.autoStart && s.phase === 'idle') {
      startTask();
      return;
    }

    // 活动页停留后回 dashboard
    if (s.phase === 'activity' && s.returnPending && !isDash) {
      setTimeout(() => {
        const st = loadState();
        st.returnPending = false;
        saveState(st);
        location.href = REWARDS + '?auto=1&t=' + Date.now();
      }, CFG.actWait * 1000);
      return;
    }

    if (isDash) {
      if (s.phase === 'activity' && !s.actDone) doNextActivity(s);
      return;
    }

    if (isSearch) {
      if (s.phase !== 'search' || !s.count) return;
      continueSearch(s);
      return;
    }

    // bing 首页（及非搜索页）继续搜索阶段
    if (s.phase === 'search') continueSearch(s);
  }

  /* ==================== 菜单 ==================== */

  function pickNumber(title, cur, min, max) {
    const v = prompt(title + '（' + min + '–' + max + '，当前 ' + cur + '）', String(cur));
    if (v === null) return null;
    const n = parseInt(v, 10);
    if (!(n >= min && n <= max)) { alert('输入无效，需在 ' + min + '–' + max + ' 之间'); return null; }
    return n;
  }

  function exportWords() {
    const data = { format: 'bing-rewards-words', version: 1, words: CFG.extraWords };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bing-rewards-words-' + today() + '.json';
    a.style.display = 'none';
    (document.body || document.documentElement).appendChild(a);
    try { a.click(); } catch (e) {}
    setTimeout(() => { try { a.remove(); URL.revokeObjectURL(url); } catch (e) {} }, 10000);
    toast('已触发词库下载（共 ' + CFG.extraWords.length + ' 条）');
  }

  function importWords() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json,text/plain';
    input.style.display = 'none';
    input.addEventListener('change', () => {
      const f = input.files && input.files[0];
      if (!f) { try { input.remove(); } catch (e) {} return; }
      const reader = new FileReader();
      reader.onload = () => {
        try { input.remove(); } catch (e) {}
        let data;
        try { data = JSON.parse(String(reader.result || '')); } catch (e) { alert('不是有效的 JSON 文件'); return; }
        const arr = Array.isArray(data) ? data : (data && Array.isArray(data.words) ? data.words : null);
        if (!arr) { alert('文件里没有找到 words 列表'); return; }
        const words = arr.filter((w) => typeof w === 'string' && w.trim()).map((w) => w.trim());
        if (!words.length) { alert('词库为空'); return; }
        if (!confirm('导入 ' + words.length + ' 条，覆盖当前自定义词库（' + CFG.extraWords.length + ' 条）？')) return;
        CFG.extraWords = words;
        saveCfg();
        toast('词库已导入，共 ' + words.length + ' 条');
      };
      reader.readAsText(f);
    });
    (document.body || document.documentElement).appendChild(input);
    input.click();
  }

  function registerMenus() {
    if (typeof GM_registerMenuCommand !== 'function') return;

    GM_registerMenuCommand('▶ 开始今日任务', startTask);
    GM_registerMenuCommand('■ 停止今日任务', stopTask);
    GM_registerMenuCommand('今日进度', () => {
      const s = loadState();
      alert('日期：' + s.date + '\n阶段：' + s.phase +
        '\n已搜索：' + s.count + ' / ' + CFG.searchCount +
        '\n已开活动：' + s.actVisited.length + ' / ' + CFG.maxActivity);
    });
    GM_registerMenuCommand('设置：每日搜索次数', () => {
      const n = pickNumber('每日搜索次数（手机端算移动搜索，一般 20）', CFG.searchCount, 1, 30);
      if (n === null) return;
      CFG.searchCount = n; saveCfg(); toast('已设为 ' + n + ' 次');
    });
    GM_registerMenuCommand('设置：搜索间隔（秒）', () => {
      const lo = pickNumber('随机间隔下限（秒）', CFG.delayMin, 5, 300);
      if (lo === null) return;
      const hi = pickNumber('随机间隔上限（秒）', CFG.delayMax, lo, 600);
      if (hi === null) return;
      CFG.delayMin = lo; CFG.delayMax = hi; saveCfg(); toast('间隔已设为 ' + lo + '–' + hi + ' 秒');
    });
    GM_registerMenuCommand('设置：长暂停', () => {
      const every = pickNumber('每搜索几次插入长暂停（0 = 不暂停）', CFG.pauseEvery, 0, 20);
      if (every === null) return;
      let sec = CFG.pauseSec;
      if (every > 0) {
        sec = pickNumber('长暂停时长（秒，建议 300–900）', CFG.pauseSec, 30, 1800);
        if (sec === null) return;
      }
      CFG.pauseEvery = every; CFG.pauseSec = sec; saveCfg();
      toast(every > 0 ? '每 ' + every + ' 次暂停 ' + sec + ' 秒' : '已关闭长暂停');
    });
    GM_registerMenuCommand('切换：自动开始 开/关', () => {
      CFG.autoStart = !CFG.autoStart; saveCfg();
      toast('自动开始已' + (CFG.autoStart ? '开启' : '关闭'));
    });
    GM_registerMenuCommand('切换：百度热搜补充词库 开/关', () => {
      CFG.useHot = !CFG.useHot; saveCfg();
      toast('热搜词库已' + (CFG.useHot ? '开启' : '关闭'));
    });
    GM_registerMenuCommand('词库：导出 JSON', exportWords);
    GM_registerMenuCommand('词库：导入 JSON', importWords);
    GM_registerMenuCommand('词库：清空自定义', () => {
      if (!confirm('清空自定义词库（' + CFG.extraWords.length + ' 条）？')) return;
      CFG.extraWords = []; saveCfg(); toast('已清空自定义词库');
    });
    GM_registerMenuCommand('重置今日状态', () => {
      if (!confirm('清除今日搜索计数与活动记录？')) return;
      GM_setValue(STATE_KEY, '');
      toast('已重置，可重新开始');
    });
  }

  /* ==================== 初始化 ==================== */

  registerMenus();
  try { main(); } catch (e) { console.warn('[bing-rewards] 执行出错', e); }
})();
