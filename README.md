<!-- github-only -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/hero-dark.svg">
  <img src="assets/hero-light.svg" width="100%" alt="Orbis Open Connector SDK">
</picture>

**简体中文** · [繁體中文](docs/README.zh-TW.md) · [English](docs/README.en.md) · [日本語](docs/README.ja.md) · [한국어](docs/README.ko.md)

<p align="center">
  <a href="https://github.com/hi-orbis/orbis-connector-starter/actions/workflows/validate.yml">Validate CI ↗</a> ·
  <a href="https://github.com/hi-orbis/orbis-connector-starter/actions/workflows/publish.yml">Pages ↗</a>
</p>
<!-- /github-only -->

[在线开发手册](https://hi-orbis.github.io/orbis-connector-starter/?lang=zh-CN) · [更新日志 v1.4.0](CHANGELOG.md) · [Agent Skill](https://hi-orbis.github.io/orbis-connector-starter/?lang=zh-CN#skill) · [Orbis 应用官网](https://orbis.4-ox.com/?lang=zh-CN) · [AI 上下文](https://hi-orbis.github.io/orbis-connector-starter/llms-full.txt) · [公版示范源](https://hi-orbis.github.io/orbis-connector-starter/index.json) · [安全说明](SECURITY.md)

<!-- github-only -->

> **一句话极简上手（交给 AI 写插件 / 移植脚本）**：看不懂文档也没关系——只需复制 `https://github.com/Hi-Orbis/orbis-connector-starter` 发给 **Claude Code、Codex、Cursor、Antigravity 等 AI Agent**，告诉它你要接入的网站、自建 API 或媒体目录，或直接把现有 Python/JS 脚本或自定义流协议交给它适配，即可自动读取 `skills/orbis-plugin-dev/SKILL.md` 与模板（自定义协议与本地流代理参考 `templates/custom-protocol/`），直接使用你的实际来源/脚本完成开发、测试并打包可导入 Android/iOS 双端 Orbis 的 `.zip` 插件。

<!-- /github-only -->

把你有权访问的书库、音视频目录、评分平台或自建服务接入 Orbis。这个独立工具包包含 8 种连接器模板（含 `custom-protocol` 自定义协议与回环流代理模板及 `rating-provider` 通用多平台评分模板）、完整 7 组 `host.*` 离线测试宿主（含 16 MiB 易失内存缓存 `host.cache`、`sm3`、批量非对齐 AES-CTR、回环代理 `proxy()` 及账号同步/多子源隔离测试夹具）和可自托管的订阅构建工具。连接器只提供数据；阅读、播放和进度由 Orbis 管理。

<a id="whats-new"></a>

## 最新更新（v1.4.0 · 对应 Orbis v1.0.0 及以上版本）

- **阅读器段评 / 章评 / 漫画页评统一协议（Way 1）**：`manifest.features` 新增 `"paragraphComments"` 与 `"pageComments"`；新增可选轻量汇总方法 `commentSummary({ itemId, chapterId })` 返回 `{ chapterCount?, paragraphs?, pages? }`；`read()` 段落块与漫画页支持可选 `paraId` / `pageId`（≤ 128 字符，省略时按跳过插图块的 0-based 序号 `"0"`、`"1"`、… 兜底）、内联 `commentCount` 及顶层 `chapterCommentCount`；既有 `reviews` / `postReview` / `likeReview` 统一支持 `paraId` / `paraIndex` / `pageId` / `pageIndex`，新增 `resolveParagraphIds()`、`createReaderCommentsTestHarness()` 与 `smoke.mjs --probe-comments`。
- **通用账号收藏夹、状态同步与条目动作协议（v1.3.0）**：支持 `accountCollections` / `mutateCollection`、`accountSync` / `accountSync:<scope>` + `syncAccountState` 与 `itemActions` / `runItemAction`（15 个白名单图标、`confirmText`/`confirm`、最多 64 项 `picker` 与隐私模式静默拦截）。
- **多子源隔离、换源元数据与发现页线路联动（v1.3.0）**：`manifest.json` / `loginUi()` 声明 `subSources`（`scopeKey`/`origin`）按子源严格隔离凭据，作品附 `subSourceId` 及换源元数据；`settings()` `role: 'line'` 直接联动发现页线路切换，`search()` 支持多维 `filter` / `field` / `authorId` / `tagId`。
- **向后兼容与完整记录**：100% 向后兼容既有 `0.1` 插件；使用段评/页评新能力的插件建议标注要求 **Orbis `v1.0.0+`**（账号扩展要求 `v0.1.3+`，`host.cache` / `sm3` / `proxy()` 要求 `v0.1.2+`），详见 [CHANGELOG.md](CHANGELOG.md)。

## 在 Orbis 中订阅与安装（免费订阅源目录）

我的 → 来源管理 → 订阅源目录 → 右上角「仓库」（插件仓库）→ 输入 HTTPS `index.json` 链接或 `owner/repo` → 订阅 → 选择连接器确认 HTTPS 域名权限并安装（或批量导入）。

官方公版示范订阅地址（自托管时换成自己的部署地址）：

```text
https://hi-orbis.github.io/orbis-connector-starter/index.json
```

订阅只添加目录，安装时逐项确认连接器请求的域名。已有本地 `.zip`？在「我的 → 来源管理 → 安装插件」选择文件并确认权限即可。订阅目录免费，来源自身的账号和访问条件仍然适用。此外，Orbis 原生支持直接导入标准 CMS VOD 接口（`type: 0` XML / `type: 1` JSON，`/provide/vod/`）与纯数据单仓/多仓媒体清单（`sites` / `lives` / `urls` / `storeHouse`），并在 Android 与 iOS 上运行统一的受控 JS 运行时（默认按 `network.origins` 管理网络权限、按插件隔离加密会话且不访问本地文件系统；对接自建协议或局域网服务时可按需开启宽松网络模式）。

## 随包提供的三个连接器

| 连接器 | 可以做什么 | 开始条件 |
| --- | --- | --- |
| [Project Gutenberg 公版经典（示范）](plugins/gutendex/) | 查找在美国属于公有领域的版本。目录优先列出整本 EPUB，也可按纯文本或 HTML 拆分的章节阅读 | 不需要账号 |
| [Internet Archive 公版音频（示范）](plugins/archive-audio/) | 浏览 LibriVox 有声书与明确标记为公版的 Musopen 古典录音，打开曲目并播放 | 不需要账号 |
| [OpenSubsonic / Navidrome（示范）](plugins/subsonic/) | 浏览你获准访问的自建音乐库，播放专辑、歌单或单曲，读取服务端提供的歌词 | 有效的服务器账号；也可使用 [Navidrome 官方公开演示](https://navidrome.org/demo/) |

这三个连接器随本工具包提供，作为示范/参考连接器，不保证更新与持续可用；公版范围以来源标注和您所在地区法律为准。它们在用户主动导入后才在 Orbis 中启用；ZIP 只有代码和清单，不含书籍、录音或任何账号。发行前核对目标地区以及具体版本或录音，不能只按作者或作曲家年代判断。

## 开发导航

| 我想做什么 | 从这里开始 |
| --- | --- |
| 10 分钟跑通第一条内容 | [八种模板与快速上手](docs/TUTORIAL.md#start) · [按需能力表](docs/TUTORIAL.md#features) |
| 读取网页或 API | [选择器、JSON、SSR 与 GBK](docs/TUTORIAL.md#data) |
| 接入账号与播放 | [WebView、扫码与安全验证抽屉](docs/TUTORIAL.md#login) · [镜像、多线路、直播与竖屏视频](docs/TUTORIAL.md#lines) · [加密与同步歌词](docs/TUTORIAL.md#lyrics) |
| 验证和分发 | [测试与排错](docs/TUTORIAL.md#test) · [发布订阅](docs/TUTORIAL.md#publish) · [单文件 .js 兼容](docs/TUTORIAL.md#compat) · [标准 CMS VOD 与纯数据清单](docs/TUTORIAL.md#cms-vod) · [非沙箱模式与自建请求规范](docs/TUTORIAL.md#unrestricted) · [通用多平台评分与口碑插件](docs/TUTORIAL.md#ratings) |
| 查字段和方法签名 | [Orbis 0.1 类型契约](sdk/fanfan.d.ts) · [离线测试宿主](sdk/host-helpers.mjs) · [MIT](LICENSE) |

SDK 代码、模板与开发手册以 [MIT](LICENSE) 协议开源；Orbis 名称、徽标及客户端软件归 Orbis 所有，不在 MIT 商标授权范围内。

## 10 分钟做一个自己的连接器

| 来源提供什么 | 选择模板 | 阅读或播放结果 |
| --- | --- | --- |
| 连载网页或分章 JSON | [novel-html](templates/novel-html/index.js) 或 [novel](templates/novel/index.js) | 按章节返回段落和插图 |
| 整本 EPUB / TXT 书库 | [novel-ebook](templates/novel-ebook/index.js) | 每个版本一个目录项，`read` 返回 `kind: 'ebook'`，原生阅读器打开文件 |
| 逐页图片 | [manga](templates/manga/index.js) | 按页阅读 |
| 视频、直播或音频流 | [video](templates/video/index.js) 或 [audio](templates/audio/index.js) | 按集、直播间或曲目播放，支持实时弹幕与竖屏剧场流 |
| 自定义协议 / 签名加密 API 与回环流代理 | [custom-protocol](templates/custom-protocol/index.js) | 示范 7 组 `host.*` 底层能力（含 `host.cache` 16 MiB 零拷贝字节缓存、`responseCacheKey`、`sm3`、批量非对齐 AES-CTR）与通用本地回环流代理 `proxy()` |
| 第三方评分与口碑平台 | [rating-provider](templates/rating-provider/index.js) | 声明 `features: ["ratings"]` 与 `lookupRating`，支持 5/10/100 分制、星级分布、嵌套短评与多平台并发聚合 |

在本目录用 Node.js 20 或更新版本执行，无需安装 npm 依赖。创建本地插件时将示例域名替换为你的实际目标地址；示例地址没有线上服务。

```sh
npm run create -- --template novel-html --id org.example.books \
  --name "自己的书库" --origin https://books.example.com --out plugins/my-books
# 修改生成目录中的 manifest.json 和 index.js；在 test/ 添加脱敏响应样本。
npm run check
npm test
npm run smoke -- plugins/my-books --query="关键词"
npm run pack -- plugins/my-books my-books.zip
```

`check` 验证官方模板，`test` 运行仓库测试。`smoke` 对指定目录做真网检测：清单与语法 → 列表/搜索 → 详情/封面/目录 → 阅读/解析（线路声明 `proxy` 时自动探测 `HEAD` / `Range` 与 `releaseAfterSend`，声明 `ratings` 时自动执行 `lookupRating`，支持 `--rating-title` / `--rating-year` / `--rating-media` / `--proxy-path`）；联调本地服务或自建 HTTP 协议栈时可加 `--unrestricted`（或 `--no-sandbox`）、`--header` 与 `--cookie`（详见[第 11 章](docs/TUTORIAL.md#unrestricted)与[第 12 章](docs/TUTORIAL.md#ratings)）。只运行审阅过的脚本。想先体验现成示例，可运行 `npm run smoke -- plugins/gutendex --query=Austen`。

## 用 AI 起草连接器

1. **网页聊天 AI**：在文档站点击「复制 AI 开发提示词」，或把 `llms-full.txt` 连同脱敏 HTML / JSON 样本发给 ChatGPT、Claude 或 DeepSeek。
2. **AI 编程助手**：用 Cursor、Claude Code 或 Codex 打开仓库。支持自动加载的助手会读取 [AGENTS.md](AGENTS.md)，其余请手动引用该文件。
3. **命令行**：用 `npm run ai:create` 从样本生成初稿和离线测试。

运行 `npm run docs:build` 后，打开 `_docs/index.html` 即可离线阅读文档和复制提示词。

在桌面 SDK 目录运行以下命令，把模型名和网址换成自己的。先在环境中设置 `ORBIS_AI_API_KEY`，也可设置所选服务的 `OPENAI_API_KEY`、`ANTHROPIC_API_KEY` 或 `GEMINI_API_KEY`。样本、网址和备注会直接发往所选服务；使用获授权、已脱敏的样本。

```sh
npm run ai:create -- --id org.example.books --name "我的书库" --type novel \
  --url https://books.example.com --sample ./public-sample.html \
  --prompt "用目录里的章节标题和链接" --provider openai --model YOUR_MODEL --out ./my-books
```

`--sample` 接受文件或页面 URL；`--type` 支持 novel、comic、video、audio。协议可选 openai、anthropic、gemini。兼容服务可用 `--base-url` 指定接口前缀；请只向你信任的服务提供它自己的密钥。

生成器把网络权限限定为目标站点，写文件前检查清单与 JS 语法。审阅 `my-books/index.js`（`main.js` 指向这个 SDK 入口）与 `test/fixtures/routes.json` 后，运行 `node --test my-books/test/smoke.test.mjs` 测试搜索、详情、章节及阅读／播放。离线宿主不是安全沙箱；生成过程不会自动执行模型写的代码。确认后用 `npm run pack -- my-books` 打包。

App 内的助手只生成可在样本上预览的声明式 JSON 选择规则。需要可执行 JavaScript 的连接器在桌面生成，由开发者审阅、测试和打包。

## 使用 Agent Skill 快速开发

本仓库随附标准 Agent Skill [`orbis-plugin-dev`](skills/orbis-plugin-dev/SKILL.md) 与紧凑参考手册 [`api-cheatsheet.md`](skills/orbis-plugin-dev/references/api-cheatsheet.md)，覆盖 8 种模板初始化、全量 `Plugin` / `Feature` / `host.*` API 速查（含 `host.cache`、`sm3`、批量非对齐 AES-CTR 与回环流代理 `proxy()`）、进阶能力（筛选分组、漫画切片重排、直播弹幕与表情、嵌套回复、多平台评分、登录与验证）以及离线单测与本地冒烟流程。

你也可以在[在线开发手册的 Agent Skill 区块](https://hi-orbis.github.io/orbis-connector-starter/?lang=zh-CN#skill)一键复制 `SKILL.md`，或直接下载打包好的 [orbis-plugin-dev-skill.zip](https://hi-orbis.github.io/orbis-connector-starter/orbis-plugin-dev-skill.zip) 并解压到你使用的编程助手 Skill 目录：

```sh
curl -fsSL https://hi-orbis.github.io/orbis-connector-starter/orbis-plugin-dev-skill.zip -o orbis-plugin-dev-skill.zip
unzip -o orbis-plugin-dev-skill.zip -d ~/.claude/skills/   # 也支持 ~/.codex/skills/、.cursor/skills/、.agents/skills/
```

## 发布自己的订阅

`npm run market:build` 从 `plugins/` 生成 [index.json](index.json) 和 [dist/](dist/) 下的 ZIP；`npm run market:validate` 核对索引、ZIP 结构、清单、大小和 SHA-256。新版本 Orbis 可将相对下载地址解析为订阅站同目录的 HTTPS 资源。要给只支持绝对下载地址的版本提供订阅，构建时传入 `--base-url`。

- **GitHub Pages（推荐）：** Fork 后在 Pages 中选择 GitHub Actions；在 Actions 中运行 **Publish connector subscription**。默认分支为 `main` 时，后续更新会自动构建和部署。
- **Cloudflare Pages：** 使用 `npm run market:build -- --site-dir _site` 构建索引和 ZIP；要同时发布文档，再执行 `npm run docs:build -- --site-dir _site`。输出目录为 `_site`。
- **订阅：** 部署后复制实际站点的 `https://…/index.json`，按上面的安装路径订阅。

[部署步骤及自定义域名配置](docs/TUTORIAL.md#publish) · [贡献指南](CONTRIBUTING.md) · [安全与版权通知](SECURITY.md)

## 使用说明与免责声明

- 本仓库提供中立的跨端客户端扩展接口规范、开发工具与基础模板（类似通用 RSS / OPDS / OpenSubsonic 客户端 SDK），不包含第三方站点内容或商业站点连接器。
- 本仓库公开文档、内置模板与仓库级离线测试使用 `example.com` 占位示例与合成数据；开发者在本地构建或适配自用连接器、自建服务或现有脚本时，直接替换为实际目标地址与协议逻辑即可。
- 连接器运行于用户本地设备；由开发者或第三方自行编写、安装或分发的扩展与订阅目录由对应作者及使用者自行负责并遵守适用条款与访问权限，与本开源项目无隶属或背书关系。如涉及安全或权利通知，请参见 [SECURITY.md](SECURITY.md)。
