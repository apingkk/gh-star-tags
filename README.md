# GitHub 星标分类（标签管理）

> 本人自用的用户脚本，由 AI 生成，按需取用；不保证长期维护，改版适配可能滞后。

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

两个针对手机浏览器的 Violentmonkey / Tampermonkey 脚本：

| 脚本 | 安装 | 作用 |
| --- | :---: | --- |
| **GitHub 星标分类（标签管理）** | [📥 点击安装](https://raw.githubusercontent.com/Apingkk/gh-star-tags/main/gh-star-tags.user.js) | 给 GitHub 星标仓库打标签，支持坚果云 WebDAV 同步 |
| **必应：点结果直达网页** | [📥 点击安装](https://raw.githubusercontent.com/Apingkk/gh-star-tags/main/bing-skip-app-dialog.user.js) | 跳过「继续…/打开必应应用」弹窗，点搜索结果直接进网页 |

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

## 更新说明

每个版本的改动都记录在 [Releases](https://github.com/Apingkk/gh-star-tags/releases) 页面（含更新日志与可下载的 `.user.js` 附件），本 README 只描述当前功能，不再逐条罗列更新。

## 目录

```
gh-star-tags.user.js           GitHub 星标分类（标签管理）
bing-skip-app-dialog.user.js   必应：点结果直达网页
README.md
LICENSE
```

## 声明

- 脚本为本人自用，由 AI 辅助生成，代码供参考，按现状提供。
- 数据归用户自己，脚本不采集、不上传任何信息（WebDAV 同步只在你配置的账户间进行）。

## License

MIT（见 [LICENSE](LICENSE)）
