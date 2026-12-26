# 接入第一个 Orbis 连接器

先选一条你有权接入的内容，把「搜到 → 打开详情 → 打开一章或一曲」走通。等这条路径成立，再加榜单、筛选、歌词或登录。

> **最新更新（SDK v1.4.0 · 对应 Orbis `v1.0.0` 及以上版本）**：100% 向后兼容既有 `0.1` 插件；使用段评/页评协议的插件建议标注要求 **Orbis `v1.0.0+`**（账号扩展要求 `v0.1.3+`，`host.cache`/`sm3`/`proxy()` 要求 `v0.1.2+`），完整记录见 [CHANGELOG.md](../CHANGELOG.md)。

- **阅读器段评 / 章评 / 漫画页评统一协议（Way 1）**：`manifest.features` 新增 `paragraphComments` 与 `pageComments`；新增可选 `commentSummary({ itemId, chapterId })` 返回 `{ chapterCount?, paragraphs?, pages? }`；`read()` 段落块支持可选 `paraId`（≤ 128 字符，省略时按跳过插图块的 0-based 正文段号 `"0"`、`"1"`、… 兜底）与 `commentCount`，漫画页支持 `pageId`/`commentCount`，顶层支持 `chapterCommentCount`；既有 `reviews`/`postReview`/`likeReview` 复用同一协议并增加可选 `paraId`/`paraIndex`/`pageId`/`pageIndex`，配套 `resolveParagraphIds()`、`createReaderCommentsTestHarness()` 与 `smoke.mjs --probe-comments`。
- **通用账号收藏夹、状态同步与条目动作协议（v1.3.0）**：新增 `accountCollections` / `mutateCollection`、`accountSync` / `accountSync:<scope>` + `syncAccountState` 与 `itemActions` / `runItemAction`（支持 `confirmText`/`confirm`、15 个白名单图标、最多 64 项 `picker` 与隐私模式静默拦截）。
- **多子源隔离与发现页线路联动（v1.3.0）**：`manifest.json` / `loginUi()` 支持 `subSources`（`scopeKey`/`origin`）严格隔离凭据，作品支持 `subSourceId` 及换源元数据，`settings()` `role: 'line'` 联动发现页线路切换，`search()` 支持 `filter`/`field`/`authorId`/`tagId`。

