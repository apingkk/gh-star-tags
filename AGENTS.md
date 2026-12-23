# gh-star-tags 项目

本项目存放两个面向手机浏览器的 Violentmonkey / Tampermonkey 用户脚本。

## 目录

- `gh-star-tags.user.js`：GitHub 星标仓库标签分类，支持坚果云 WebDAV 同步
- `bing-skip-app-dialog.user.js`：必应移动端搜索点结果直达网页，跳过「继续…/打开必应应用」弹窗
- `clip-guard.user.js`：拦截网页静默写入系统剪贴板
- `h5-video-tools-mobile.user.js`：H5 视频工具箱（手机触屏向，悬浮球 + 手势，零依赖）
- `html5-video-player-fork.user.js`：xinggsf 的 HTML5视频播放工具 v2.0.2（MIT）修复副本，键盘向
- `README.md`、`LICENSE`（MIT）、`.gitignore`

本地工作副本在 `/storage/emulated/0/EtaProjects/coolapk/gh-star-tags-repo/`，改动后同步一份到本目录。

## 版本号约定

- 只能递增，格式 `主.次.修订`（如 `2.6.1`）。
- **小改动 / 修复 / 微调**：只累加最后一位，`2.6.1` → `2.6.2` → `2.6.3` …
- **大功能加入**：进位到第二位，`2.6.1` → `2.7.0`（修订位归零）。
- 每个小版本都发布 GitHub Release：tag 规则 `<脚本名>-v<版本>`，如 `gh-star-tags-v2.6.2`、`bing-skip-app-dialog-v1.0.1`、`h5-video-tools-mobile-v1.0.0`、`html5-video-player-fork-v2.0.3`，附件为对应的 `.user.js`。
- 只保留最新版脚本，不保留 v1/v2 多份副本，不建 archive 目录。

## README 与更新日志

- **README 只写「当前功能说明」**，不再逐条罗列每次更新内容，也不在首页堆更新日志列表。
- 更新说明只写在 **GitHub Releases 的发布声明**里（正文列出该版本改动），README 的「更新说明」一节只保留 Releases 链接。
- 首页表格、功能列表保持稳定描述；新增功能直接并入对应功能的描述句子里，不写成「新版本新增 XXX」。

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
