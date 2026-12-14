<!-- github-only -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/hero-dark.svg">
  <img src="assets/hero-light.svg" width="100%" alt="Orbis">
</picture>

<p align="center">
  <a href="https://github.com/hi-orbis/orbis-connector-starter/actions/workflows/validate.yml">Validate CI ↗</a> ·
  <a href="https://github.com/hi-orbis/orbis-connector-starter/actions/workflows/publish.yml">Pages ↗</a>
</p>
<!-- /github-only -->

[在线开发手册](https://hi-orbis.github.io/orbis-connector-starter/) · [Orbis 应用官网](https://hi-orbis.github.io/) · [AI 上下文](https://hi-orbis.github.io/orbis-connector-starter/llms-full.txt) · [公版示范源](https://hi-orbis.github.io/orbis-connector-starter/index.json) · [安全与合规](SECURITY.md)

把你有权访问的书库、音视频目录或自建服务接入 Orbis。这个独立工具包包含 6 种连接器模板、离线测试宿主和可自托管的订阅构建工具。连接器只提供数据；阅读、播放和进度由 Orbis 管理。

## 在 Orbis 中订阅与安装（免费订阅源目录）

我的 → 来源管理 → 订阅源目录 → 右上角「仓库」（插件仓库）→ 输入 HTTPS `index.json` 链接或 `owner/repo` → 订阅 → 选择连接器确认 HTTPS 域名权限并安装（或批量导入）。

官方公版示范订阅地址（自托管时换成自己的部署地址）：

```text
https://hi-orbis.github.io/orbis-connector-starter/index.json
```

订阅只添加目录；安装时逐项核对域名。已有本地 `.zip`？在「我的 → 来源管理 → 安装插件」选择文件并确认权限即可。订阅目录免费，来源自身的账号和访问条件仍然适用。

## 随包提供的三个连接器

| 连接器 | 可以做什么 | 开始条件 |
| --- | --- | --- |
| [Project Gutenberg 公版经典](plugins/gutendex/) | 查找在美国属于公有领域的版本。目录优先列出整本 EPUB，也可按纯文本或 HTML 拆分的章节阅读 | 不需要账号 |
| [Internet Archive 公版音频](plugins/archive-audio/) | 浏览 LibriVox 有声书与明确标记为公版的 Musopen 古典录音，打开曲目并播放 | 不需要账号 |
| [OpenSubsonic / Navidrome](plugins/subsonic/) | 浏览你获准访问的自建音乐库，播放专辑、歌单或单曲，读取服务端提供的歌词 | 有效的服务器账号；也可使用 [Navidrome 官方公开演示](https://navidrome.org/demo/) |

这三个连接器随本工具包提供，用户主动导入后才在 Orbis 中启用。ZIP 只有代码和清单，不含书籍、录音或任何账号。公版范围以来源标记和使用地为准；发行前核对目标地区以及具体版本或录音，不能只按作者或作曲家年代判断。

## 开发导航

| 我想做什么 | 从这里开始 |
| --- | --- |
| 10 分钟跑通第一条内容 | [六种模板与快速上手](docs/TUTORIAL.md#start) · [按需能力表](docs/TUTORIAL.md#features) |
| 读取网页或 API | [选择器、JSON、SSR 与 GBK](docs/TUTORIAL.md#data) |
| 接入账号与播放 | [WebView、表单与扫码登录](docs/TUTORIAL.md#login) · [镜像、多线路与音频试听](docs/TUTORIAL.md#lines) · [加密与同步歌词](docs/TUTORIAL.md#lyrics) |
| 验证和分发 | [测试与排错](docs/TUTORIAL.md#test) · [发布订阅](docs/TUTORIAL.md#publish) · [单文件 .js 兼容](docs/TUTORIAL.md#compat) |
| 查字段和方法签名 | [Orbis 0.1 类型契约](sdk/fanfan.d.ts) · [离线测试宿主](sdk/host-helpers.mjs) · [MIT](LICENSE) |

## 10 分钟做一个自己的连接器

| 来源提供什么 | 选择模板 | 阅读或播放结果 |
| --- | --- | --- |
| 连载网页或分章 JSON | [novel-html](templates/novel-html/index.js) 或 [novel](templates/novel/index.js) | 按章节返回段落和插图 |
| 整本 EPUB / TXT 书库 | [novel-ebook](templates/novel-ebook/index.js) | 每个版本一个目录项，`read` 返回 `kind: 'ebook'`，原生阅读器打开文件 |
| 逐页图片 | [manga](templates/manga/index.js) | 按页阅读 |
| 视频或音频流 | [video](templates/video/index.js) 或 [audio](templates/audio/index.js) | 按集或曲目播放 |

在本目录用 Node.js 20 或更新版本执行，无需安装 npm 依赖。先换成获授权的 HTTPS 域名；示例地址没有线上服务。

```sh
npm run create -- --template novel-html --id org.example.books \
  --name "自己的书库" --origin https://books.example.com --out plugins/my-books
# 修改生成目录中的 manifest.json 和 index.js；在 test/ 添加脱敏响应样本。
npm run check
npm test
npm run smoke -- plugins/my-books --query="关键词"
npm run pack -- plugins/my-books my-books.zip
```

`check` 验证官方模板，`test` 运行仓库测试。`smoke` 对指定目录做真网检测：清单与语法 → 列表/搜索 → 详情/封面/目录 → 阅读/解析。只运行审阅过的脚本。想先体验现成示例，可运行 `npm run smoke -- plugins/gutendex --query=Austen`。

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

## 发布自己的订阅

`npm run market:build` 从 `plugins/` 生成 [index.json](index.json) 和 [dist/](dist/) 下的 ZIP；`npm run market:validate` 核对索引、ZIP 结构、清单、大小和 SHA-256。新版本 Orbis 可将相对下载地址解析为订阅站同目录的 HTTPS 资源。要给只支持绝对下载地址的版本提供订阅，构建时传入 `--base-url`。

- **GitHub Pages（推荐）：** Fork 后在 Pages 中选择 GitHub Actions；在 Actions 中运行 **Publish connector subscription**。默认分支为 `main` 时，后续更新会自动构建和部署。
- **Cloudflare Pages：** 使用 `npm run market:build -- --site-dir _site` 构建索引和 ZIP；要同时发布文档，再执行 `npm run docs:build -- --site-dir _site`。输出目录为 `_site`。
- **订阅：** 部署后复制实际站点的 `https://…/index.json`，按上面的安装路径订阅。

[部署步骤及自定义域名配置](docs/TUTORIAL.md#publish) · [贡献指南](CONTRIBUTING.md) · [安全与版权通知](SECURITY.md)

## App Store / Google Play Review Notes

以下步骤使用官方示范源。自托管时请换成自己部署的公开 HTTPS 地址，并在待审构建上按步骤实测。

```text
Orbis is a reader and media player. This build does not subscribe to any
repository automatically. An optional test repository contains source
connectors only; it does not bundle any books, recordings, or credentials.

1. Open Me → Source Management → Source Directory → Repositories (top right).
2. Enter https://hi-orbis.github.io/orbis-connector-starter/index.json and tap Subscribe.
3. Install “Project Gutenberg 公版经典” and review its HTTPS permissions.
   Search for Pride and Prejudice, open the Jane Austen result and read a chapter.
4. Install “Internet Archive 公版音频” and review its HTTPS permissions.
   Search for Pride and Prejudice, open a LibriVox result and play a chapter.

No sign-in or purchase is needed for steps 1–4. These sources list editions
or recordings identified as public domain by the respective catalogues.
The OpenSubsonic / Navidrome connector is optional and requires an account
at a user-selected music server. It is not needed for this review.
```