1. [八种模板与 10 分钟快速上手](#start)
2. [按需能力矩阵](#features)
3. [网页、JSON、SSR 与 GBK](#data)
4. [多线路、镜像与发现页](#lines)
5. [账号登录与验证](#login)
6. [加密辅助与同步歌词](#lyrics)
7. [测试、真网冒烟与排错](#test)
8. [发布免费订阅源目录](#publish)
9. [既有单文件 JavaScript 扩展格式兼容](#compat)
10. [标准 CMS VOD 接口（XML/JSON）与纯数据媒体清单](#cms-vod)
11. [非沙箱宽松模式与自建请求规范指南](#unrestricted)
12. [通用多平台评分与口碑插件](#ratings)

<a id="start"></a>

## 1. 八种模板与 10 分钟快速上手

想让 AI 起草？在文档站点击「复制 AI 开发提示词」，附上脱敏的列表、详情、目录和正文或播放响应。缺少字段时先补样本，再按第 7 章验证。

需要 Node.js 20 或更新版本。在仓库根目录运行：

```sh
npm run create -- --template novel --id org.example.books \
  --name "我的书库" --origin https://books.example.com --out plugins/my-books
```

这里选 `novel`，可直接配合第 7 节的离线测试。示例域名不提供接口，联网前换成自己的 HTTPS 域名、作者和许可证。保留反向域名格式的 ID、`apiVersion: "0.1"` 和 `entry: "index.js"`。站点 API、封面、字幕和媒体 CDN 都需要声明相应的 origin：`https://img.example.com` 或确有必要时用 `https://*.img.example.com`。通配匹配子域，不覆盖裸域或非默认端口。默认模式下，宿主仅放行有效公网 HTTPS 域名（不接受私网/回环地址、裸 IP、失效证书及 HTTPS 降级跳转）；**旧站明文 HTTP 兼容**：用户在扩展设置开启「允许明文 HTTP 连接（旧站点兼容）」后，宿主允许访问已声明公网域名的明文 HTTP（支持指定端口与无账号凭据的公开 GET/POST 请求，不附带账号 Cookie 或 Token）。如需对接本地或局域网服务，见[第 11 章](#unrestricted)。

| 时间 | 做什么 |
| --- | --- |
| 0–2 分钟 | 按下面的表选模板，生成两份文件 |
| 2–6 分钟 | 用你站点的一条真实响应替换演示接口、字段或选择器 |
| 6–8 分钟 | 写入脱敏响应夹具；测试浏览或搜索、详情、目录与阅读或播放 |
| 8–10 分钟 | 打包、在 App 导入并打开同一条内容；遇到网络或权限错误先看来源检测 |

| 选这个模板 | 优先改这些地方 | 第一条可用结果 |
| --- | --- | --- |
| [novel-html](../templates/novel-html/index.js) | `SITE_CONFIG` 中列表、详情、章节链接和正文的 CSS；先用 UTF-8 GET，站点要求时再改 POST 或字节编码 | `read` 按原顺序返回正文段落、插图 |
| [novel](../templates/novel/index.js) | 将 JSON 的列表、详情、章节字段和 API 路径映射到稳定 ID | `read` 返回 `{kind:'novel',blocks:[{type:'paragraph',text:'一段正文'}]}` |
| [novel-ebook](../templates/novel-ebook/index.js) | 映射书目搜索、详情页下载链接、镜像和登录地址 | `read` 返回 `kind: 'ebook'`，由原生阅读器打开整本 EPUB 或 TXT |
| [manga](../templates/manga/index.js) | 将每话的图片和必要的 Referer 按页序映射；在清单加入 CDN | `read` 返回 `{kind:'manga',pages:[{url:'https://img.example.com/page-1.jpg'}]}` |
| [video](../templates/video/index.js) | 把一季、一集与线路分开；`resolve` 支持 MP4、FLV、MKV、WebM、QuickTime、MPEG-TS、HLS 或 DASH，可附直播/实时弹幕与竖屏元数据，字幕独立列出（无字幕返回 `[]`） | 一集或直播间可切到真实可用线路 |
| [audio](../templates/audio/index.js) | 把专辑、歌单和曲目区分开；`resolve` 给真实授权音频，`durationMs` 用毫秒 | 一首曲能完整播放，或明确标记试听 `trial:true` |
| [custom-protocol](../templates/custom-protocol/index.js) | 调整协议握手、签名、加解密、内存缓存与回环流代理路由；本地联调加 `--unrestricted` | 用 7 组 `host.*` 底层能力与 `proxy()` 跑通自定义协议及随机 Range Seek 全链路 |
| [rating-provider](../templates/rating-provider/index.js) | 声明 `features: ["ratings"]`，映射外部评分平台检索、评分刻度、星级分布与短评 | `lookupRating` 返回多刻度评分、分布与嵌套短评，未命中返回 `null` |

`search({query,page,filter})`、`detail({itemId})`、`chapters({itemId,page})` 是共同入口。列表和目录用 `{items,nextPage}`，从第 1 页开始，末页写 `null`。作品、章、集、曲的 ID 使用来源的稳定标识，不用标题、数组下标或临时播放 URL。目录每页最多 1,000 条，总计最多 30,000 个不同 ID（Orbis `v1.0.2+`；更早宿主为 10,000）。加了 `browse`、`filters`、`lyrics` 等清单能力时，应实现对应方法；详情 ID 与输入必须一致。完整字段见 [类型契约](../sdk/fanfan.d.ts)。

先跑 `npm run check` 和 `npm test`。改好接口后执行 `npm run smoke -- plugins/my-books --query=sea`，看到 `ALL PASSED (4/4)` 后用 `npm run pack -- plugins/my-books my-books.zip` 生成本地包。回到「我的 → 来源管理 → 安装插件」导入，确认域名，再搜索同一作品。

### 书库提供整本文件时，怎么列目录？

连载站的一项是一章，返回 `kind: 'novel'` 和图文块。自建 Calibre-Web 或获授权的数字档案库往往直接提供文件：此时一项代表一个版本，`mediaType` 仍是 `novel`。用 [novel-ebook](../templates/novel-ebook/index.js) 起步，按实际书库替换路径和选择器：

```sh
npm run create -- --template novel-ebook --id org.example.archive \
  --name "归档书库" --origin https://books.example.com --out plugins/archive-books
```

1. `search` 读取 JSON 的 `items` 和 `hasMore`，保留书目编号。比如编号 42 对应详情页 `/book/42`，从 HTML 的 `h1`、`.author` 和 `.description` 提取书名、作者和简介。
2. `chapters` 读取 `a.download`，只收同源的 .epub 和 .txt，忽略 PDF、MOBI、AZW3。若同一格式有多个版本，用来源的稳定编号区分。例如 `<a class="download" data-edition="art" href="/files/42.epub">插图版</a>` 对应 `art:epub`。不要把临时下载地址用作 ID。
3. `read` 根据版本 ID 重新找当前链接，返回以下 `EbookContent`。宿主负责下载并打开文件，脚本无需把二进制转成字符串。

```js
return {
  kind: 'ebook', format: 'epub',
  resource: {url: 'https://books.example.com/files/42.epub',
    headers: {Referer: 'https://books.example.com/book/42'}},
  filename: '42.epub'
};
```

TXT 使用 `format: 'txt'` 和对应文件地址。`filename` 可省略；填写时只给文件名，最多 255 字符，不能含路径分隔符、控制字符，也不能是 `.` 或 `..`。下载地址和 Referer 都要匹配已授权的 HTTPS 来源。

**镜像与登录。** 脚手架仅授权你输入的站点。按[镜像配置](#lines)在清单加入实际的 `mirrors` 及对应 origins。模板的 `settings()` 提供 `role: 'baseUrl'`：留空跟随当前镜像，填写时使用获授权的自建域名。需要账号时，声明 `account`，由 `loginUi()` 返回当前站点的 `webLoginUrl` 和 `captureWebCookies: true`。用户在可见的 WebView 登录后，宿主为同源的原生文件下载携带会话。不要在资源头里写 Cookie；切换域名后按需重新登录。

**验收。** `smoke` 默认抽查文件开头，`--skip-media` 只检查返回契约，不请求文件。CLI 不继承手机登录状态。登录书库还要在 App 中选中同一版本，确认能实际打开。

### 默认隔离模式如何工作

Orbis 在 iOS（JavaScriptCore）与 Android（QuickJS）上运行同一套默认隔离机制，让常规公开站点连接器开箱即用，同时把网络与会话边界明确到清单配置中：

- **声明式域名范围（`network.origins`）**：请求、图片、字幕、媒体流与验证跳转均需匹配清单声明的 origin 并通过域名解析校验。
- **默认公网 HTTPS 与按需宽松模式**：默认模式要求公网 HTTPS，不直接访问 `localhost`、`*.local`、`*.lan`、私网地址或裸 IP；如需对接本地服务、个人 NAS 或自定义 HTTP 协议栈，可按[第 11 章](#unrestricted)开启单插件信任模式或宽松网络模式。
- **插件级独立凭据存储（Vault）**：每个插件的账号凭据与会话按声明的 origin 隔离存储；人机验证产生的临时 Cookie（`cf_*` / `__cf*` / `_cfuvid`）仅存于当次内存会话，不持久化保存。
- **纯数据运行时边界**：脚本运行在标准 ECMAScript 引擎中，不暴露 `fs` 或本地文件路径；连接器专注返回结构化目录与资源地址，阅读与播放由 Orbis 原生界面完成。

<a id="features"></a>

## 2. 按需能力矩阵：manifest.features

开发者声明并实现什么能力，Orbis 界面才显示对应入口。例如只加 `"features": ["reviews"]` 并实现 `reviews`，读者能看书评，不能发帖。不要为点亮按钮返回虚假的成功结果。

| 标识 | 实现与可见行为 |
| --- | --- |
| `browse` | `latest({page})` 返回发现列表 |
| `filters` | `filters({filter})` 返回选项组；选择变化后按当前条件重算，`search` 接收筛选值，关键词可能为空 |
| `tags` | 作品返回 `tags` 和标签名到稳定 ID 的 `tagIds` |
| `authorSearch` | `search({field:'author',authorId,query,page})`；同名作者用作品的稳定 `authorId` 区分 |
| `tagSearch` | `search({field:'tag',tagId,query,page})`；优先用 `tagIds` 对应的 ID |
| `account` | 使用宿主默认凭据表单，或按第 5 节提供 `loginUi`、`login`、`logout`、`profile` / `account` 及原生扫码 `qrLoginStart` / `qrLoginPoll` |
| `accountProfile` | `accountProfile()` 只读富资料卡：`signedIn`、`displayName`、`handle`、`avatarUrl`、`tierLabel`、`vipActive`、`vipExpiresAt`、`quotaSummary` |
| `accountCollections` | `accountCollections(input)` 列出远端收藏夹/歌单/书单（最多 128 项，含 `canCreate`），可选导出 `mutateCollection(input)` 执行 `add` / `remove` / `create` |
| `accountSync` / `accountSync:<scope>` | `syncAccountState(input)` 同步收藏、进度或历史等账号状态（宽泛 `accountSync` 默认启用 `favorite` 与 `progress`，细粒度可用 `accountSync:favorite` / `progress` / `history` / `bookshelf` / `watchLater`），隐私模式自动静默跳过 |
| `itemActions` | `itemActions(input)` + `runItemAction(input)` 提供 `contextMenu` / `detail` / `player` 场景上下文动作（最多 16 项、15 个白名单图标、确认弹窗与最多 64 项 `picker`） |
| `library` | `library({page})` 读取远端个人库/收藏，未登录抛 `AUTH_REQUIRED` |
| `bookshelf` | `addToLibrary({itemId})` 加入远端书架/个人库 |
| `removeFromLibrary` | `removeFromLibrary({itemId})` 移出远端书架/个人库；与读取、加入分别声明，实现云端双向管理 |
| `related` | `related({itemId,relation,page})` 分页列出关联作品，无写入 |
| `recommend` | `recommend({itemId})` 提交一次推荐，不用于读取关联作品 |
| `reviews` | `reviews({itemId,page})` 读取书评；有回复时提供 `threadId`，再传回同一方法 |
| `chapterReviews` | 同一 `reviews` 方法加 `chapterId` 读取章评，可配可选 `commentSummary({itemId,chapterId})` 返回章评总数 |
| `paragraphComments` | 小说段落级段评：`read()` 段落块可附可选 `paraId`（省略时按跳过插图块的 0-based 正文段号 `"0"`,`"1"`,… 兜底）与 `commentCount`，可选导出 `commentSummary({itemId,chapterId})` 返回 `{chapterCount?,paragraphs?}`，并由同一 `reviews` / `postReview` / `likeReview` 接收 `paraId`/`paraIndex` |
| `pageComments` | 漫画单页级页评：`read()` 漫画页可附可选 `pageId` 与 `commentCount`，可选导出 `commentSummary({itemId,chapterId})` 返回 `{chapterCount?,pages?}`，并由同一 `reviews` / `postReview` / `likeReview` 接收 `pageId`/`pageIndex` |
| `reviewSort` | `reviews` 接受 `sort`：默认省略；书评页传 `newest`/`popular`，阅读器评论抽屉传 `hot`/`latest`（建议同时兼容归一化） |
| `postReview` | `postReview({itemId,content,title,chapterId,threadId,spoiler})` 发帖或回复，按场景省略可选字段 |
| `spoiler` | 读写评论的布尔值 `spoiler`，用于标注剧透 |
| `likeReview` | `likeReview({itemId,reviewId,liked})` 设置目标状态；章评或回复可带 `chapterId`、`threadId` |
| `checkIn` | `checkIn()` 由用户发起签到，不在读取资料时执行 |
| `lyrics` | `lyrics({itemId,chapterId})` 返回歌词和格式 |
| `comments` | `comments({itemId,chapterId,page})` 返回曲评、视频或章节短评 `{items,nextPage,hasMore}`，支持分页递增 |
| `danmaku` | `searchDanmaku({query,episode})` 返回 `{animes}`，每项含 `animeId,animeTitle,episodes`；`getDanmaku({episodeId})` 返回例如 `{comments:[{timeMs:1200,text:'海风'}]}`；点播亦可由 `VideoContent.danmaku` / `source.danmaku` 提供，直播实时弹幕见第 4 节 |
| `ratings` | `lookupRating(input)` 返回 `RatingLookupResult \| null`（支持 5 / 10 / 100 任意正数刻度、`distribution` 星级分布、`rank`、`tags` 与带嵌套 `replies` 的短评）；纯评分插件只需导出 `lookupRating` 与可选 `settings`，详见[第 12 章](#ratings) |

书评页返回 `{items,nextPage}`。每条至少有 `id,author,content`，可附 `liked,likeCount,spoiler,sort`。写操作等服务端确认后再返回 `{ok:true}`。另有无需单独在 `features` 声明的可选扩展方法：`checkUpdate({itemId,url})` 返回轻量更新摘要 `{update}`；`resolveShareUrl({url,shareUrl})` 解析获授权的视频分享链接；`pollLiveDanmaku` / `parseLiveDanmaku` 配合直播实时弹幕；`logout()` 执行远端登出。下面是联动筛选示例，放在工厂返回的对象里；将选项键而非显示名传给上游，切换分类时忽略已失效的旧选项。

```js
async filters({filter = {}}) {
  const audio = filter.kind?.[0] === 'audio';
  return {items: {
    kind: {title:'类别', max:1, options:{book:'书籍', audio:'录音'}},
    genre: {title:'分类', options:audio ? {speech:'朗读'} : {essay:'散文', poem:'诗歌'}}
  }};
},
```

<a id="data"></a>

## 3. 网页选择器、JSON/SSR 内嵌状态与 GBK 编码实战

用 `await host.request({url, method, headers, body, charset})` 请求，然后检查 `status`。GET 为默认，写操作用 POST；`429` 返回 `RATE_LIMITED`，`401` 返回 `AUTH_REQUIRED`，`403` 返回 `ACCESS_DENIED`。站点需用户验证时，只在有合法的同源验证页时附上 `{verifyUrl}`。连接器里没有浏览器 DOM、`fetch`、`URL`、Node 或文件系统。

`host.html.select` 读取静态 DOM 快照、`first` 取第一项、`xpath` 取表达式结果；用 `host.html.blocks(html, '#content', {baseUrl,removeSelectors:['.ads']})` 按顺序提取正文和合法插图。它不会执行上游 HTML 中的脚本。GBK、GB18030 等来源可在请求里指定 `charset`；用 `await host.charset.encodeComponent(query,'gbk')` 或 `encodeForm({q:query},'gbk')` 对地址和表单做字节编码。

音频调用 `search`、`latest`、`detail`、`chapters`、`resolve`、`lyrics`、`library` 可以从 `input.settings` 读取用户保存的值；为空时自行使用安全默认值。不同调用可在不同 JS 环境运行，不要依赖全局变量缓存会话。以 [OpenSubsonic](../plugins/subsonic/index.js) 为例，新版 App 保存自建服务器的 `serverUrl` 时会请求确认新增的精确 HTTPS origin。旧版如没有此确认流程，应只用公开演示，或者把自建域名明确加入自己的本地 ZIP 清单再导入。不要向默认演示服务器提交自建账号。

### HTML：先用一条列表记录校准 SITE_CONFIG

在 `novel-html` 里修改以下配置，保留模板其余字段。假设列表是 `<article class="book"><a class="title" href="/book/42/">海</a></article>`，用 `.book` 选容器，再在容器里找 `a.title`。

```js
// 放在 SITE_CONFIG 内，替换同名项
rankings: {key:'rank', title:'榜单', default:'latest', options:{
  latest:{label:'最新', path:'/latest/{page}.html'},
  popular:{label:'热门', path:'/popular/{page}.html'}
}},
search: {path:'/search?q={query}&page={page}', method:'GET'},
// 如果站点只收 POST，用下一行代替上面的 search：
// search: {path:'/search', method:'POST', form:{keyword:'{query}', page:'{page}'}},
chaptersPerPage: 500,
```

- `listSelectors` 设 `item:'.book', title:'a.title', cover:'img', coverAttrs:['data-src','_src','src']`，先取懒加载地址。保留 `/book/42/` 作 ID 时，`detailSelectors.path` 可写 `'{id}'`。若只保留 `42`，改为 `'/book/{id}/'` 并同步修改 `catalogPath`。
- 单页长目录用 `chaptersPerPage` 切片；无分卷设 `volumeGroup:''`，倒序用 `reverseOrder:true`。若上游已分页，直接请求对应页。列表选择器失效不能当作正常空页。
- `chapterSelectors.nextSubpageLink` 指向同章下一屏。默认拼接 `7.html → 7_2.html → 7_3.html`，遇到 `8.html` 停止。其他规则要修改 `isSameChapterSubpage`，同时检查章节身份和页号。
- `account` 和 `reviewSelectors` 默认是 `null`。按模板注释配置真实登录页、昵称选择器或书评行字段，再声明相应能力。

### JSON 与服务器渲染的页面

`novel` 模板能直接读取 `{"items":[{"id":"b1","title":"海"}],"nextPage":null}`。若同一结构藏在 `<script id="book-state" type="application/json">` 中，在 `json(path)` 检查完 HTTP 状态后，用以下片段替换原来的 JSON 解析。只解析数据，不执行脚本。

```html
<script id="book-state" type="application/json">{"items":[{"id":"b1","title":"海"}],"nextPage":null}</script>
```

```js
let raw = response.body;
if (raw.trimStart().startsWith('<')) {
  const node = await host.html.first(raw, 'script#book-state[type="application/json"]');
  if (!node) throw host.error('PARSE_ERROR', '找不到作品数据');
  raw = node.text;
}
try { return JSON.parse(raw); }
catch { throw host.error('PARSE_ERROR', '作品数据不是有效 JSON'); }
```

### 中文搜索乱码：分别处理请求参数和响应字节

```js
const charset = 'gb18030'; // 站点使用 GBK 时换成 'gbk'
const base = 'https://books.example.com/search';
const q = await host.charset.encodeComponent('海 风', charset);
const result = await host.request({url:base + '?q=' + q, charset});
// POST 接口改用表单；不要再次 encodeURIComponent
const body = await host.charset.encodeForm({q:'海 风', page:'1'}, charset);
const submitted = await host.request({url:base, method:'POST', charset, body,
  headers:{'Content-Type':'application/x-www-form-urlencoded'}});
```

<a id="lines"></a>

## 4. 多线路、备用镜像与「发现页」切换域名

镜像解决同一服务换域名，线路解决同一集有多个播放版本。先把以下字段合并进清单：

```json
{
  "baseUrl": "https://catalog.example.com/api/v1",
  "mirrors": [{"label":"备用站","url":"https://mirror.example.org"}],
  "permissions": {"network":{"origins":["https://catalog.example.com","https://mirror.example.org","https://media.example.com"]}}
}
```

在「发现」选择备用站后，`input.activeOrigin` 为 `https://mirror.example.org`，`input.baseUrl` 为 `https://mirror.example.org/api/v1`。请求用 `input.baseUrl + '/items'`，不要写死主站。镜像也可写成 HTTPS 字符串。独立 CDN 不跟着改，旧站凭据不转发；自定义新域名需用户另行确认。

若由连接器切换，`settings()` 返回单选或文本项，`role` 取 `line`、`mirror`、`domain` 或 `baseUrl`。例如下例从 `input.settings?.line` 取 `main` 或 `backup`，再映射到已授权地址：

```js
async settings() {
  return {items:[{key:'line', title:'线路', type:'radio', role:'line',
    defaultValue:'main', options:{main:'主线', backup:'备用'}}]};
},
```

视频或音频目录中，同一集两条线路共用季、集号和版本，但有各自稳定的 `id`。音轨还可附 `artist`、`album`、`isrc`。

```js
const episode = {title:'第三集', seasonId:'s1', seasonTitle:'第一季', seasonNumber:1,
  episodeNumber:3, editionId:'full', airDate:'2026-01-01', synopsis:'沿岸旅行',
  stillUrl:'https://media.example.com/3.jpg', durationMs:1200000};
return {items:[
  {...episode, id:'s1e3-a', lineId:'a', lineTitle:'主线'},
  {...episode, id:'s1e3-b', lineId:'b', lineTitle:'备用'}
], nextPage:null};
```

在 `resolve` 按 `chapterId` 取流（视频最多 30 条线路，`id` ≤ 1,024 字符，`label` ≤ 100 字符），支持 8 种 MIME：`video/mp4`、`video/x-flv`、`video/x-matroska`、`video/webm`、`video/quicktime`、`video/mp2t`、`application/vnd.apple.mpegurl`（HLS）和 `application/dash+xml`（DASH）。音画分离流可在单条 `source` 附 `audio`（支持 `initRange`、`indexRange`、`codecs`），也可附单线路 `danmaku` 及 `quality`、`line`、`height`、`bandwidth`、`trial`。过期时间为 Unix 毫秒，未知写 `null`。没有字幕时返回空数组。若提供 `resolveShareUrl`，仅解析授权分享链接并返回同样的视频结构。

```js
return {kind:'video', sources:[{id:'hd', label:'高清', expiresAt:null,
  url:'https://media.example.com/3.mpd', mimeType:'application/dash+xml'}],
  subtitles:[{label:'中文', language:'zh', mimeType:'text/vtt', url:'https://media.example.com/3.vtt'}]};
```

作品和章节还可带 `credits.cast` / `credits.crew`（或直接用 `cast` / `crew`）、`rating` / `ratingInfo`、`reviews` / `embeddedReviews`、`wordCount`、`externalIds`、`trailer` / `trailerUrl` 和 `subtitles`。片头片尾用 `markers:{introStartMs:0,introEndMs:3000,creditsStartMs:1180000,creditsEndMs:1200000}`，也可将四个字段平铺。所有资源都要核对 HTTPS 权限。

音频只有授权试听片段时明确标注；只有目录时用 `sources:[]`、`previewOnly:true` 和搜索提示，不把试听伪装成完整曲目。

```js
return {kind:'audio', previewOnly:true, fallbackQuery:'海风 林',
  sources:[{id:'clip', label:'试听', trial:true, expiresAt:null,
    url:'https://media.example.com/clip.mp3', mimeType:'audio/mpeg'}]};
```

### 直播、实时弹幕与竖屏视频

直播内容在章节与播放结果中显式声明 `live: true`（`Chapter.live`、`VideoContent.live` 或单线路 `source.live`），多画质/多线路可同时提供 HLS（`application/vnd.apple.mpegurl`）与 FLV（`video/x-flv`）。在视频发现目录中，可通过 `filters` / `latest` 提供直播频道，以便客户端按 `VideoCatalogChannel.live` 规则识别直播分区。实时弹幕可在 `VideoContent.liveDanmaku`（顶层默认）或 `source.liveDanmaku`（线路级覆盖）配置：优先原生 `mode: 'websocket'`（`wss://` 须命中白名单 origin，支持 `framing: 'json' | 'length-prefixed-v1'`、`initMessages`、`heartbeat` 及 `usePluginParser: true` 配合 `parseLiveDanmaku({frames})` 自定义解包）；无 WebSocket 时可降级为 `mode: 'poll'`，由宿主按 `intervalMs` 调用 `pollLiveDanmaku({itemId,chapterId,cursor})`。竖屏短剧/竖屏视频在 `Item.metadata` / `Detail.metadata` 中标注 `orientation: 'portrait'` 与 `aspectRatio: '9:16'` 以启用智能沉浸剧场流，且竖屏线路的 `height` 建议填写**短边**（例如 720×1280 填 `720`），避免被误判为超清横屏流。

```js
// 竖屏作品 metadata：orientation:'portrait', aspectRatio:'9:16'
return {
  kind: 'video', live: true,
  liveDanmaku: {
    mode: 'websocket', url: 'wss://live.example.com/sub', framing: 'length-prefixed-v1',
    initMessages: [{data: '00000010', encoding: 'hex'}],
    heartbeat: {data: 'aGk=', encoding: 'base64', intervalMs: 30000}, usePluginParser: true,
  }, // 降级轮询时改为 {mode:'poll', intervalMs:4000} 并导出 pollLiveDanmaku
  sources: [{id: 'live-hd', label: '高清 720P', line: '主线', quality: '720p', height: 720,
    live: true, url: 'https://live.example.com/room.flv', mimeType: 'video/x-flv', expiresAt: null}],
  subtitles: [],
};
```

<a id="login"></a>

## 5. 账号登录与网页验证

### WebView Cookie：让用户在官网完成登录

在清单加 `account` 并声明 `https://music.example.com`。先在工厂内定义 `checkProfile`。示例服务只有会话有效时才返回 `{"authenticated":true,"name":"读者"}`；按你的接口调整判断。

```js
async function checkProfile(headers = {}) {
  const r = await host.request({url:'https://music.example.com/api/me', headers});
  if (r.status === 401) return {loggedIn:false};
  if (r.status !== 200) throw host.error('HTTP_ERROR', '无法核对账号');
  let user;
  try { user = JSON.parse(r.body); }
  catch { throw host.error('PARSE_ERROR', '账号响应无效'); }
  return user?.authenticated === true ? {loggedIn:true, nickname:user.name} : {loggedIn:false};
}
```

把以下方法加入工厂返回对象。`profile` 使用宿主保存的同源会话。

```js
async loginUi() {
  const origin = 'https://music.example.com';
  return {
    webLoginUrl: origin + '/login',
    webLoginDesktopUrl: origin + '/login/desktop',
    captureWebCookies: true,
    requiredCookies: ['session'],
    cookieProbeUrls: [origin + '/'],
    fields: [{key: 'cookie', label: '会话 Cookie', type: 'password', secret: true}],
  };
},
async login(values) {
  const cookie = values.cookie;
  if (!cookie || /[\r\n]/.test(cookie)) return {success: false};
  const profile = await checkProfile({Cookie: cookie});
  return profile.loggedIn ? {success: true, session: {cookie}} : {success: false};
},
async profile() {
  return checkProfile();
},
```

WebView 在已批准的 HTTPS 范围内捕获指定 Cookie；所有登录页和探测页应在清单中。需要桌面页 UA 时可附 `webDesktopUserAgent`（配合 `webLoginDesktopUrl`）。多个 Cookie 默认都需出现，只有站点协议明确允许任选一个时才加 `requireAnyCookie: true`。Cookie 捕获完成后仍要通过 `profile()` 检查，不能把 WebView 关闭或看到 Cookie 等同于登录成功；`login()` 返回的布尔状态兼容 `loggedIn`、`success` 或 `ok`，退出时可实现 `logout()`。若需展示头像、等级或到期时间等富资料卡，另声明 `accountProfile` 并返回只读 `SourceAccountProfile`。会话捕获仅限当前声明的业务域名，不保存防刷挑战 Cookie。

### 原生扫码：发起、等待、确认

声明 `account`。下面的示例工厂辅助函数假设你管理的服务在 `POST /qr/start` 返回 `{id,text,ttl}`，`GET /qr/status?id=…` 返回 `{status}`，仅确认时附会话 `token`。把 `...qrMethods(host)` 合并到原有工厂的返回对象中，保留搜索、详情等方法。登录域名要列入清单。

```js
function qrMethods(host) {
  const origin = 'https://catalog.example.com';
  async function request(path, method = 'GET') {
    const r = await host.request({url:origin + path, method});
    if (r.status === 429) throw host.error('RATE_LIMITED', '请稍后重试');
    if (r.status !== 200) throw host.error('HTTP_ERROR', '扫码服务暂不可用');
    try { return JSON.parse(r.body); }
    catch { throw host.error('PARSE_ERROR', '扫码响应无效'); }
  }
  return {
    async loginUi() { return {qrLogin:true}; },
    async qrLoginStart() {
      const r = await request('/qr/start', 'POST');
      if (!r.id || !r.text) throw host.error('PARSE_ERROR', '二维码信息不完整');
      return {qrId:String(r.id), qrText:r.text, expiresIn:r.ttl ?? 180};
    },
    async qrLoginPoll({qrId}) {
      if (!qrId) return {status:'expired'};
      const r = await request('/qr/status?id=' + encodeURIComponent(qrId));
      if (['pending','scanned','expired','error'].includes(r.status)) return {status:r.status};
      if (r.status === 'confirmed' && typeof r.token === 'string' && r.token.trim()) {
        return {status:'confirmed', origin, token:r.token};
      }
      return {status:'error', message:'未收到有效授权'};
    }
  };
}
```

宿主展示二维码并轮询，无需在脚本里开定时器。`expiresIn` 单位为秒，上限 900，非正值表示已过期。`scanned` 只表示已扫码；等待用户确认，过期则重新发起。跨调用状态可用 `context` 传递，不依赖全局变量。**多子域 Cookie 分发最佳实践**：若上游的登录中心、主站 API 与直播/媒体接口分属不同子域（如 `https://api.example.com` 与 `https://live.example.com`），可在 `qrLoginPoll` 确认结果中返回 `cookiesByOrigin`，按已声明的各个 origin 显式写入对应会话 Cookie（字符串或键值对象），避免主域凭据无法在子域生效。注：`cookie`、`cookies`、`cookiesByOrigin` 不接受 `cf_*`、`__cf*`、`_cfuvid` 等防刷挑战 Cookie，`headers` 不接受 `Host`、`Connection`、`Content-Length`、`Transfer-Encoding`、`Range`、`Accept-Encoding` 或 `Proxy-*` 等由网络层托管的保留头。

### 表单、图形验证码与受限验证页

表单登录用下列 `loginUi` 替代上面的入口。`login(values)` 将用户填写的字段按站点协议提交到同源登录接口，服务端确认后返回 `{success:true,session:{token}}`，拒绝则返回 `{success:false}`。独立的凭据设置用 `{key:'access',title:'访问凭证',type:'secret'}`，不设默认值。

```js
async loginUi() {
  return {fields:[
    {key:'user', label:'账号', type:'text'},
    {key:'password', label:'密码', type:'password', secret:true},
    {key:'code', label:'验证码', type:'captcha', imageUrl:'https://catalog.example.com/captcha'}
  ]};
},
```

服务端要求人工验证或触发防刷 / Cloudflare 安全挑战时，抛出 `ACCESS_DENIED`（或 `CAPTCHA_REQUIRED`）并附上已声明白名单内的同源 `verifyUrl`：宿主会弹出内置的**隔离 WebView 安全验证抽屉**，交由用户手动完成验证。验证通过后，本次内存会话内同域公开页面请求可复用该隔离 WebView 会话续读；防刷 Cookie 仅存于本次内存会话，不持久化落盘。普通权限不足且无验证页时省略 `verifyUrl`，避免循环重试。

```js
throw host.error('CAPTCHA_REQUIRED', '请在官网完成验证',
  {verifyUrl:'https://catalog.example.com/verify'});
```

<a id="lyrics"></a>

## 6. 加密辅助与同步歌词

### OAuth 2.0 PKCE：生成 S256 challenge

当你管理的授权服务要求 PKCE 时，用安全随机字节生成 verifier；用同一次授权会话保存 verifier 和 state，回调时先核对 state，再拿原 verifier 和 code 换 token。

```js
const randomHex = size => Array.from(new Uint8Array(host.random(size)),
  byte => byte.toString(16).padStart(2, '0')).join('');
const verifier = randomHex(32);
const state = randomHex(16);
const challenge = await host.crypto.sha256(verifier, 'base64url');
// 授权请求传 code_challenge=challenge、code_challenge_method=S256 和 state。
```

此段只计算 PKCE 参数。使用服务允许的浏览器方式、登记的回调 URI 和你控制的授权实现完成后续步骤；通用连接器 API 不自动接管 OAuth 回调或保存 verifier。不要把客户端密钥打包到 JS，也不要绕过服务对嵌入式 WebView 登录的限制。

### 使用 host.crypto

方法均为异步，文本默认以 UTF-8 编码。摘要默认返回小写十六进制；需要时可选 `'base64'` 或无填充的 `'base64url'`。

| 方法 | 用法 |
| --- | --- |
| `await host.crypto.md5(text)`、`await host.crypto.sha1(text)` | 只用于与既有协议兼容；例如 Subsonic 的 `md5(password + salt)` |
| `await host.crypto.sha256(text, encoding?)`、`await host.crypto.hmacSha256(key, text, encoding?)` | SHA-256 摘要或共享密钥签名 |
| `await host.crypto.base64Encode(text)`、`await host.crypto.base64Decode(data)` | 在 UTF-8 文本与 Base64 之间转换 |
| `await host.crypto.aesEncrypt(input)`、`await host.crypto.aesDecrypt(input)` | AES-128/192/256，CBC/ECB 与 PKCS#7；CBC 需要 16 字节 IV。明确声明密钥、IV、数据的编码 |
| `await host.crypto.rsaModPow({messageHex,exponentHex,modulusHex,padHexLength})` | 仅用于上游指定的旧协议；是模幂运算，不含 RSA 填充 |
| `await host.crypto.zlibInflate(data)` | 解开 Base64 包装的 zlib 或 raw deflate，得到 UTF-8 |
| `await host.crypto.krcDecode(data)` | 解开 Base64 包装的 KRC（包括可选 `krc1` 前缀），得到时轴文本 |

例：服务端要求以 Base64 传输 AES-CBC 密文，双方约定用十六进制传入 16 字节随机 IV：

```js
const params = {mode: 'cbc', key, keyEncoding: 'hex', iv, ivEncoding: 'hex'};
const cipher = await host.crypto.aesEncrypt({...params, data: text, outputEncoding: 'base64'});
const clear = await host.crypto.aesDecrypt({...params, data: cipher, dataEncoding: 'base64'});
```

输入和解压大小由宿主限制，参数错误返回 `BAD_INPUT`。密码、盐之外的私密材料、Cookie、签名过的临时地址和 Token 不要写进日志、夹具或包。

### 返回同步歌词、翻译和注音

在清单加 `lyrics`，用曲目 ID 查找原始歌词，返回真实格式。时间对齐的译文和罗马字可以用 LRC 的行级时间轴：

```js
async lyrics({chapterId}) {
  const lyric = await authorizedLyricsFor(chapterId);
  return {
    format: 'yrc', text: lyric.original,
    translation: '[00:05.00]海风',
    romaji: '[00:05.00]umikaze',
  };
}
```

| `format` | 时间轴示例 |
| --- | --- |
| `lrc` | `[00:05.00]海风`；可用行内时间戳表示逐词 |
| `yrc` | `[5000,1000](5000,500,0)海(5500,500,0)风`；词的开始时间为绝对毫秒 |
| `krc` | `[5000,1000]<0,500,0>海<500,500,0>风`；词的开始时间相对行首。压缩数据先用 `krcDecode` |
| `qrc` | `[5000,1000]海(5000,500)风(5500,500)`；词的开始时间为绝对毫秒 |
| `ttml` | `<p begin="00:00:05.000" end="00:00:06.000">海风</p>`；传完整 TTML 文本 |
| `vtt` | `WEBVTT` 文件开头，提示段如 `00:00:05.000 --> 00:00:06.000` |
| `srt` | 序号、`00:00:05,000 --> 00:00:06,000`、歌词行，提示段之间空一行 |

没有时间戳时加 `plainText`；只有上游明确表明是纯音乐才设 `instrumental:true`。暂无歌词与纯音乐是不同状态。

<a id="test"></a>

## 7. 测试、真网沙箱冒烟与排错

先用一组脱敏数据验证你**生成的**入口。这段代码可放进 `test/my-books.test.mjs`；其中地址、返回字段和后续断言应改成你的接口。示例以 JSON 小说为例。

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import createPlugin from '../plugins/my-books/index.js';
import {createTestHost} from '../sdk/host-helpers.mjs';
import {validateManifest, validateMethods, validateResult} from '../sdk/validate.mjs';

test('搜索返回预期作品', async () => {
  const manifest = validateManifest(JSON.parse(await readFile(
    new URL('../plugins/my-books/manifest.json', import.meta.url), 'utf8')));
  const origin = manifest.permissions.network.origins[0];
  const host = createTestHost({manifest, request({url}) {
    assert.equal(url, origin + '/novel/search?q=sea&page=1');
    return {status: 200, body: JSON.stringify({items: [
      {id: 'b1', title: 'Sea Notes'},
    ], nextPage: null})};
  }});
  const plugin = validateMethods(createPlugin(host), manifest);
  const input = {query: 'sea', page: 1};
  const result = validateResult('search', await plugin.search(input), manifest, input);
  assert.equal(result.items[0].id, 'b1');
});
```

```sh
npm run check
npm test
npm run smoke -- plugins/my-books --query="关键词"
npm run pack -- plugins/my-books my-books.zip
```

四条开发验证命令的分工：

| 命令 | 做什么 | 什么时候跑 |
| --- | --- | --- |
| `npm run check` | 用离线夹具校验八个官方模板的清单与方法契约 | 改动 SDK 或模板后 |
| `npm test` | 运行仓库中的脱敏离线单元测试（不联网、可重复） | 每次提交前 |
| `npm run smoke -- <插件目录> [--query=词] [--settings='{...}']` | **一键真网冒烟检测**：1) 清单与语法 + VM 沙箱校验；2) `latest` / `search`；3) `detail` + 封面图 HTTP 探测 + `chapters`；4) `read` / `resolve` + 电子书文件、首图或音视频流探测；声明 `ratings` 时自动执行 `lookupRating` 阶段（纯评分插件 2 阶段，混合插件 5 阶段） | 写完或修完真实站点连接器、打包安装前 |
| `npm run pack -- <插件目录> [输出.zip]` | 仅检查清单和 JS 语法并打包根目录的 `manifest.json` 与 `index.js`（不执行脚本） | 确认测试通过、准备导入手机时 |

`smoke` 在无 `fetch`/`URL`/`Buffer`/`process` 的 Node VM 隔离上下文中运行连接器，并强制检查 Orbis 真实的请求头白名单（发送自定义请求头须在 `manifest.features` 中声明 `account`）与域名授权，帮助你在安装到手机前就发现沙箱兼容问题。常用选项还包括 `--item=<id>`、`--chapter=<id>`、`--rating-title=<标题>`、`--rating-year=<年份>`、`--rating-media=<video|novel|manga|audio>`、`--timeout=15000`、`--skip-media` 与 `--json`；需要测试本地服务或自建 HTTP 协议栈时，可加 `--unrestricted`（或 `--no-sandbox`）配合 `--header` 与 `--cookie`（详见[第 11 章](#unrestricted)）。不要用离线或真网宿主执行来源不明的未审查脚本。

| 场景 | Orbis 中如何安装 |
| --- | --- |
| 先试自己的修改 | 「我的 → 来源管理 → 安装插件」选择本地 ZIP |
| 同事只需一个包 | 在支持直链导入的新版，从来源管理粘贴单个 HTTPS ZIP URL，预览并确认清单 |
| 想分发多个连接器和更新 | 「我的 → 来源管理 → 订阅源目录 → 右上角「仓库」」粘贴真实的 HTTPS `index.json`；刷新、选中连接器，再确认安装 |

`smoke` 使用清单的默认 `baseUrl`（含路径）和 `activeOrigin`，不会读取手机上的镜像选择。只有搜索的连接器必须带 `--query`。若第 3 或 4 阶段失败，先用 `--skip-media` 区分字段错误和资源问题，再恢复资源探测。Node VM 只近似模拟应用环境，不是运行不可信代码的安全边界。命令行、报告与历史记录可能包含参数或签名地址，不要传真实凭据或公开原始输出。

| 错误码 | 先检查什么 |
| --- | --- |
| `PERMISSION_DENIED` | 对照清单检查站点、重定向、CDN、端口和请求头；新增域名重新确认 |
| `OUTPUT_INVALID` | 对照类型检查详情 ID、分页、非空正文、资源 MIME 和过期时间 |
| `PARSE_ERROR` | 用脱敏响应核对编码、字段和选择器，排除实际返回登录页 |
| `AUTH_REQUIRED` | 会话缺失或失效，重新登录并调用 `profile` |
| `ACCESS_DENIED` | 核实账号权限；遇防刷/Cloudflare 挑战时可附白名单 `verifyUrl`，触发隔离 WebView 抽屉由用户手动验证并在内存会话续读；无合法验证页时省略 |
| `CAPTCHA_REQUIRED` | 让用户在隔离 WebView 验证抽屉完成来源挑战，再由用户重试 |
| `RATE_LIMITED` | 遵守上游等待时间，秒换算成 `retryAfterMs`，不要并发重试 |
| `NETWORK_ERROR` / `TIMEOUT` | 检查网络、公网 HTTPS 证书（不接受过期/错配证书与 HTTPS 降级跳转）与上游可达性；旧站明文 HTTP 需在扩展设置开启兼容开关 |
| `SOURCE_ERROR` / `UNSUPPORTED_MEDIA` | 上游接口异常或流格式不受支持，核对响应体与 8 种视频 / 12 种音频 MIME 契约 |
| `PAYMENT_REQUIRED` / `VIP_REQUIRED` | 来源内容需要付费或会员权限，直接返回对应错误提示 |
| `UNSUPPORTED_METHOD` | 核对能力名、导出的方法和宿主版本 |

在实际手机上检查导入、域名授权、搜到内容、打开正文或开始播放。URL 在夹具里能解析，不等于真机可访问上游、解码音频、完成登录或安装。

<a id="发布订阅"></a>

<a id="publish"></a>

## 8. 发布免费订阅源目录

准备发布前，把连接器放在 `plugins/连接器名/`；更新插件时提升清单版本，然后重新生成根目录的索引和 ZIP：

```sh
npm run market:build
npm test
npm run market:validate
```

**GitHub Pages。** Fork 此仓库，确认默认分支为 `main`，启用 Actions。进入 Settings → Pages → Build and deployment，将 Source 设为 GitHub Actions。在 Actions 手动运行 **Publish connector subscription**，部署成功后将 Pages 站点地址加上 `/index.json`。之后推送到 `main` 会重新部署。工作流使用 Pages 返回的站点根 URL，包含项目子路径；请勿把仓库主页链接当订阅 URL。

**Cloudflare Pages。** 按 [Pages 构建配置](https://developers.cloudflare.com/pages/configuration/build-configuration/) 连接自己的仓库，根目录留空，构建命令填 `npm run market:build -- --site-dir _site`，输出目录填 `_site`，Node 选 20 或更新版。Cloudflare 会把 `CF_PAGES_URL` 提供给构建；要固定自定义域名时设 `MARKET_BASE_URL`。也可选择 Direct Upload，不接仓库：

```sh
npm run market:build -- --base-url https://connectors.example.com --site-dir _site
node market/validate-index.mjs _site/index.json --verify-dist
npm run docs:build -- --site-dir _site
```

将 `_site` 上传至已绑定的 HTTPS 站点。若使用支持相对下载地址的新版 Orbis，也可直接部署根 `index.json` 和 `dist/` 的现成产物，无需设置 base URL。

**验证发布。** 在浏览器打开实际的 `index.json`，任选索引中一条 ZIP 地址确认能下载，再使用 Orbis 订阅和安装。索引与 ZIP 必须同批部署：SHA-256 校验失败时不要绕过校验，应重新发布匹配的文件并刷新 App 订阅。任何新增域名都需要用户确认；只发布自己有权分发的连接器。

<a id="compat"></a>

## 9. 既有单文件 JavaScript 扩展格式兼容

除原生 `.zip` 外，Orbis 沙箱也支持下方脚本头格式及其静态 JSON 数组索引。`fikushon` 对应小说，`manga` 对应漫画，`bangumi` 对应视频。与原生包一样，访问域名须经用户确认，遵循相同的默认公网 HTTPS、用户可选开启旧站明文 HTTP 兼容与隔离 WebView 验证抽屉等沙箱规则。`@mirrors` 用逗号或空格分隔备用地址；切换时 `this.webSite` 保留主站路径。

以下 `coast.js` 只有虚构数据，不发网络请求。`latest` / `search` 返回列表，`detail` 的 `episodes[].urls` 生成目录，`watch` 为小说返回 `content`、漫画返回图片 `urls`、视频返回播放资源。

```js
// ==MiruExtension==
// @name Coast Example
// @package org.example.coast
// @version 1.0.0
// @author Example
// @type fikushon
// @webSite https://catalog.example.com
// @mirrors https://mirror.example.org
// ==/MiruExtension==
class Coast extends Extension {
  async latest(page) {
    return page === 1 ? [{title:'海岸', url:'/books/1'}] : [];
  }
  async search(query, page) {
    return (await this.latest(page)).filter(row => row.title.includes(query));
  }
  async detail(url) {
    return {title:'海岸', url, desc:'一则虚构的短篇',
      episodes:[{title:'正文', urls:[{name:'第一章', url:'/books/1/1'}]}]};
  }
  async watch(url) { return {content:['潮水在清晨退去。']}; }
}
export default Coast;
```

兼容索引的顶层是数组，字段与脚本头一致，`url` 指向单个脚本。它与第 8 节构建的原生 ZIP 索引分开托管，不要混合两种结构。

```json
[
  {"package":"org.example.coast","name":"Coast Example","version":"1.0.0",
   "author":"Example","type":"fikushon","url":"https://catalog.example.com/coast.js"}
]
```

<a id="cms-vod"></a>

## 10. 标准 CMS VOD 接口（XML/JSON）与纯数据媒体清单

除了原生 `.zip` 插件与单文件 `.js` 扩展，Orbis 宿主已原生支持直接导入**标准 CMS VOD 接口**（`type: 0` XML / `type: 1` JSON，通常位于 `/provide/vod/`，支持 `ac=list`、`ac=detail`、`t`、`pg`、`wd`、`ids`）以及**纯数据单仓/多仓媒体清单**（顶层含 `sites` / `lives` / `urls` / `storeHouse` 字段的 JSON）。导入外部地址时由用户逐项确认域名权限。

下方展示纯数据单仓与多仓清单的最小结构（示例域名无线上服务）：

```json
{
  "sites": [
    {"key": "demo-vod", "name": "自建影视归档", "type": 1, "api": "https://vod.example.com/api.php/provide/vod/"}
  ],
  "lives": [
    {"name": "公开频道表", "type": 0, "url": "https://vod.example.com/live/channels.m3u"}
  ],
  "urls": [
    {"name": "单仓示例", "url": "https://manifest.example.com/single.json"}
  ],
  "storeHouse": [
    {"sourceName": "多仓聚合示例", "sourceUrl": "https://manifest.example.com/multi.json"}
  ]
}
```

### 用标准 Orbis 视频插件封装自定义 CMS 接口

如果上游 CMS 增加了自定义鉴权、特殊字段映射或需要独立的筛选与追更逻辑，也可以用标准 Orbis `video` 插件在 JS 沙箱中封装。下方示例覆盖 `filters`、`latest`、`search`、`detail`、`chapters`、`resolve`、`checkUpdate`，并按标准 `$$$`（线路分隔）与 `#` / `$`（剧集分隔）解析多线路播放表：

```js
const ORIGIN = 'https://vod.example.com';
const API = ORIGIN + '/api.php/provide/vod/';
const STREAM_ORIGINS = ['https://vod.example.com', 'https://cdn.example.com'];

function parseLines(row) {
  const names = String(row.vod_play_from || 'default').split('$$$');
  const groups = String(row.vod_play_url || '').split('$$$');
  return groups.map((group, gi) => {
    const lineId = `line-${gi + 1}`;
    const lineTitle = (names[gi] || `线路 ${gi + 1}`).trim() || lineId;
    const episodes = group.split('#').map((entry, ei) => {
      const idx = entry.indexOf('$');
      const title = (idx >= 0 ? entry.slice(0, idx) : `第 ${ei + 1} 集`).trim();
      const url = (idx >= 0 ? entry.slice(idx + 1) : entry).trim();
      return url ? {key: `ep-${ei + 1}`, title: title || `第 ${ei + 1} 集`, url, episodeNumber: ei + 1} : null;
    }).filter(Boolean);
    return {lineId, lineTitle, episodes};
  }).filter(line => line.episodes.length > 0);
}

function isAllowedStream(url) {
  return STREAM_ORIGINS.some(origin => url.startsWith(origin + '/'));
}

function guessMime(url) {
  return /\.m3u8(?:$|[?#])/i.test(url) ? 'application/vnd.apple.mpegurl' : 'video/mp4';
}

export default function createPlugin(host) {
  async function getJson(query) {
    const res = await host.request({url: API + '?' + query, headers: {Accept: 'application/json'}});
    if (res.status === 404) throw host.error('NOT_FOUND', '未找到对应条目');
    if (res.status === 429) throw host.error('RATE_LIMITED', '请求过于频繁');
    if (res.status < 200 || res.status >= 300) throw host.error('HTTP_ERROR', 'HTTP ' + res.status);
    try { return JSON.parse(res.body); } catch { throw host.error('PARSE_ERROR', 'CMS JSON 解析失败'); }
  }
  const toItem = row => ({
    id: String(row.vod_id),
    title: String(row.vod_name || '').trim() || String(row.vod_id),
    url: `${API}?ac=detail&ids=${encodeURIComponent(String(row.vod_id))}`,
    ...(isAllowedStream(String(row.vod_pic || '')) ? {cover: {url: row.vod_pic}} : {}),
    ...(row.vod_remarks ? {update: String(row.vod_remarks)} : {}),
  });
  const toPage = (data, page) => {
    const rows = Array.isArray(data.list) ? data.list : [];
    const total = Number(data.pagecount) || page;
    return {items: rows.map(toItem), nextPage: page < total && rows.length > 0 ? page + 1 : null};
  };

  return {
    async filters() {
      const data = await getJson('ac=list');
      const options = {'': '全部'};
      for (const c of data.class || []) options[String(c.type_id)] = String(c.type_name);
      return {items: {type: {title: '分类', options, default: ''}}};
    },
    async latest({page = 1, filter = {}} = {}) {
      const t = filter.type ? `&t=${encodeURIComponent(String(filter.type))}` : '';
      return toPage(await getJson(`ac=detail&pg=${page}${t}`), page);
    },
    async search({query, page = 1}) {
      const wd = encodeURIComponent(String(query || '').trim());
      return toPage(await getJson(`ac=detail&wd=${wd}&pg=${page}`), page);
    },
    async detail({itemId}) {
      const row = (await getJson(`ac=detail&ids=${encodeURIComponent(itemId)}`)).list?.[0];
      if (!row) throw host.error('NOT_FOUND', '未找到对应条目');
      return {
        ...toItem(row),
        id: itemId,
        description: String(row.vod_content || row.vod_blurb || '').replace(/<[^>]+>/g, '').trim(),
        authors: [row.vod_director, row.vod_actor].filter(Boolean).map(String),
      };
    },
    async chapters({itemId, page = 1}) {
      if (page > 1) return {items: [], nextPage: null};
      const row = (await getJson(`ac=detail&ids=${encodeURIComponent(itemId)}`)).list?.[0];
      if (!row) throw host.error('NOT_FOUND', '未找到对应条目');
      const items = [];
      for (const line of parseLines(row)) {
        for (const ep of line.episodes) {
          items.push({
            id: `${line.lineId}:${ep.key}`,
            title: ep.title,
            lineId: line.lineId,
            lineTitle: line.lineTitle,
            episodeNumber: ep.episodeNumber,
          });
        }
      }
      return {items: items.slice(0, 1000), nextPage: null};
    },
    async resolve({itemId, chapterId}) {
      const row = (await getJson(`ac=detail&ids=${encodeURIComponent(itemId)}`)).list?.[0];
      if (!row) throw host.error('NOT_FOUND', '未找到对应条目');
      const [wantLine, wantEp] = String(chapterId).split(':');
      const lines = parseLines(row);
      const ordered = [...lines.filter(l => l.lineId === wantLine), ...lines.filter(l => l.lineId !== wantLine)];
      const sources = [];
      for (const line of ordered) {
        const ep = line.episodes.find(e => e.key === wantEp);
        if (!ep || !isAllowedStream(ep.url)) continue;
        sources.push({
          id: `${line.lineId}-${ep.key}`,
          label: `${line.lineTitle} · ${ep.title}`.slice(0, 100),
          line: line.lineTitle.slice(0, 60),
          url: ep.url,
          mimeType: guessMime(ep.url),
          expiresAt: null,
        });
        if (sources.length >= 30) break;
      }
      if (!sources.length) throw host.error('NOT_FOUND', '白名单域名内无可用播放流');
      return {kind: 'video', sources, subtitles: []};
    },
    async checkUpdate({itemId}) {
      const row = (await getJson(`ac=detail&ids=${encodeURIComponent(itemId)}`)).list?.[0];
      return row?.vod_remarks ? {update: String(row.vod_remarks)} : {};
    },
  };
}
```

### 支持范围：纯数据接口与跨端 JS 运行时

为保持 Android 与 iOS 行为一致，Orbis 的媒体清单支持范围如下：

- **纯数据接口与 JS 插件统一执行**：标准 CMS VOD（`type: 0` XML / `type: 1` JSON）、纯数据清单与 Orbis JS 插件共用同一套网络权限与内存模型，双端行为一致。
- **不支持外部 `jar` / `spider` 原生字节码**：外部 JVM/DEX 字节码无法在 iOS 上跨端运行，宿主会跳过此类条目；需要自定义解析逻辑时，可用标准 Orbis JS 插件实现。
- **插件化扩展**：所有解析逻辑均以标准插件或纯数据接口按需接入，保持核心播放器精简与双端一致。

<a id="unrestricted"></a>

## 11. 非沙箱宽松模式与自建请求规范指南

Orbis 提供两套网络运行模式：**默认隔离模式**（新安装扩展默认生效，按 `manifest.permissions.network.origins` 限定公网 HTTPS 访问）与**宽松网络模式**（在扩展详情开启单插件信任，或在「来源管理」开启全局宽松模式后生效）。公开分发的常规网站连接器建议优先适配默认模式；对接自托管服务、局域网设备或自定义 HTTP 协议栈时，可按需开启宽松模式并使用完整 HTTP 能力。

### 三种运行模式对比：默认沙箱、单插件信任与全局关闭网络沙箱

| 维度 | 默认沙箱模式（未信任扩展默认） | 单插件信任模式（扩展详情中单独开启） | 全局关闭网络沙箱（来源管理全局开关） |
| --- | --- | --- | --- |
| 生效范围 | 所有新安装或未单独授权的插件 | 仅当前被用户显式信任的单个插件 | 已安装的全部插件（仅建议自托管/联调环境） |
| 域名与协议 | 仅允许 `manifest.permissions.network.origins` 内的公网 HTTPS（旧站 HTTP 须单独开兼容且不带凭据） | 放行合法 `http://` / `https://`（含本机 `127.0.0.1`、局域网与动态镜像），仍拦截 `file://`、`javascript:` 与控制字符注入 | 同左，放行动态域名与内网自建服务，仍拦截危险协议与 CRLF 注入 |
| HTTP 方法与请求头 | 仅 `GET` / `POST`；非公共请求头需声明 `account` 且拦截保留头 | 支持 `GET` / `POST` / `PUT` / `DELETE` / `PATCH` / `HEAD` 与自定义协议头 | 同左，并放开完整响应头与 `setCookies` 读取 |
| 重定向与 Cookie | 自动跟随 HTTPS 重定向；强制 `cookieMode: 'isolated'` 独立加密罐 | 支持 `followRedirects: false` 接管 3xx，支持 `cookieMode: 'isolated' \| 'manual'` | 额外支持 `cookieMode: 'shared'` 在同会话内共享 Cookie |
| 二进制与响应上限 | UTF-8 / 指定字符集文本；标准响应大小上限 | 支持 `bodyEncoding: 'base64'`、`responseEncoding: 'base64'` 及 `maxBytes`（最高 32 MB） | 同左，最高 32 MB 流式上限 |
| 适用场景 | 公开发布、订阅分发、常规公开网站连接器 | 个人 NAS、局域网服务、自建 REST / 二进制协议插件 | 本地开发联调、多插件共享内网网关会话 |

无论处于哪种模式，JS 运行时都不暴露本地文件系统（`fs`）接口；站点需要人机验证时，统一通过带 `verifyUrl` 的错误交由应用内可见 WebView 处理。

### 封装插件自建请求客户端（Custom Request Client）

在非沙箱 / 宽松模式下，插件可通过 `host.http.request(...)`（与 `host.request(...)` 等价）统一封装一套可复用的自建请求客户端：自主控制 `method`、自定义协议头、二进制 `base64` 收发、关闭自动跳转（`followRedirects: false`）以手工读取 `3xx` 的 `headers.location` 与 `setCookies`、使用 `cookieMode: 'manual'` 完全自管会话 Cookie，并在遇到站点安全验证时规范抛出带 `verifyUrl` 的 `CAPTCHA_REQUIRED` / `ACCESS_DENIED`，交由 App 可见 WebView 由用户本人完成验证。

```js
function createCustomClient(host, baseUrl) {
  let manualCookie = '';

  function mergeSetCookies(list = []) {
    const bag = new Map(
      manualCookie.split(';').map(s => s.trim()).filter(Boolean)
        .map(pair => { const i = pair.indexOf('='); return i > 0 ? [pair.slice(0, i), pair.slice(i + 1)] : null; })
        .filter(Boolean)
    );
    for (const line of list) {
      const first = String(line).split(';')[0] || '';
      const i = first.indexOf('=');
      if (i > 0) bag.set(first.slice(0, i).trim(), first.slice(i + 1).trim());
    }
    manualCookie = [...bag.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
  }

  return async function send(path, {method = 'GET', headers = {}, body, binary = false, maxBytes} = {}) {
    let url = path.startsWith('http') ? path : baseUrl + path;
    for (let hop = 0; hop < 3; hop++) {
      const res = await host.http.request({
        url,
        method,
        headers: {
          'X-Client-Proto': '2.0',
          ...(manualCookie ? {Cookie: manualCookie} : {}),
          ...headers,
        },
        body,
        bodyEncoding: binary && body ? 'base64' : 'utf8',
        responseEncoding: binary ? 'base64' : 'utf8',
        followRedirects: false,
        cookieMode: 'manual',
        ...(maxBytes ? {maxBytes} : {}),
      });
      if (res.setCookies?.length) mergeSetCookies(res.setCookies);
      if ([301, 302, 303, 307, 308].includes(res.status) && res.headers.location) {
        url = res.headers.location.startsWith('http') ? res.headers.location : baseUrl + res.headers.location;
        if (res.status === 303) { method = 'GET'; body = undefined; }
        continue;
      }
      if (res.status === 401) throw host.error('AUTH_REQUIRED', '请先登录该服务');
      if (res.status === 403 && res.headers['x-verify-path']) {
        // 交由 App 弹出可见 WebView 给用户手动验证，不自动绕过
        throw host.error('CAPTCHA_REQUIRED', '请在验证页完成人工确认', {
          verifyUrl: baseUrl + res.headers['x-verify-path'],
        });
      }
      if (res.status < 200 || res.status >= 300) throw host.error('HTTP_ERROR', 'HTTP ' + res.status);
      return res;
    }
    throw host.error('HTTP_ERROR', '重定向次数过多');
  };
}
```

### 使用 `--unrestricted` 本地联调与自动化验证

`scripts/smoke.mjs` 原生支持以非沙箱宽松模式跑完 4 阶段冒烟测试，并在文本与 `--json` 报告中明确标注运行模式（`mode: "unrestricted"` vs `"sandbox"`）。开发阶段可对接本机 `http://127.0.0.1:8080` 或局域网测试服务，并通过 `--header`（可重复）和 `--cookie` 注入联调协议头与会话。在单元测试中，也可使用 `createTestHost({manifest, unrestricted: true, request})` 与 `validateResult(method, res, manifest, input, {unrestricted: true})` 编写离线回归用例。

```sh
# 非沙箱宽松模式联调（--unrestricted 与 --no-sandbox 等价）
npm run smoke -- ./plugins/my-plugin --query="sea" --unrestricted \
  --header "X-Client-Proto: 2.0" --header "X-Trace-Id: dev-1" \
  --cookie "session=dev_fixture"

# 输出包含 mode 字段的 JSON 报告，便于 CI 或脚本断言
npm run smoke -- ./plugins/my-plugin --query="sea" --no-sandbox --json
```

| 常见问题 | 原因与处理方式 |
| --- | --- |
| 不带参数跑 `smoke` 报 `PERMISSION_DENIED` | 默认以严格 `sandbox` 模式运行，拦截非 HTTPS、本机 IP、`PUT`/`PATCH`/`DELETE`/`HEAD`、`base64` 载荷与未声明请求头；本地联调请加 `--unrestricted`，面向公开发布的插件须确保默认沙箱模式也能通过 |
| `followRedirects: false` 后没有拿到 `setCookies` | 确认以 `--unrestricted` 运行，并读取 `res.setCookies` 数组（而非仅看单字符串 `res.headers['set-cookie']`） |
| `cookieMode: 'manual'` 请求未自动带上之前的 Cookie | `manual` 模式不会读写宿主 Cookie 罐，需由插件自行保存 `res.setCookies` 并在后续请求的 `headers.Cookie` 中传入 |
| `bodyEncoding: 'base64'` 报 `BAD_INPUT` | 检查传入的 `body` 是否为合法 Base64 字符串（勿带多余换行或非法字符） |
| 大响应触发 `maxBytes` 错误 | 非沙箱模式单次请求可声明最大 `33554432`（32 MB）的 `maxBytes`，超大媒体文件仍应交由原生下载器或播放器流式拉取 |

### 7 组通用 `host.*` 底层能力与 `custom-protocol` 脚手架模板

除了基础网络与解析原语，Orbis 0.1 宿主与离线/实测工具链（`createTestHost`、`scripts/smoke.mjs`）1:1 对齐提供以下 **7 组通用 `host.*` 底层能力**，帮助插件以标准 RFC / 国标方式编排缓存、签名、加解密、压缩、会话与退避，无需依赖任何浏览器或 Node 全局对象：

| 能力组 | 核心方法 / 属性 | 说明与约束 |
| --- | --- | --- |
| `host.http` | `host.http.request(req)`（等价于 `host.request`） | 支持自定义 HTTP 方法（`GET`/`POST`/`PUT`/`DELETE`/`PATCH`/`HEAD`）、自定义协议头、`followRedirects: false`、`cookieMode`、`base64` 二进制收发、`maxBytes`（非沙箱最高 32 MB）以及 **`responseCacheKey` / `responseCacheTtlMs`**（`1000..3600000` ms，默认 `600000`，将原始响应字节直写 `host.cache`，返回 `body: ''`、`bodyCacheKey`、`byteLength`/`bodyLength` 与 `content-range`/`content-length`/`accept-ranges` 等元数据） |
| `host.cache` | `get`、`readSlice`、`set`、`copySlice`、`writeSlice`、`compose` / `concat`、`has`、`size`、`remove`、`keys`、`clear` | 每插件 **16 MiB 纯内存易失 LRU 字节缓存（绝不落盘）**，支持在宿主侧零拷贝切片、原地写入与多片段拼接，避免大块二进制经 Base64 往返 JS 堆 |
| `host.storage` | `get(key)`、`set(key, value, {ttlMs?})`、`remove(key)`、`keys()`、`clear()` | 插件隔离的 KV 缓存，支持按 `ttlMs` 自动过期；单插件配额上限 **128 个键 / 总计 256 KB** |
| `host.crypto` | `sm3`、`md5`/`sha1`/`sha256`/`sha512`（支持二进制与 `cacheKey`）、`hmacSha1`/`hmacSha512`、`aesEncrypt`/`aesDecrypt`（支持 `padding: 'pkcs7' \| 'none'`）、`aesGcm*`、`aesCtr*`、**`aesCtrEncryptBatch`/`aesCtrDecryptBatch`**、`gzip*`、`zlibDeflate` | 标准 GB/T 32905-2016 `sm3`、支持 `inputEncoding` 与 `cacheKey` 的摘要、无填充 AES、`aesCtr*Batch`（支持 8/16 字节 IV、任意非 16 字节对齐 `skipBytes >= 0` 与 `cacheKey` → `outputCacheKey` 零拷贝转换）及带 2 MiB 解压上限的 gzip/zlib |
| `host.cookies` | `get(url)`、`set(url, cookieHeader)`、`clear(url?)` | 按域名作用域管理会话 Cookie（支持 `Set-Cookie` 属性与 `k=v; ...` 串），与插件 Cookie 罐同步；默认沙箱下仍校验域名并拦截防御 Cookie |
| `host.runtime` | 只读冻结对象：`platform`、`apiVersion: '0.1'`、`unrestricted`、`userAgent` | 同步返回当前宿主平台标识、API 版本、是否处于非沙箱宽松模式及默认 UA |
| `host.sleep` | `sleep(ms)` | 可取消的有界休眠，自动钳制在 `0..10000` ms，适合短时 `429`/`503` 礼貌退避（取消时抛出 `CANCELLED`） |

开箱即用的 [custom-protocol](../templates/custom-protocol/index.js) 模板完整示范了上述 7 组能力与 `proxy()` 回环流代理（加密握手 + 302 跳转 + `host.storage` 令牌/线路缓存 + `hmacSha512` 请求签名 + `gzipDecompress` 响应解压 + `responseCacheKey` / `host.cache` / `sm3({cacheKey})` / `aesCtrDecryptBatch(skipBytes)` + `proxy()` 随机 Range Seek + 遇 `403` 规范抛出带 `verifyUrl` 的 `ACCESS_DENIED`）：

```sh
# 1. 创建自定义协议连接器脚手架
npm run create -- --template custom-protocol \
  --id org.example.myproto --name "我的协议源" \
  --origin https://api.example.com --out plugins/my-proto

# 2. 对接本地测试服务跑完 4 阶段非沙箱冒烟测试
npm run smoke -- plugins/my-proto --query="sea" --unrestricted \
  --settings='{"baseUrl":"http://127.0.0.1:8080"}'
```

```js
// 6 组 host.* 底层能力组合用法（全中立示例域名，不含 Node/浏览器全局 API）
const mode = host.runtime.unrestricted ? 'unrestricted' : 'sandbox';
let token = await host.storage.get('proto:token');
if (!token) {
  const iv = Array.from(new Uint8Array(host.random(12)), b => b.toString(16).padStart(2, '0')).join('');
  const sealed = await host.crypto.aesGcmEncrypt({
    key: '0123456789abcdef0123456789abcdef', iv, ivEncoding: 'hex', aad: 'proto-v2',
    data: JSON.stringify({platform: host.runtime.platform, mode}),
  });
  const sig = await host.crypto.hmacSha512('example-secret', sealed, 'hex');
  const res = await host.http.request({
    url: 'https://api.example.com/v2/handshake', method: 'POST',
    headers: {'X-Signature': sig, 'User-Agent': host.runtime.userAgent},
    body: sealed, followRedirects: false, cookieMode: 'manual',
  });
  if (res.setCookies?.[0]) await host.cookies.set('https://api.example.com', res.setCookies[0]);
  token = JSON.parse(res.body).token;
  await host.storage.set('proto:token', token, {ttlMs: 300_000});
}
await host.sleep(20);
const compressed = await host.crypto.gzipCompress('{"ok":true}');
const restored = await host.crypto.gzipDecompress(compressed);
```

### 本轮新增协议速查：直播互动、嵌套回复、漫画切片重排与大规模筛选

| 能力模块 | 新增类型 / 方法 / 字段 | 用途说明 |
| --- | --- | --- |
| 直播互动 | `sendDanmaku`、`liveEmotes`、`PluginLiveEmote`、`PluginLiveEmoteGroup`、扩展 `DanmakuComment`（`sender` / `badge` / `emoteUrl` / `emoteText` / `emoteWidth` / `emoteHeight`）、`liveDanmaku.emotes` | 直播间发送弹幕或表情贴纸、加载分组表情面板，并在实时弹幕中渲染发送者、徽章与图片表情 |
| 评论嵌套回复 | `postReview({itemId, parentId, replyToId, replyToAuthor, content})`、`Review`（`parentId` / `replyToAuthor` / `replies`） | 支持直接向指定评论/子楼层发起嵌套回复，并在书评/影评列表中返回内联子回复树 |
| 漫画切片重排 | `Resource.imageTransform`（`horizontalReverse` / `verticalReverse` / `grid` / `slices` + `remainder: 'even' \| 'last' \| 'first'`）及动态钩子 `imageTransform` / `decodeImage` | 声明式还原条带/宫格切图顺序；切片规则依赖图片实际宽高时通过 `imageTransform({url, width, height})` 动态计算，或通过 `decodeImage` 返回解码字节/重排配方 |
| 发现页大规模筛选 | `FilterGroup.optionGroups` 与 `{keep: true}` | 为数百/上千项筛选条件提供分组折叠结构，切换某维度时对未变化维度返回 `{keep: true}` 以复用宿主缓存，避免重复回传大体积筛选表 |

```js
// 1) 直播表情与富弹幕  2) 嵌套回复  3) 漫画切片重排  4) 筛选分组与增量缓存
export const snippets = {
  liveEmotes: async () => ({
    groups: [{
      id: 'basic', title: '常用',
      emotes: [{id: 'wave', text: '[挥手]', url: 'https://live.example.com/e/wave.png', width: 48, height: 48}],
    }],
  }),
  sendDanmaku: async ({itemId, text, color = '#FFFFFF', emoteId}) => ({ok: true, message: `${itemId}:${emoteId || text}:${color}`}),
  nestedReview: {
    id: 'r1', author: '读者甲', content: '节奏很稳',
    replies: [{id: 'r1-1', parentId: 'r1', author: '读者乙', replyToAuthor: '读者甲', content: '同意'}],
  },
  mangaPage: {
    url: 'https://img.example.com/ch1/01.jpg',
    imageTransform: {type: 'verticalReverse', count: 10, remainder: 'last'},
  },
  filters: async ({filter = {}}) => ({
    items: {
      catalog: filter.catalog?.length ? {keep: true} : {
        title: '目录',
        optionGroups: [{title: '文学', options: {classic: '经典', essay: '散文'}}],
      },
    },
  }),
};
```

### 16 MiB 易失内存缓存、密码学补强与通用本地回环流代理（`host.cache` / `proxy()`）

面向动态 M3U8 改写、短效签名 URL 的 Range 续期，以及自建私有加密流媒体的随机 Seek 等通用流协议场景，Orbis 0.1 提供零拷贝内存字节句柄与本地回环流代理契约：

| 能力模块 | 核心接口 / 字段 | 行为与约束 |
| --- | --- | --- |
| HTTP 内存缓存直写 | `host.http.request({ responseCacheKey, responseCacheTtlMs? })` | TTL 范围 `1000..3600000` ms（默认 `600000`），原始响应字节直写 `host.cache`，返回 `body: ''`、`bodyCacheKey`、`byteLength`/`bodyLength` 与 `content-range`、`content-length`、`accept-ranges`、`content-type` 等完整响应元数据 |
| 16 MiB 易失字节缓存 | `host.cache.{get, readSlice, set, copySlice, writeSlice, compose, concat, has, size, remove, keys, clear}` | 每插件独立 **16 MiB 纯内存 LRU 缓存，绝不落盘**；`readSlice` 默认 `'base64'`；`writeSlice` / `compose` / `concat` 支持混合 `{ cacheKey, offset?, length? }` 与 `{ data, encoding? }` |
| 密码学补强 | `host.crypto.sm3`、升级 `md5`/`sha1`/`sha256`/`sha512`、`aesEncrypt`/`aesDecrypt(padding)`、`aesCtrEncryptBatch`/`aesCtrDecryptBatch` | `sm3` 默认 64 位小写 hex；5 种哈希均支持二进制 `inputEncoding` 与 `{ cacheKey, offset?, length? }`（`sha256`/`sha512` 兼容既有字符串第二参数）；AES 支持 `padding: 'pkcs7' \| 'none'`（无填充需 16 字节正整数倍）；批量 AES-CTR 支持 8/16 字节 IV、任意非 16 字节对齐 `skipBytes >= 0` 以及 `outputCacheKey` 零拷贝输出 |
| 通用回环流代理 | `VideoSource.proxy: { path?, params? }` + 插件导出 `proxy(input, host)` | 声明 `proxy` 时 `url` 可省略，同一次 `resolve()` 的多条线路可携带不同 `params`；`VideoGateway` 原样透传 `HEAD` 与原始 `Range`，返回 `body` / `bodyBase64` / `bodyCacheKey`（配 `releaseAfterSend: true` 在发送期间锁定缓存防 LRU 驱逐、发送完或断连后自动释放）或 `upstream`；单次超时 30s 且播放器 Seek 断开时联动取消在途请求 |

```js
// 自建私有加密流媒体随机 Range Seek 示例（全中立 example.com，零 Base64 进出 JS 堆）
export const streamProxyExample = {
  resolve: async ({chapterId}) => ({
    kind: 'video',
    sources: [{
      id: 'private-mp4', label: '1080P 回环代理', mimeType: 'video/mp4', expiresAt: null,
      proxy: {path: `/${encodeURIComponent(chapterId)}/stream.mp4`, params: {streamPath: '/streams/demo.bin', headerBytes: 16}},
    }],
    subtitles: [],
  }),
  proxy: async (req, host) => {
    const upstream = 'https://stream.example.com' + req.params.streamPath;
    if (req.method === 'HEAD') {
      const head = await host.http.request({url: upstream, method: 'HEAD'});
      return {status: 200, contentType: 'video/mp4', headers: {'accept-ranges': 'bytes', 'content-length': head.headers['content-length']}};
    }
    const rawKey = 'raw:' + (await host.crypto.sm3(`${req.path}|${req.range || 'full'}`)).slice(0, 16);
    const outKey = 'plain:' + rawKey.slice(4);
    const res = await host.http.request({url: upstream, headers: req.range ? {Range: req.range} : {}, responseCacheKey: rawKey, responseCacheTtlMs: 60_000});
    try {
      const start = Number(/^bytes\s+(\d+)-/i.exec(res.headers['content-range'] || '')?.[1] ?? 0);
      const headerBytes = req.params.headerBytes ?? 16;
      const encStart = Math.max(start, headerBytes);
      const segOffset = encStart - start;
      const batch = await host.crypto.aesCtrDecryptBatch({
        key: '00112233445566778899aabbccddeeff', keyEncoding: 'hex', cacheKey: rawKey, outputCacheKey: outKey,
        segments: [{offset: segOffset, length: res.byteLength - segOffset, iv: '0102030405060708', ivEncoding: 'hex', skipBytes: encStart - headerBytes}],
      });
      return {
        status: res.status === 206 ? 206 : 200, contentType: 'video/mp4',
        headers: {'accept-ranges': 'bytes', 'content-range': res.headers['content-range'], 'content-length': String(batch.byteLength)},
        bodyCacheKey: outKey, offset: 0, length: batch.byteLength, releaseAfterSend: true,
      };
    } finally {
      await host.cache.remove(rawKey);
    }
  },
};
```

### 通用账号收藏夹/同步/条目动作、多子源隔离与换源元数据（Orbis `v0.1.3+`）

面向需要远端收藏夹管理、跨端状态同步、自定义条目上下文操作或聚合多个子源站点的连接器，SDK `v1.3.0`（对应 Orbis `v0.1.3+`）提供了一套完整且向后兼容的协议：

| 能力模块 | 核心接口 / 字段 | 边界与宿主行为 |
| --- | --- | --- |
| 远端收藏夹 | `features: ["accountCollections"]` + `accountCollections` / `mutateCollection` | 最多返回 128 个唯一集合（不透明 `id` 1–128 字符无控制字符，`title` ≤ 80、`subtitle` ≤ 160、`kind`: `favorite\|playlist\|watchlist\|shelf\|custom`，支持根级 `canCreate`）；`mutateCollection` 支持 `action: 'add' \| 'remove' \| 'create'`（`create` 时 `title` 必填） |
| 账号状态同步 | `features: ["accountSync"]` 或 `["accountSync:<scope>"]` + `syncAccountState` | 宽泛 `accountSync` 默认同步 `favorite` 与 `progress`；细粒度作用域遵循 `/^accountSync:[a-z][a-zA-Z0-9_-]{0,27}$/`（如 `favorite`/`progress`/`history`/`bookshelf`/`watchLater`）。隐私模式或隐私空间切换时由宿主直接静默跳过（零外发请求） |
| 条目上下文动作 | `features: ["itemActions"]` + `itemActions` / `runItemAction` | 面向 `contextMenu`/`detail`/`player` 最多返回 16 项动作（`id` 1–128、`label` 1–64、`subtitle` ≤ 140、`confirmText`/`confirm` ≤ 240、15 个白名单图标与最多 64 项 `picker`）；`runItemAction` 返回 `{ ok, active?, message? }`（`message` ≤ 240） |
| 多子源隔离与换源 | `subSources`、`loginUi`（`scopeKey`/`origin`）、`subSourceId`、换源元数据、`settings()` `role: 'line'`、`search()` 多维筛选 | `manifest.json` / `loginUi()` 声明 `subSources` 实现按子源隔离的凭据存储（多子源扩展缺 `subSourceId` 时默认失败关闭）；作品附 `subSourceId` 及 `sourceName`/`subSource`/`siteName`/`latestChapter`/`chapterCount`/`isComplete`；`settings()` 声明 `role: 'line'` 联动发现页线路切换，`search()` 接收 `filter`/`field`/`authorId`/`tagId` |

```js
// 多子源隔离、账号收藏夹/同步/条目动作与发现线路联动示例（全中立 example.com）
export const accountAndSubSourceExample = {
  settings: async () => ({
    items: [{key: 'line', title: '发现线路', type: 'radio', role: 'line', defaultValue: 'alpha', options: {alpha: '书源甲', beta: '书源乙'}}],
  }),
  loginUi: async () => ({
    scopeKey: 'site', defaultSubSource: 'alpha',
    subSources: [
      {id: 'alpha', label: '书源甲', origin: 'https://alpha.example.com', fields: [{key: 'token', label: '令牌', type: 'password', secret: true}]},
      {id: 'beta', label: '书源乙', origin: 'https://beta.example.com', fields: [{key: 'token', label: '令牌', type: 'password', secret: true}]},
    ],
  }),
  search: async ({query, filter, field, authorId, tagId}) => ({
    items: [{
      id: 'alpha:b1', title: `星海来信 (${query || field || 'all'})`, url: 'https://alpha.example.com/b/1',
      subSourceId: 'alpha', sourceName: '书源甲', latestChapter: '第 88 章 归途', chapterCount: 88, isComplete: false,
      metadata: {subSourceId: 'alpha', latestChapter: '第 88 章 归途', chapterCount: 88, filter, authorId, tagId},
    }],
    nextPage: null,
  }),
  accountCollections: async ({subSourceId}) => ({
    canCreate: true,
    collections: [{id: `${subSourceId}:fav`, title: '我的收藏', kind: 'favorite', count: 6, writable: true, containsItem: false}],
  }),
  mutateCollection: async ({action, collectionId, title, subSourceId}) => ({
    ok: true, collectionId: collectionId || `${subSourceId}:col-1`, message: `${action}:${title || collectionId}`,
  }),
  syncAccountState: async ({event, itemId, active, progress, subSourceId}) => ({
    ok: true, synced: true, message: `${subSourceId}:${event}:${itemId}:${active ?? progress ?? ''}`,
  }),
  itemActions: async ({placement}) => ({
    actions: [{
      id: 'move-folder', label: '移动到分组', subtitle: placement, icon: 'folder', confirmText: '确认修改分组？',
      picker: {title: '选择目标分组', multiSelect: true, options: [{id: 'g1', label: '精选', selected: true}, {id: 'g2', label: '待读'}]},
    }],
  }),
  runItemAction: async ({actionId, selectedOptionIds = []}) => ({ok: true, active: true, message: `${actionId}:${selectedOptionIds.join(',')}`}),
};
```

### 现有脚本与自定义流协议 → Orbis `host.*` 速查映射

将现有 Python/JS 目录脚本、自定义 HTTP 客户端或本地流媒体适配器移植为 Android/iOS 通用 Orbis 0.1 插件时，直接将各模块映射到下方原生能力即可（无需引入 Node/浏览器全局 API 或外部第三方依赖）：

| 原有脚本 / 协议模式 | Orbis 0.1 原生能力映射 | 迁移要点与约束 |
| --- | --- | --- |
| HTTP 客户端（`requests` / `fetch` / `axios`） | `host.http.request(...)` | 二进制 `Range` 媒体流可直写 `responseCacheKey`；若需自定义 HTTP 方法/协议头、`followRedirects: false`、`cookieMode: 'manual'` 或局域网/明文 HTTP，请在 `manifest.description` 提示用户在 Orbis 扩展详情开启 **单插件信任 / 宽松网络模式**（Orbis `v0.1.2+`） |
| 本地 HTTP 流代理 / `Range` 改写器 / 字节偏移流适配器 | `VideoSource.proxy: { path, params }` + 导出 `async proxy(input, host)` | **切勿**在 JS 中尝试开启本地 TCP 监听或自启 HTTP 服务；改用 `host.cache.{readSlice,writeSlice,copySlice,compose}`（16 MiB 纯内存易失 LRU 缓存）返回零拷贝 `bodyCacheKey` + `releaseAfterSend: true` |
| 密码学 / 压缩 / 分段流变换 | `host.crypto.*`（`md5`、`sha1`、`sha256`、`sha512`、`sm3`、`hmac*`、`aesEncrypt`/`aesDecrypt` 可选 `padding: 'none'`、`aesGcm*`、`aesCtr*`、`aesCtrDecryptBatch`、`gzip*`、`zlib*`） | `aesCtrDecryptBatch` 支持 8/16 字节 IV 与任意非 16 字节对齐 `skipBytes` 直接面向 `host.cache` 零拷贝转换；仅对宿主未内置的原语（如椭圆曲线 / P-256）采用纯 JS 实现 |
| 持久状态与会话 | `host.storage.{get,set,remove}` 与 `host.cookies.{get,set,clear}` | `host.storage` 支持按 `ttlMs` 过期（128 键 / 256 KiB）；`host.cookies` 按域名同步读写插件会话 Cookie |
| HTML / XPath / 传统字符集 | `host.html.{select,first,xpath,blocks}` 与 `host.charset.{encodeComponent,encodeForm}` | 静态节点快照（通过 `node.attrs.*` 取属性）与 UTF-8 / GBK / GB18030 / Latin-1 编解码 |
| 移动端并发与速率控制 | `host.sleep(ms)` + 有界 `Promise.all` | 保持移动端友好的小并发度（如 4–6 路在途请求），避免照搬桌面端高并发线程池 |

<a id="ratings"></a>

## 12. 通用多平台评分与口碑插件（`features: ["ratings"]`）

Orbis 提供一套统一的评分与口碑插件契约（`features: ["ratings"]` + `lookupRating(input)`）。开发者可以用同一套接口对接任意评分与评论服务（影视、番剧、书籍、漫画、音乐），用户在 App 中可以同时安装多个独立评分插件：打开作品详情时，宿主会并发调用各评分插件并自动聚合展示各来源的评分卡片、星级分布、榜单排名与短评讨论。

### `lookupRating(input)` 契约与多刻度评分适配

纯评分插件在 `manifest.json` 声明 `"features": ["ratings"]` 后，只需导出 `lookupRating(input)` 与可选 `settings()` 即可通过校验，无需伪造 `search`/`detail`/`chapters`/`resolve`；已有内容连接器也可按需追加 `"ratings"` 成为混合插件。评分支持任意正数刻度 `scale`（默认 `10`，原生兼容 5 分、10 分与 100 分制），宿主按 `score / scale` 统一归一化渲染；未匹配到条目时应规范返回 `null`。

| 方向与字段 | 类型与说明 |
| --- | --- |
| 输入 `title` / `originalTitle` | 必填标题与可选原名，用于精确或别名匹配 |
| 输入 `year` / `season` / `author` | 可选发行年份、季数与作者/导演/演职员，用于区分同名条目 |
| 输入 `mediaType` / `mediaKind` / `externalIds` | 媒体类型（`video` / `novel` / `manga` / `audio`）、细分类别与外部标准编号映射（如 `catalogId`、`isbn`、`isrc`） |
| 输入 `maxReviews` / `settings` | 期望返回短评条数上限，以及用户在插件设置中保存的可选 API Key、偏好语言等配置 |
| 输出 `score` / `scale` / `votes` / `rank` | 评分（`0 <= score <= scale`）、正数刻度（默认 `10`，如 `5` / `10` / `100`）、评价人数与榜单排名（正整数） |
| 输出 `distribution` / `summary` / `tags` | 可选 5 档或 10 档星级分布数组（非负计数或比例）、口碑摘要与标签列表 |
| 输出 `provider` / `providerWorkId` / `url` / `reviews` | 来源名称、外部作品 ID、白名单内详情链接，以及支持嵌套 `replies` 的短评列表 `Review[]` |

### 使用 `rating-provider` 模板快速起步与 `smoke --rating-title` 实测

开箱即用的 [rating-provider](../templates/rating-provider/index.js) 模板完整示范了可选 `settings()`（API Key / 语言 / 刻度偏好）、`externalIds` 优先精确匹配、标题 + 年份 + 作者 + 媒体类型加权打分、`host.storage` TTL 缓存去重、多刻度适配与 `verifyUrl` 规范人工校验（详见 [模板说明](../templates/rating-provider/README.md)）：

```sh
# 1. 创建通用评分插件脚手架
npm run create -- --template rating-provider \
  --id org.example.myratings --name "我的评分库" \
  --origin https://ratings.example.com --out plugins/my-ratings

# 2. 使用 --rating-title / --rating-year / --rating-media 实测评分接口
npm run smoke -- plugins/my-ratings \
  --rating-title="星海来信" --rating-year=2026 --rating-media=video

# 3. 输出 JSON 报告或在本地测试服务上附加 --unrestricted
npm run smoke -- plugins/my-ratings \
  --rating-title="星海来信" --rating-year=2026 --rating-media=video \
  --unrestricted --settings='{"baseUrl":"http://127.0.0.1:8080"}' --json
```

```js
// 最小评分插件核心示例（全中立示例域名，兼容 5 / 10 / 100 分制与 host.storage 缓存）
export default function createPlugin(host) {
  const origin = 'https://ratings.example.com';
  return {
    async settings() {
      return {items: [{key: 'apiKey', title: 'API 密钥（可选）', type: 'secret', secret: true}]};
    },
    async lookupRating({title, year, mediaType, externalIds, maxReviews = 5, settings = {}}) {
      if (!title?.trim()) throw host.error('BAD_INPUT', '缺少作品标题');
      const key = 'rating:' + (await host.crypto.sha256(`${title}|${year || ''}|${mediaType || ''}`, 'hex')).slice(0, 24);
      const cached = await host.storage.get(key);
      if (cached) return JSON.parse(cached);
      const query = `q=${encodeURIComponent(title.trim())}${year ? '&year=' + encodeURIComponent(year) : ''}` +
        `${settings.apiKey ? '&api_key=' + encodeURIComponent(settings.apiKey) : ''}`;
      const res = await host.request({url: `${origin}/v1/search?${query}`, headers: {Accept: 'application/json'}});
      if (res.status === 403) throw host.error('ACCESS_DENIED', '请完成安全校验', {verifyUrl: origin + '/verify'});
      if (res.status === 404) return null;
      if (res.status !== 200) throw host.error('HTTP_ERROR', 'HTTP ' + res.status);
      const hit = JSON.parse(res.body).items?.[0];
      if (!hit) return null;
      const result = {
        provider: '示例评分库', providerWorkId: String(hit.id), url: `${origin}/works/${encodeURIComponent(hit.id)}`,
        score: hit.score, scale: hit.scale ?? 10, votes: hit.votes, rank: hit.rank,
        distribution: hit.distribution, tags: hit.tags,
        reviews: (hit.reviews ?? []).slice(0, maxReviews), // 支持含 replies 的嵌套短评
      };
      await host.storage.set(key, JSON.stringify(result), {ttlMs: 1800_000});
      return result;
    },
  };
}
```

本仓库提供 Orbis 0.1 连接器协议规范、8 种官方模板、离线测试工具、Agent Skill 与公版参考示例。

**使用说明与免责声明**

- 文档与示例中的所有地址与数据均为 `example.com` 占位示例或合成测试数据，不提供、不托管也不内置第三方受版权保护的内容或商业站点连接器。
- 开发者与使用者请仅对接合法公开、公版或已获授权的数据来源，遵守适用法律法规与目标站点服务条款，尊重知识产权与访问限制。
- 第三方自行编写、安装或分发的扩展由对应作者及使用者自行负责，与本开源项目无隶属或背书关系。
