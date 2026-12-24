# gh-star-tags 项目

本项目存放面向手机浏览器的 Violentmonkey / Tampermonkey 用户脚本。

> H5 视频工具箱已迁出到独立仓库：`https://github.com/Apingkk/h5-video-tools-mobile`，不再在本仓库维护。

## 目录

- `gh-star-tags.user.js`：GitHub 星标仓库标签分类，支持坚果云 WebDAV 同步
- `bing-skip-app-dialog.user.js`：必应移动端搜索点结果直达网页，跳过「继续…/打开必应应用」弹窗
- `clip-guard.user.js`：拦截网页静默写入系统剪贴板
- `page-translate.user.js`：整页双语翻译（滚到哪翻到哪）+ 动态菜单跟随 + 划词即译，引擎可选 Google / 微软 / 自填 LLM
- `linkify-text-urls.user.js`：纯文本网址自动转可点击链接（用户自写，@author Doubao）
- `bing-rewards.user.js`：微软 Rewards 每日任务（改写自 huaisha2049 的同名脚本，`@license GPL-3.0-or-later`）
- `README.md`、`LICENSE`（MIT）、`.gitignore`

本地工作副本在 `/storage/emulated/0/EtaProjects/coolapk/gh-star-tags-repo/`，改动后同步一份到本目录。

## 版本号约定

- 只能递增，格式 `主.次.修订`（如 `2.6.1`）。
- **小改动 / 修复 / 微调**：只累加最后一位，`2.6.1` → `2.6.2` → `2.6.3` …
- **大功能加入**：进位到第二位，`2.6.1` → `2.7.0`（修订位归零）。
- 每个小版本都发布 GitHub Release：tag 规则 `<脚本名>-v<版本>`，如 `gh-star-tags-v2.6.2`、`bing-skip-app-dialog-v1.0.1`，附件为对应的 `.user.js`。
- 只保留最新版脚本，不保留 v1/v2 多份副本，不建 archive 目录。

## README 与更新日志

- **README 只写「当前功能说明」**，不再逐条罗列每次更新内容，也不在首页堆更新日志列表。
- 更新说明只写在 **GitHub Releases 的发布声明**里（正文列出该版本改动），README 的「更新说明」一节只保留 Releases 链接。
- 首页表格、功能列表保持稳定描述；新增功能直接并入对应功能的描述句子里，不写成「新版本新增 XXX」。

### 更新日志写法

- 发布说明和 commit message 写「做了什么」，不复述聊天过程，也不写谁提的需求、谁遇到的场景。
- 用 新增 / 修复 / 改进 / 优化 / 移除 这类客观表述，按小节归类，每条一行动词开头；实现细节可附反引号标识符（如 `topRect`、`h5mt_cfg_v2`）。
- 不必刻意回避日常用词，读起来自然就行；只要不是「帮你修了」「按你说的改了」这种对话口气。
- 只写用户可见的变更与关键内部修复，不逐条抄 commit。

## 远程仓库

- GitHub：`https://github.com/Apingkk/gh-star-tags`（分支 `main`）
- raw 地址：
  - `https://raw.githubusercontent.com/Apingkk/gh-star-tags/main/gh-star-tags.user.js`
  - `https://raw.githubusercontent.com/Apingkk/gh-star-tags/main/bing-skip-app-dialog.user.js`
- 推送工具：`python3 /root/.config/gh_push.py Apingkk/gh-star-tags main "<commit msg>" <files...>`
- 发布工具：`python3 /root/.config/gh_release.py Apingkk/gh-star-tags <tag> "<标题>" <说明文件.md> <附件...>`
- Token 存于 Linux 环境的 `/root/.config/gh_token`（Contents: write）。

## 约定

- 用户脚本为个人自用、AI 辅助生成，`@description` 结尾保留「｜AI 生成的自用脚本」，`@author` 为 `Eta (AI 生成)`。
- 修改后运行 `node --check` 校验语法。
- 用户说“不发布新版、直接合并”时：只 push 到 main，不新建 Release，但 `@version` 仍要递增（否则暴力猴不会提示更新）。
