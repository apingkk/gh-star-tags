# GitHub 星标分类（标签管理）

> 本人自用的用户脚本，由 AI 生成，按需取用；不保证长期维护，改版适配可能滞后。

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

五个针对手机浏览器的 Violentmonkey / Tampermonkey 脚本：

| 脚本 | 安装 | 作用 |
| --- | :---: | --- |
| **GitHub 星标分类（标签管理）** | [📥 点击安装](https://raw.githubusercontent.com/Apingkk/gh-star-tags/main/gh-star-tags.user.js) | 给 GitHub 星标仓库打标签，支持坚果云 WebDAV 同步 |
| **必应：点结果直达网页** | [📥 点击安装](https://raw.githubusercontent.com/Apingkk/gh-star-tags/main/bing-skip-app-dialog.user.js) | 跳过「继续…/打开必应应用」弹窗，点搜索结果直接进网页 |
| **网页剪贴板写入拦截** | [📥 点击安装](https://raw.githubusercontent.com/Apingkk/gh-star-tags/main/clip-guard.user.js) | 拦掉网页往系统剪贴板静默塞推广口令，黑白名单可切换、可导入导出 |
| **H5 视频工具箱（手机版）** | [📥 点击安装](https://raw.githubusercontent.com/Apingkk/gh-star-tags/main/h5-video-tools-mobile.user.js) | 手机触屏向：悬浮球 + 双击手势，网页全屏自动横屏、倍速记忆、截图、画中画、缩放裁剪、媒体地址提取与下载 |
| **HTML5 视频播放工具（自用修复版）** | [📥 点击安装](https://raw.githubusercontent.com/Apingkk/gh-star-tags/main/html5-video-player-fork.user.js) | 桌面 / 外接键盘向：xinggsf 原版 v2.0.2（MIT）的修复副本，修了 8 处 bug，功能全保留 |

> 点击「📥 点击安装」会打开脚本源码文件；如果装了 Violentmonkey / Tampermonkey，页面会直接弹出安装确认。
> 没装的话先装脚本管理器：[Violentmonkey](https://violentmonkey.github.io/) · [Tampermonkey](https://www.tampermonkey.net/)

---

## 一、GitHub 星标分类（标签管理）

### 功能

- **仓库页一键打标**：仓库页右下角出现 `🏷 打标签` 按钮，点开选标签；没有的标签直接输入新建。已打标签时按钮显示当前标签。
- **左侧垂直标签树**：屏幕左缘的 `🏷` 把手可上下 / 左右拖动（位置会记住，设置里可重置）；点一下从左侧滑出侧栏，列出所有标签，点标签展开该分类下的仓库列表，点仓库在新标签页打开。
- **侧栏常用入口**：侧栏顶部提供 ⭐ 星标仓库、⑂ 复刻仓库、📁 我的仓库、🛠 开发者设置 四个链接。
- **排序**：侧栏右上角 `⇅`，在标签列表上方内联展开排序面板（默认顺序 / 字母排序 + 反转顺序）。
- **管理面板**：筛选、搜索、扫描本页星标、编辑 / 移除仓库标签。
- **⚙ 设置**：备份（导出 / 导入 JSON）、坚果云 WebDAV 同步、标签管理（排序 / 改名 / 删除 / 新建）。
- **深浅色自适应**：跟随系统 `prefers-color-scheme` 自动切换白 / 夜配色。
- **移动端适配**：浮层在 Shadow DOM 里，支持 GitHub Turbo 无刷新切换。

### 安装

1. 浏览器装 [Violentmonkey](https://violentmonkey.github.io/)（或 Tampermonkey）。
2. 点这里安装 → **[📥 安装 星标分类脚本](https://raw.githubusercontent.com/Apingkk/gh-star-tags/main/gh-star-tags.user.js)**
3. 首次同步时脚本管理器会询问是否允许访问 `dav.jianguoyun.com`，选允许。

### 使用

1. 打开你自己的星标页 `https://github.com/stars`（或任意列出仓库的页面）。
2. 点右下角 `🏷 星标分类`（或侧栏底部 `🏷 管理`）→ `扫描本页星标`，页面上的仓库会进入本地列表。
3. 挨个点 `编辑` 加标签（比如 `ai`、`android`、`cli`）。
4. 以后在任意仓库页，右下角 `🏷 打标签` 可以直接给它加标签。
5. 找仓库：点屏幕左缘 `🏷` 打开垂直标签侧栏，点标签展开该分类的仓库；或打开管理面板按标签筛选、搜索。
6. 侧栏底部 `🏷 管理` 是右下角悬浮按钮的开关；`⚙ 设置` 里放备份、同步和标签管理。

### 坚果云同步

1. 网页版坚果云 → 头像 → **账户信息 → 安全选项 → 应用密码**，新建一个应用密码。
2. 侧栏底部 `⚙ 设置` → 坚果云 WebDAV 同步：
   - WebDAV 地址默认 `https://dav.jianguoyun.com/dav/gh-star-tags.json`（填目录也行，脚本自动补文件名）
   - 账号：坚果云登录邮箱
   - 应用密码：上一步生成的那串（**不是登录密码**）
3. `上传到云端` / `从云端下载（覆盖本地）` / `合并同步`（日常推荐）。

数据格式就是一份 JSON：

```json
{
  "tags": ["ai", "android"],
  "map": {
    "owner/repo": ["ai", "android"]
  }
}
```

### 隐私

- 标签数据只存在本机用户脚本管理器（GM 存储）里。
- 只有主动点同步时才会访问你填的 WebDAV 地址；账号密码只存本机，不会写进同步到云端的 JSON。
- 不加载外部脚本，不发统计埋点。

### 已知限制

- 数据在用户脚本管理器的存储里，换浏览器 / 卸载扩展会丢，请定期点 `导出 JSON` 或同步。
- GitHub 改版时仓库页的星标按钮选择器可能需要更新
  （当前适配 `#repo-stars-counter-star`、`form[action$="/star"] button`）。
- 坚果云 WebDAV 要求父目录已存在；脚本遇到 404/409 会先 MKCOL 建目录再重试。
- 侧栏在窄屏会以抽屉形式盖住页面，点遮罩或「收起」关闭；宽屏时可一直展开。
- 侧栏仓库列表按标签分组；同一仓库属于多个标签时会在各组重复出现（符合预期）。
- 颜色跟随系统 `prefers-color-scheme`；GitHub 网页里手动切换主题但系统未切换时，浮层颜色可能和网页主题不一致。

---

## 二、必应：点结果直达网页（跳过「继续…」弹窗）

### 功能

移动端必应（`cn.bing.com` / `www.bing.com`）搜索结果页点击结果时，不再弹出
「继续…　Microsoft 必应应用｜浏览器」的底部弹窗，直接打开目标网页。

- 把必应的跳转包装链接（`/ck/a?...&u=a1<base64>`）还原成真实地址后直接跳转
- 在页面捕获阶段就拦掉点击事件，弹窗根本不会出现
- 兜底：万一弹窗已经渲染出来，MutationObserver 会自动把它移除并解除滚动锁定
- 站内链接（搜索、图片、视频、分页等 `bing.com/search…`）不拦截，交还给必应

### 安装

- 点这里安装 → **[📥 安装 必应直达脚本](https://raw.githubusercontent.com/Apingkk/gh-star-tags/main/bing-skip-app-dialog.user.js)**

### 说明

- 只影响网页内的跳转弹窗；如果弹窗是系统级的「用必应应用打开 / 用浏览器打开」选择器，用户脚本管不到。
- 必应 DOM 改版时选择器（`#b_results`、`.b_algo`）可能要跟着改。

---

## 三、网页剪贴板写入拦截

### 功能

拦掉百度、哔哩哔哩、知乎、网盘等站点在页面加载或点击时，静默往系统剪贴板写入推广口令 / 分享文案的行为。

- 在 `document-start` 阶段接管 `navigator.clipboard.writeText` / `write`、`document.execCommand('copy' | 'cut')`，并在捕获阶段拦截 `copy` 事件（含隐藏 textarea 选区、合成事件）
- **黑名单模式**（默认）：名单内严格拦截；名单外只拦「没有用户手势」的自动写入
- **白名单模式**：名单内完全放行；名单外严格拦截
- 严格拦截下，手动选词复制照常放行；站内「复制链接」之类的脚本按钮会一起被拦
- **内置默认名单**：百度、神马、搜狗、360 搜索、B 站 / b23.tv、微博、知乎、小红书、豆瓣、头条、抖音、快手、淘宝天猫、京东、拼多多、123 云盘、夸克网盘、阿里云盘、蓝奏云系列，只写主域，子域自动匹配

### 安装

- 点这里安装 → **[📥 安装 剪贴板拦截脚本](https://raw.githubusercontent.com/Apingkk/gh-star-tags/main/clip-guard.user.js)**
- 浏览器用 Edge / Chrome 时，把脚本管理器的注入模式设成 **Instant（即时）**，否则首屏脚本会先跑、拦不住

### 使用

在脚本管理器的扩展面板里点本脚本的菜单，有六项：

| 菜单 | 作用 |
| --- | --- |
| 切换黑名单 / 白名单模式 | 在「名单内拦」和「名单内放行」之间切换 |
| 添加站点到名单… | 批量输入域名（空格 / 逗号 / 换行分隔），自动归一化 `www.`、协议、路径 |
| 移除名单中的站点… | 弹出当前名单并批量删除 |
| 导出名单（下载 JSON） | 生成 `clip-guard-sites-YYYY-MM-DD.json` 并触发浏览器下载 |
| 导入名单（选择本地文件） | 选本地 JSON 覆盖当前名单，可同时套用文件里的模式 |
| 恢复内置默认名单 | 回到 35 项默认名单 + 黑名单模式 |

名单改动后需刷新页面生效。名单文件格式：

```json
{
  "format": "clip-guard-sites",
  "version": 1,
  "mode": "blacklist",
  "sites": ["baidu.com", "bilibili.com"]
}
```

也兼容纯数组 `["a.com", "b.com"]`。

### 说明与限制

- 拦截发生在页面层：App 内嵌 WebView、或跳转 App 时由 App 自己写剪贴板的情况管不到，那得靠系统的剪贴板访问提醒
- 页面在脚本注入之前就缓存了原函数引用的话会漏掉（概率低）
- 需要脚本管理器支持 `GM_getValue` / `GM_setValue` 与脚本菜单（Tampermonkey、Violentmonkey 均可）

---

## 四、H5 视频工具箱（手机版）

### 功能

面向手机触屏、完全不依赖键盘的视频增强。默认在 B站、YouTube、抖音、爱奇艺、优酷、芒果TV、腾讯视频、微博、AcFun、西瓜视频、头条、咪咕视频、虎牙、斗鱼、Twitch、TED、Vimeo 等站点启用；其它站点可在面板或菜单里加入启用列表。

- **悬浮球**：可上下左右拖动并记住位置，点一下弹出底部面板 —— 播放/暂停、±5 秒、倍速 ±0.1 并记住、截图、画中画、下一集、缩放 / 重置缩放、裁剪填充、媒体地址、站点设置。
- **双击手势**：双击视频左 1/3 快退 5 秒、中间切网页全屏、右 1/3 快进 5 秒。YouTube 页不拦截（交给原生双击）。
- **双指捏合**：1–4 倍缩放 + 平移；横屏旋转后手势方向自动换算。
- **网页全屏自动横屏**：竖屏进入网页全屏时用 CSS 把播放舞台旋转 90° 呈横屏，把手机物理转到横屏后自动取消旋转；同时尝试 `screen.orientation.lock('landscape')`。面板另有「⛶ 全屏」按钮走 `requestFullscreen` + 锁横屏，兼容性最好。
- **裁剪填充**：网页全屏时 `object-fit: cover` 去掉黑边（面板里开关）。
- **媒体地址**：`document-start` 拦截 `fetch` / `XMLHttpRequest.open`，Resource Timing 兜底；B站额外解析 `__playinfo__` 的 DASH 视频/音频轨与 durl。每条可复制 / 新窗口打开 / 下载（B站自动带 Referer）。
- **站点开关**：内置默认白名单 + 自定义启用列表 / 排除列表；未启用站点只挂一个「在此站点启用」菜单，不做任何注入。
- **零依赖**：不加载 Vue / jQuery / 任何外部脚本；UI 全在 Shadow DOM 里，样式与站点隔离。

### 安装

- 点这里安装 → **[📥 安装 H5 视频工具箱（手机版）](https://raw.githubusercontent.com/Apingkk/gh-star-tags/main/h5-video-tools-mobile.user.js)**

### 已知限制

- YouTube 是 MSE 流，拿不到直链，面板里只会显示未捕获；下 YouTube 用 yt-dlp。
- 抓到的 `.m3u8` / `.mpd` 直接“下载”只能得到播放列表文本，不是视频文件；B站 DASH 是音视频分离两轨，下载完需自行合并（或用 yt-dlp / ffmpeg）。
- 截图对 MSE 播放（B站 / YouTube）通常可用；跨域直链 mp4 且无 CORS 时 canvas 被污染会提示失败。
- 双击手势会盖掉页面原生双击（YouTube 除外）。
- 「网页全屏」的 CSS 旋转依赖 `position: fixed` 舞台，个别站点外壳结构变化时需要补 `STAGE_SEL`。

---

## 五、HTML5 视频播放工具（自用修复版）

xinggsf 的 [HTML5视频播放工具](https://greasyfork.org/zh-CN/scripts/30545) v2.0.2（MIT）的本地修复副本。`@name` / `@namespace` 已改、并去掉了 `@downloadURL` / `@updateURL`，不会和 Greasy Fork 原版互相覆盖。原版功能（视频截图、画中画、缓存视频、万能网页全屏、全套键盘快捷键、30+ 站点适配表）全部保留。

### 与手机版的分工

| | 本修复版（原版血统） | H5 视频工具箱（手机版） |
| --- | --- | --- |
| 交互 | 键盘快捷键（方向键 / 空格 / 回车 / P / I / M / N …） | 悬浮球 + 双击 + 双指捏合 |
| 匹配 | 桌面域名（`www.bilibili.com`、`www.youtube.com` …）+ `*/play*` | 所有域名，按站点开关决定是否注入 |
| 适合 | 桌面浏览器 / 平板外接键盘 | 手机浏览器（Edge / Chrome 手机版） |
| 依赖 | Vue 2 + jQuery（jsdelivr） | 无 |

> 两个都装在手机上时，同一页面可能都被注入。建议手机只装「H5 视频工具箱（手机版）」，修复版留给桌面 / 键盘场景。

### 相对 v2.0.2 的修改与优化

- **多视频页事件泄漏**：`onIntersection` 里每次滑到新视频都会再注册一个 `bus.$on('switchFP')`，且 `sleep(200)` 没 `await`。改为在 `bindEvent` 里只注册一次并正确 `await`。
- **二次 `bindEvent` 必崩**：`rawProps` 取描述符用 `HTMLMediaElement.prototype`、写回却用了 `HTMLVideoElement.prototype`，还原无效且在 `bindEvent` 二次调用时 `for...of undefined` 抛错。已改为写回 `HTMLMediaElement.prototype` 并加空保护。
- **路由原型链误判**：`router[u]` 判断未用 `hasOwnProperty`，域名专名撞上 `constructor` / `toString` / `valueOf` 时会误命中原型函数并跳过 `app.init()`。已全部换成 `hasOwnProperty`。
- **缓存视频全局覆写 `play`**：原本把 `HTMLMediaElement.prototype.play` 改成永不 resolve 的 Promise，会让页面里所有 `await video.play()` 永久挂起。已改为只拦截当前视频实例，结束即恢复。
- **画中画缺 API 判断**：浏览器没有 `requestPictureInPicture` 时直接 TypeError。已加存在性检查并提示。
- **截图 blob 为 null**：跨域污染时 `canvas.toBlob` 回调拿到 null，`URL.createObjectURL(null)` 抛错。已加判断提示。
- **`goNextMV` 无匹配崩溃**：网址结尾没有数字时 `m[1]` 访问 null。已加 `if (!m) return`。
- **斗鱼空节点**：`.u-specialStateInput` 不存在时 `q(...).checked` 抛错。已判空。

### 安装

- 点这里安装 → **[📥 安装 HTML5 视频播放工具（自用修复版）](https://raw.githubusercontent.com/Apingkk/gh-star-tags/main/html5-video-player-fork.user.js)**

### 说明

- MIT 许可，原作者 xinggsf；脚本头部注释保留了原链接与改动清单。
- 上游新版不会覆盖本地（已去掉 updateURL）；想跟进可对照 Greasy Fork 上的 diff。

---

## 更新说明

每个版本的改动都记录在 [Releases](https://github.com/Apingkk/gh-star-tags/releases) 页面（含更新日志与可下载的 `.user.js` 附件），本 README 只描述当前功能，不再逐条罗列更新。

## 目录

```
gh-star-tags.user.js              GitHub 星标分类（标签管理）
bing-skip-app-dialog.user.js      必应：点结果直达网页
clip-guard.user.js                网页剪贴板写入拦截
h5-video-tools-mobile.user.js     H5 视频工具箱（手机版）
html5-video-player-fork.user.js   HTML5 视频播放工具（自用修复版）
README.md
LICENSE
```

## 声明

- 脚本为本人自用，由 AI 辅助生成，代码供参考，按现状提供。
- 数据归用户自己，脚本不采集、不上传任何信息（WebDAV 同步只在你配置的账户间进行）。

## License

MIT（见 [LICENSE](LICENSE)）
