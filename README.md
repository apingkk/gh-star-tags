# GitHub 星标分类（标签管理）

> 本人自用的用户脚本，由 AI 生成，按需取用；不保证长期维护，改版适配可能滞后。

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

六个针对手机浏览器的 Violentmonkey / Tampermonkey 脚本（外加已迁出的 H5 视频工具箱，见文末）：

| 脚本 | 安装 | 作用 |
| --- | :---: | --- |
| **H5 视频工具箱（手机版）** | [📥 点击安装](https://raw.githubusercontent.com/Apingkk/h5-video-tools-mobile/main/h5-video-tools-mobile.user.js) | 已迁移到独立仓库 [Apingkk/h5-video-tools-mobile](https://github.com/Apingkk/h5-video-tools-mobile)：接管站点播放器 / 选集线路 / 清晰度 / 手势 / 画中画 / 当前视频信息 |
| **GitHub 星标分类（标签管理）** | [📥 点击安装](https://raw.githubusercontent.com/Apingkk/gh-star-tags/main/gh-star-tags.user.js) | 给 GitHub 星标仓库打标签，恢复 Star Lists 加入列表入口，支持坚果云 WebDAV 同步 |
| **必应：点结果直达网页** | [📥 点击安装](https://raw.githubusercontent.com/Apingkk/gh-star-tags/main/bing-skip-app-dialog.user.js) | 跳过「继续…/打开必应应用」弹窗，点搜索结果直接进网页 |
| **网页剪贴板写入拦截** | [📥 点击安装](https://raw.githubusercontent.com/Apingkk/gh-star-tags/main/clip-guard.user.js) | 拦掉网页往系统剪贴板静默塞推广口令，黑白名单可切换、可导入导出 |
| **网页翻译（双语对照）** | [📥 点击安装](https://raw.githubusercontent.com/Apingkk/gh-star-tags/main/page-translate.user.js) | 滚到哪翻到哪的整页双语翻译，动态菜单跟随翻译，划词即译，可选 Google / 微软 / 自填 LLM |
| **纯文本网址自动转链接** | [📥 点击安装](https://raw.githubusercontent.com/Apingkk/gh-star-tags/main/linkify-text-urls.user.js) | 把页面里裸露的网址变成可点链接，中文标点处自动截断 |
| **微软 Rewards 每日任务** | [📥 点击安装](https://raw.githubusercontent.com/Apingkk/gh-star-tags/main/bing-rewards.user.js) | 自动完成微软 Rewards 每日搜索与活动，随机词库、间隔与暂停可配（GPL-3.0） |

> 点击「📥 点击安装」会打开脚本源码文件；如果装了 Violentmonkey / Tampermonkey，页面会直接弹出安装确认。
> 没装的话先装脚本管理器：[Violentmonkey](https://violentmonkey.github.io/) · [Tampermonkey](https://www.tampermonkey.net/)

---

---

<details open>
<summary><strong>一、GitHub 星标分类（标签管理）</strong></summary>

<details open>
<summary><strong>功能</strong></summary>

- **仓库页一键打标**：仓库页右下角出现 `🏷 打标签` 按钮，点开选标签；没有的标签直接输入新建。已打标签时按钮显示当前标签。
- **仓库页「▾ 加入列表」**：GitHub 移动端网页去掉了 Star 旁的列表入口，这里在仓库页 Star 按钮右侧补回一个 `▾` 分裂按钮，点开勾选自己的 Star Lists 即可保存（走 GitHub 自己的 `/lists` 表单，不需要 token）。
- **左侧垂直标签树**：屏幕左缘的 `🏷` 把手可上下 / 左右拖动（位置会记住，设置里可重置）；点一下从左侧滑出侧栏，列出所有标签，点标签展开该分类下的仓库列表，点仓库在新标签页打开。
- **侧栏常用入口**：侧栏顶部提供 ⭐ 星标仓库、⑂ 复刻仓库、📁 我的仓库、🛠 开发者设置 四个链接。
- **排序**：侧栏右上角 `⇅`，在标签列表上方内联展开排序面板（默认顺序 / 字母排序 + 反转顺序）。
- **管理面板**：筛选、搜索、扫描本页星标、编辑 / 移除仓库标签。
- **⚙ 设置**：备份（导出 / 导入 JSON）、坚果云 WebDAV 同步、标签管理（排序 / 改名 / 删除 / 新建）。
- **深浅色自适应**：跟随系统 `prefers-color-scheme` 自动切换白 / 夜配色。
- **移动端适配**：浮层在 Shadow DOM 里，支持 GitHub Turbo 无刷新切换。

</details>

<details open>
<summary><strong>安装</strong></summary>

1. 浏览器装 [Violentmonkey](https://violentmonkey.github.io/)（或 Tampermonkey）。
2. 点这里安装 → **[📥 安装 星标分类脚本](https://raw.githubusercontent.com/Apingkk/gh-star-tags/main/gh-star-tags.user.js)**
3. 首次同步时脚本管理器会询问是否允许访问 `dav.jianguoyun.com`，选允许。

</details>

<details open>
<summary><strong>使用</strong></summary>

1. 打开你自己的星标页 `https://github.com/stars`（或任意列出仓库的页面）。
2. 点右下角 `🏷 星标分类`（或侧栏底部 `🏷 管理`）→ `扫描本页星标`，页面上的仓库会进入本地列表。
3. 挨个点 `编辑` 加标签（比如 `ai`、`android`、`cli`）。
4. 以后在任意仓库页，右下角 `🏷 打标签` 可以直接给它加标签。
5. 找仓库：点屏幕左缘 `🏷` 打开垂直标签侧栏，点标签展开该分类的仓库；或打开管理面板按标签筛选、搜索。
6. 侧栏底部 `🏷 管理` 是右下角悬浮按钮的开关；`⚙ 设置` 里放备份、同步和标签管理。

</details>

<details open>
<summary><strong>坚果云同步</strong></summary>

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

</details>

<details open>
<summary><strong>隐私</strong></summary>

- 标签数据只存在本机用户脚本管理器（GM 存储）里。
- 只有主动点同步时才会访问你填的 WebDAV 地址；账号密码只存本机，不会写进同步到云端的 JSON。
- 不加载外部脚本，不发统计埋点。

</details>

<details open>
<summary><strong>已知限制</strong></summary>

- 数据在用户脚本管理器的存储里，换浏览器 / 卸载扩展会丢，请定期点 `导出 JSON` 或同步。
- GitHub 改版时仓库页的星标按钮选择器可能需要更新
  （当前适配 `#repo-stars-counter-star`、`form[action$="/star"] button`）。
- 坚果云 WebDAV 要求父目录已存在；脚本遇到 404/409 会先 MKCOL 建目录再重试。
- 侧栏在窄屏会以抽屉形式盖住页面，点遮罩或「收起」关闭；宽屏时可一直展开。
- 侧栏仓库列表按标签分组；同一仓库属于多个标签时会在各组重复出现（符合预期）。
- 颜色跟随系统 `prefers-color-scheme`；GitHub 网页里手动切换主题但系统未切换时，浮层颜色可能和网页主题不一致。

</details>

</details>

---

<details open>
<summary><strong>二、必应：点结果直达网页（跳过「继续…」弹窗）</strong></summary>

<details open>
<summary><strong>功能</strong></summary>

移动端必应（`cn.bing.com` / `www.bing.com`）搜索结果页点击结果时，不再弹出
「继续…　Microsoft 必应应用｜浏览器」的底部弹窗，直接打开目标网页。

- 把必应的跳转包装链接（`/ck/a?...&u=a1<base64>`）还原成真实地址后直接跳转
- 在页面捕获阶段就拦掉点击事件，弹窗根本不会出现
- 兜底：万一弹窗已经渲染出来，MutationObserver 会自动把它移除并解除滚动锁定
- 站内链接（搜索、图片、视频、分页等 `bing.com/search…`）不拦截，交还给必应

</details>

<details open>
<summary><strong>安装</strong></summary>

- 点这里安装 → **[📥 安装 必应直达脚本](https://raw.githubusercontent.com/Apingkk/gh-star-tags/main/bing-skip-app-dialog.user.js)**

</details>

<details open>
<summary><strong>说明</strong></summary>

- 只影响网页内的跳转弹窗；如果弹窗是系统级的「用必应应用打开 / 用浏览器打开」选择器，用户脚本管不到。
- 必应 DOM 改版时选择器（`#b_results`、`.b_algo`）可能要跟着改。

</details>

</details>

---

<details open>
<summary><strong>三、网页剪贴板写入拦截</strong></summary>

<details open>
<summary><strong>功能</strong></summary>

拦掉百度、哔哩哔哩、知乎、网盘等站点在页面加载或点击时，静默往系统剪贴板写入推广口令 / 分享文案的行为。

- 在 `document-start` 阶段接管 `navigator.clipboard.writeText` / `write`、`document.execCommand('copy' | 'cut')`，并在捕获阶段拦截 `copy` 事件（含隐藏 textarea 选区、合成事件）
- **黑名单模式**（默认）：名单内严格拦截；名单外只拦「没有用户手势」的自动写入
- **白名单模式**：名单内完全放行；名单外严格拦截
- 严格拦截下，手动选词复制照常放行；站内「复制链接」之类的脚本按钮会一起被拦
- **内置默认名单**：百度、神马、搜狗、360 搜索、B 站 / b23.tv、微博、知乎、小红书、豆瓣、头条、抖音、快手、淘宝天猫、京东、拼多多、123 云盘、夸克网盘、阿里云盘、蓝奏云系列，只写主域，子域自动匹配

</details>

<details open>
<summary><strong>安装</strong></summary>

- 点这里安装 → **[📥 安装 剪贴板拦截脚本](https://raw.githubusercontent.com/Apingkk/gh-star-tags/main/clip-guard.user.js)**
- 浏览器用 Edge / Chrome 时，把脚本管理器的注入模式设成 **Instant（即时）**，否则首屏脚本会先跑、拦不住

</details>

<details open>
<summary><strong>使用</strong></summary>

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

</details>

<details open>
<summary><strong>说明与限制</strong></summary>

- 拦截发生在页面层：App 内嵌 WebView、或跳转 App 时由 App 自己写剪贴板的情况管不到，那得靠系统的剪贴板访问提醒
- 页面在脚本注入之前就缓存了原函数引用的话会漏掉（概率低）
- 需要脚本管理器支持 `GM_getValue` / `GM_setValue` 与脚本菜单（Tampermonkey、Violentmonkey 均可）

</details>

</details>

---

<details open>
<summary><strong>四、网页翻译（双语对照）</strong></summary>

<details open>
<summary><strong>功能</strong></summary>

整页双语翻译：点一下悬浮球开始（也可开自动翻译，进页面时检查语言不是目标语言就自己开始），滚到哪翻到哪，原文保留、译文跟在段落后面（也可切到只显示译文）；后加载的内容和展开的菜单也会自动跟上。

- **瀑布流翻译**：用 `IntersectionObserver` 靠近视口才发请求，滚到才翻，不会一次性把整页文本发完
- **动态内容跟随**：`MutationObserver` 盯着新插入的节点，折叠菜单、二级三级目录、点击展开的列表都会跟着翻
- **划词即译**：选中文字后旁边冒出一个「翻译」气泡按钮，点开显示译文，译文可以滚动看长句
- **悬浮球**：可拖动，松手自动吸附到最近的边（左 / 右 / 上 / 下），位置记住、缩放后仍贴边；单击开关本页翻译，长按开设置面板（`缓存与数据` 页可重置位置）
- **自动翻译（按页面语言判断）**：打开页面后检测页面语言（`<html lang>` + 正文文字占比），不是目标语言才自动开始翻译，已经是中文的页面不会动；可关掉，也能用站点例外名单强制 \/ 排除某些站点（`!` 前缀表示不自动翻译），名单可导出 \/ 导入 JSON
- **面板**：点悬浮球或长按出底部抽屉——「本页翻译 / 文本翻译」两个页签，站点卡片 + 圆形的「文A」翻译按钮，引擎 chips（Microsoft / Google / DeepSeek / 更多），样式切换（双语对照 / 仅译文 / 段落下方 / 行内追加），四个开关（自动翻译 / 强制本站 / 划词翻译 / 悬浮球），底部是「保存到本站 / 在此站停用 / 清除缓存」
- **文本翻译**：抽屉第二页签，粘贴任意文字直接翻译，不依赖页面
- **高级设置**：抽屉右上角 ⚙ 进入，按「通用 / 服务与接口」分组（概览、译文显示、自动翻译、服务配置、缓存与数据），点进去是二级页，顶部带搜索过滤
- **多语言自动识别**：后端自动判断源语言，译成设定语言；默认简体中文，可切繁體、English、日本語、한국어、Русский、Français、Deutsch、Español
- **三种译文显示方式**：
  - `段落下方`（默认）：整段翻译成一块，左侧细竖线标记，字号略小于原文
  - `行内追加`：译文另起一行弱化显示，适合目录、短标签
  - `仅译文`：隐藏原文，译文顶替原位置，沿用原段落的字号、行高与段间距（不会比原文小）
- **本地缓存**：翻译过的句子存本机 GM 存储，最多 600 条，滚回去不重发请求；设置里可一键清空
- **自己的密钥只存本地**：API Key 存在脚本管理器里，不上传、不写进脚本源码

</details>

<details open>
<summary><strong>安装</strong></summary>

- 点这里安装 → **[📥 安装 网页翻译脚本](https://raw.githubusercontent.com/Apingkk/gh-star-tags/main/page-translate.user.js)**
- 首次使用会请求访问翻译接口的域名权限（`@connect *` 以便填入自建 LLM 端点），脚本管理器弹窗点允许

</details>

<details open>
<summary><strong>翻译引擎</strong></summary>

面板里三选一：

| 引擎 | 说明 |
| --- | --- |
| Google（免配置） | 走公共 `translate_a` 接口，不用填密钥，响应快；属于非官方接口，可能被限流或失效，建议配合代理 |
| 微软 Edge（免配置） | 走 Edge 翻译的公共接口，不用填密钥，支持一次请求批量翻译多段，适合长文 |
| LLM（AI 翻译） | 各家官方 OpenAI 兼容接口已预置，选服务商 + 填自己的 API Key 即可 |

LLM 服务商预置（`服务配置 → LLM 服务商`，选中后 Base URL 与默认模型自动填好，只需填 Key）：

| 服务商 | Base URL | 默认模型 |
| --- | --- | --- |
| DeepSeek | `https://api.deepseek.com/v1` | `deepseek-flash` |
| OpenAI | `https://api.openai.com/v1` | `gpt-5.4-nano` |
| Google Gemini | `https://generativelanguage.googleapis.com/v1beta/openai` | `gemini-3.8-flash` |
| 通义千问 | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `qwen3.7-flash` |
| 智谱 GLM | `https://open.bigmodel.cn/api/paas/v4` | `glm-4.7-flash` |
| Kimi 月之暗面 | `https://api.moonshot.cn/v1` | `kimi-k2.6` |
| 硅基流动 | `https://api.siliconflow.cn/v1` | `deepseek-ai/DeepSeek-V3.2` |
| Groq | `https://api.groq.com/openai/v1` | `llama-3.3-70b-versatile` |
| OpenRouter | `https://openrouter.ai/api/v1` | `deepseek/deepseek-chat` |
| Ollama 本地 | `http://127.0.0.1:11434/v1` | `qwen3:8b` |
| 自定义 | 自己填 | 自己填 |

模型名都能手动改；填完 Key 点「测试连接」会发一句 `Hello, this is a connection test.` 验证。Key 输入框默认掩码显示，右侧「显示」可核对已填内容、「清空」可清掉重填；测试失败时提示里带服务商名与 Key 尾号，方便判断是不是贴错了别家的 Key。

Google 和微软是免密钥公共接口，有失效风险；长期稳定建议用预置 LLM。

</details>

<details open>
<summary><strong>使用</strong></summary>

1. 打开任意外文网页（移动浏览器建议先开「桌面网站模式」）。
2. 点右下角悬浮球直接开始翻译本页（球变绿）；再点一次停止并还原页面。
3. 长按悬浮球弹出底部抽屉：点卡片上的「文A」也能开关翻译，chips 换引擎，下面切样式和开关。
4. 抽屉右上角 ⚙ 进高级设置，在「服务配置」里选 LLM 服务商、填 API Key、点「测试连接」。
5. 手指拖选任意文字，松开后选区旁出现「翻译」，点一下看译文气泡（划词翻译可在抽屉里关掉）。
6. 悬浮球被隐藏后，从脚本管理器的脚本菜单里选「翻译面板」或「高级设置」重新打开。

</details>

<details open>
<summary><strong>已知限制</strong></summary>

- Google / 微软接口为非官方公共接口，可能被限流、需要代理或随时失效，失效时换引擎即可
- 段落下方模式会在段落后面插一个译文块；页面容器是 `flex` / `grid` 时布局可能被影响，此时切换到行内追加
- 仅译文模式会把原文块 `display:none` 藏起来，极少数靠原文字符数算布局的站点可能错位，切回其他模式即可恢复
- 只处理主文档，`iframe` 里的内容不翻译
- 译文按整个块翻译，跨段落的长句可能被拆成两段译文
- 同页面结构强依赖的选择器较少，但个别站点的特殊 DOM（如 canvas 渲染文本）无法翻译
- 自动翻译只在进入页面时判断一次，手动停止后本次不会自动重开；页面语言识别靠 `lang` 属性加正文文字占比，个别中英混排页面可能判错，可用站点例外强制或排除

</details>

</details>

---

<details open>
<summary><strong>五、纯文本网址自动转可点击链接</strong></summary>

<details open>
<summary><strong>功能</strong></summary>

扫描页面里的纯文本网址，把它们变成可点击的链接；中文正文里的裸链接也能正确截断。

- 识别 `http(s)://`、`www.` 开头的裸网址，生成 `target=_blank` + `rel=noopener` 的链接
- 遇到中文标点（`，。、；：？！` 等）、破折号自动截断，不会把后面的注释文字带进链接
- 跳过 `A` / `SCRIPT` / `STYLE` / `CODE` / `PRE` / `INPUT` / `TEXTAREA` / `SELECT` / `BUTTON` 以及译文块（`.pt-trans`、`.pt-orig`、`[translate="no"]`）
- `MutationObserver` 跟随新插入的节点，动态加载的内容同样生效

</details>

<details open>
<summary><strong>安装</strong></summary>

- 点这里安装 → **[📥 安装 纯文本网址转链接脚本](https://raw.githubusercontent.com/Apingkk/gh-star-tags/main/linkify-text-urls.user.js)**

</details>

<details open>
<summary><strong>已知限制</strong></summary>

- 只处理文本节点，`canvas` / 图片里的链接不处理
- 若页面自己也做链接化（或已有脚本改过同一段文本），以最后插入的为准

</details>

</details>

---

<details open>
<summary><strong>六、微软 Rewards 每日任务（自用版）</strong></summary>

<details open>
<summary><strong>功能</strong></summary>

自动完成 Microsoft Rewards 的每日搜索与活动，改写自 huaisha2049 的「Microsoft Bing Rewards每日任务脚本」（GPL-3.0）。

- 搜索任务：按每日随机顺序的词库逐条搜索，每条前带随机等待，每 N 条插入一次长暂停，标题栏显示 `[已搜/目标]` 进度
- 每日活动：搜索完成后自动进 Rewards 面板，逐个打开当天活动链接（每个停留数秒后回面板），最多打开若干条
- 进度全程存 GM 存储，不再用 `sessionStorage`，`www.bing.com` 跳 `cn.bing.com` 不会丢进度
- 词库：内置约 120 条中文查询词，可用百度热搜在线补充（失败自动回落内置），支持自定义词库 JSON 导入导出
- 菜单：开始／停止／今日进度、搜索次数、随机间隔、长暂停、自动开始开关、热搜词库开关、词库导入导出、重置今日状态

</details>

<details open>
<summary><strong>安装</strong></summary>

- 点这里安装 → **[📥 安装 微软 Rewards 每日任务脚本](https://raw.githubusercontent.com/Apingkk/gh-star-tags/main/bing-rewards.user.js)**

</details>

<details open>
<summary><strong>使用</strong></summary>

- 打开任意 Bing 页面，在油猴菜单里点「▶ 开始今日任务」，之后页面会自动连续搜索并在结束后进 Rewards 面板
- 中途想停：菜单「■ 停止今日任务」
- 手机浏览器算作移动搜索（每日上限一般 20 次），PC 搜索配额需要桌面浏览器完成

</details>

<details open>
<summary><strong>声明与限制</strong></summary>

- 属于自动化刷积分，违反 Microsoft Rewards 服务条款，搜索频率与词库重复会被风控，可能当日不计分或清零积分，自行权衡
- 每日活动多为需要人工作答的测验，本脚本只负责打开页面，不自动答题，能否计分取决于页面本身
- 面板结构改版后活动链接可能找不到，此时会直接收尾，不影响搜索任务

</details>

</details>

---

<details open>
<summary><strong>更新说明</strong></summary>

每个版本的改动都记录在 [Releases](https://github.com/Apingkk/gh-star-tags/releases) 页面（含更新日志与可下载的 `.user.js` 附件），本 README 只描述当前功能，不再逐条罗列更新。

</details>

<details open>
<summary><strong>目录</strong></summary>

```
gh-star-tags.user.js              GitHub 星标分类（标签管理）
bing-skip-app-dialog.user.js      必应：点结果直达网页
clip-guard.user.js                网页剪贴板写入拦截
page-translate.user.js            网页翻译（双语对照）
linkify-text-urls.user.js         纯文本网址自动转链接
bing-rewards.user.js              微软 Rewards 每日任务（GPL-3.0）
README.md
LICENSE
```

</details>

<details open>
<summary><strong>声明</strong></summary>

- 脚本为本人自用，由 AI 辅助生成，代码供参考，按现状提供。
- 数据归用户自己，脚本不采集、不上传任何信息（WebDAV 同步只在你配置的账户间进行）。

</details>

<details open>
<summary><strong>License</strong></summary>

MIT（见 [LICENSE](LICENSE)）

</details>

<details open>
<summary><strong>已迁出的脚本</strong></summary>

H5 视频工具箱（手机版）自 v3.8.1 起迁到独立仓库 **[Apingkk/h5-video-tools-mobile](https://github.com/Apingkk/h5-video-tools-mobile)**，安装地址：

- https://raw.githubusercontent.com/Apingkk/h5-video-tools-mobile/main/h5-video-tools-mobile.user.js

v3.8.0 及更早的版本记录仍留在本仓库的 Releases 里。

</details>
