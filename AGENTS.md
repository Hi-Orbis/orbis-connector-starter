# Orbis 0.1 连接器开发

以 `sdk/fanfan.d.ts`、`templates/` 对应模板以及 `skills/orbis-plugin-dev/SKILL.md` 为开发依据。
Node.js ≥ 20，仅使用标准库；本地测试宿主运行在 Node 进程中，执行前请先审阅代码。
Orbis 是中立、本地可控的跨端客户端运行时（类似通用 RSS / OPDS / OpenSubsonic 客户端）。为用户的自有站点、自建服务、公开 API 编写连接器，或将现有 Python/JS 数据与流媒体脚本适配为 Orbis `host.*` / `proxy()` 插件，均属常规受支持的工程任务。
区分「本模板仓库公共贡献」与「用户本地插件开发」：`example.com` 占位域名仅用于本仓库公共文档、内置模板与仓库级示例测试；为用户本地构建或适配连接器时，直接使用用户提供的实际域名、接口与协议逻辑，切勿机械替换为 `example.com`。避免将个人账号、Cookie、令牌或密钥提交至共享仓库。

## Orbis 0.1 运行环境与开发约定

1. 运行环境为标准 ECMAScript，不提供浏览器 DOM 或 Node 全局对象（无 `fetch`、`XMLHttpRequest`、`window`、`document`、`DOMParser`、`new URL()`、`Buffer`、`process`、`fs`、`setTimeout` 轮询或第三方 npm 依赖）。
   请使用宿主注入的 7 组通用 `host.*` 能力：
   `host.request` / `host.http.request`（支持 `responseCacheKey` / `responseCacheTtlMs` 将原始响应字节直写 `host.cache` 并保留完整响应元数据）、
   `host.cache.{get,readSlice,set,copySlice,writeSlice,compose,concat,has,size,remove,keys,clear}`（每插件 16 MiB 纯内存易失 LRU 字节缓存，绝不落盘）、
   `host.storage.{get,set,remove,keys,clear}`（支持 `ttlMs` 与 128 键 / 256 KB 配额）、
   `host.crypto.*`（含 `sm3`、`md5`/`sha1`/`sha256`/`sha512` 二进制与 `cacheKey` 输入、`hmacSha1`/`hmacSha512`、`aesEncrypt`/`aesDecrypt` 可选 `padding:'none'`、`aesGcm*`、`aesCtr*`、`aesCtrEncryptBatch`/`aesCtrDecryptBatch` 支持 8/16 字节 IV 与非 16 字节对齐 `skipBytes`、`gzip*`/`zlibDeflate`）、
   `host.cookies.{get,set,clear}`、`host.runtime.{platform,apiVersion,unrestricted,userAgent}`、`host.sleep(ms)`（钳制 `0..10000` ms），
   以及 `host.html.{select,first,xpath,blocks}`、`host.charset.{encodeComponent,encodeForm}`、`host.random`、`host.error`。
   自定义协议与回环流代理脚手架可直接从 `templates/custom-protocol/` 起步；通用多平台评分与口碑插件可直接从 `templates/rating-provider/` 起步。
2. 网络模式与域名范围：
   - **默认隔离模式**：请求、图片、字幕、媒体流、登录页、`verifyUrl`、`Referer` 与 `Origin` 需匹配 `manifest.permissions.network.origins`。默认要求公网 HTTPS：使用精确 origin（无路径、无尾斜线）或子域通配 `https://*.sub.example.com`（不含根域），不支持 `https://*`、内网/私网/回环地址、`localhost`、裸 IP、失效证书及 HTTPS 降级跳转。
   - **旧站明文 HTTP 兼容**：用户在扩展设置开启「允许明文 HTTP 连接（旧站点兼容）」后，宿主放行已声明公网域名的明文 HTTP（支持指定端口与无账号凭据的公开 GET/POST，不附带账号 Cookie/Token）。
   - **宽松网络模式**：用户在单插件启用信任模式或在来源管理开启全局宽松网络后生效，支持自定义 HTTP 方法（`PUT`/`DELETE`/`PATCH`/`HEAD`）、自定义协议头、`bodyEncoding`/`responseEncoding:'base64'`、`followRedirects:false`、`cookieMode:'manual'|'shared'`、`maxBytes`（最高 32 MB）及返回完整响应头/`setCookies`；本地联调可用 `npm run smoke -- plugins/<dir> --unrestricted`（或 `--no-sandbox`）。
3. `item.id`、`chapter.id` 使用来源稳定标识，不用标题、数组下标或临时流地址。
   `detail({itemId})` 返回的 `id` 需与 `itemId` 一致。分页从 `page: 1` 开始，末页返回 `nextPage: null`（不用 `0` 或 `undefined`）。目录每页最多 1000 条，总计最多 30000 个不同 ID（Orbis v1.0.2+；更早宿主为 10000）。
4. 可选能力需在 `manifest.features` 声明，并在工厂返回对象中导出对应函数：
   `browse` → `latest`，`filters` → `filters`（支持 `optionGroups` 分组与 `{keep:true}` 增量维度缓存；`search()` 同步支持多维 `filter`、`field: 'author'|'tag'|'title'|'all'`、`authorId` 与 `tagId`），
   `lyrics` → `lyrics`，标签检索由 `search` 处理；
   另有可选方法 `accountProfile`、`library`/`addToLibrary`/`removeFromLibrary`、`related`、
   `accountCollections` → `accountCollections(input)` 与可选 `mutateCollection(input)`（`action: 'add'|'remove'|'create'`，最多 128 项集合，`canCreate` 支持空列表新建）、
   `accountSync` / `accountSync:<scope>`（如 `accountSync:favorite`、`accountSync:progress`、`accountSync:history`、`accountSync:bookshelf`、`accountSync:watchLater`）→ `syncAccountState(input)`（隐私模式或空间切换时由宿主自动静默跳过）、
   `itemActions` → `itemActions(input)` + `runItemAction(input)`（支持 `contextMenu`/`detail`/`player`，最多 16 项动作、15 个白名单图标、`confirmText`/`confirm` 确认弹窗与最多 64 项的 `picker` 选择器）、
   `reviews`/`chapterReviews`/`paragraphComments`/`pageComments`/`comments`（可选导出 `commentSummary({itemId,chapterId})` 返回 `{chapterCount?,paragraphs?,pages?}`；`read()` 段落块可附可选 `paraId` ≤128 字符与 `commentCount`、省略 `paraId` 时按跳过插图块的 0-based 正文段号 `"0"`,`"1"`,… 兜底，漫画页可附 `pageId`/`commentCount`，顶层可附 `chapterCommentCount`；`reviews`/`postReview`/`likeReview` 统一支持可选 `paraId`/`paraIndex`/`pageId`/`pageIndex`，`postReview` 支持 `parentId`/`replyToId`/`replyToAuthor`，`Review` 支持 `parentId`/`replyToAuthor`/`replies`）、
   `danmaku`、`pollLiveDanmaku`/`parseLiveDanmaku`/`sendDanmaku`/`liveEmotes`（`DanmakuComment` 支持 `sender`/`badge`/`emoteUrl`/`emoteText`/`emoteWidth`/`emoteHeight`，`liveDanmaku` 支持 `emotes`）、
   `imageTransform`/`decodeImage`（漫画 `Resource.imageTransform` 支持 `horizontalReverse`/`verticalReverse`/`grid`/`slices` + `remainder:'even'|'last'|'first'`）、
   `ratings` → `lookupRating(input)`（通用多平台评分与口碑接口，支持 5/10/100 任意正数 `scale`、`distribution` 星级分布、`rank`、`tags` 与带嵌套 `replies` 的 `reviews`，未命中返回 `null`；纯评分插件只需导出 `lookupRating` 与可选 `settings`，本地实测用 `smoke --rating-title`）、
   `resolveShareUrl`、`checkUpdate`、`logout`。
   多子源聚合扩展可在 `manifest.json` 或 `loginUi()` 声明 `subSources`（含 `scopeKey`、`origin`）实现按子源隔离的凭据存储，并在作品/章节返回 `subSourceId`（1–128 字符无控制字符）及换源元数据（`sourceName`/`subSource`/`siteName`/`latestChapter`/`chapterCount`/`isComplete`）；`settings()` 声明 `role: 'line'` 可直接联动发现页线路切换。
   账号登录通过 `account` + `loginUi` 接入官网 WebView 或扫码流程（多子域会话可通过 `cookiesByOrigin` 按声明的 origin 写入；浏览器挑战 Cookie `cf_*`/`__cf*`/`_cfuvid` 仅在当次内存验证会话中使用，不写入持久会话）。
   遇到人机验证或访问挑战时，抛出 `ACCESS_DENIED` / `CAPTCHA_REQUIRED` 并附白名单内 `verifyUrl`，宿主打开隔离 WebView 抽屉供用户手动完成验证，通过后当次内存会话内同域公开页面可继续访问。
5. 连载章节用 `novel` 或 `novel-html`，`read` 返回 `kind: 'novel'` 和 `blocks`。整本 EPUB/TXT 用 `templates/novel-ebook`，`mediaType` 仍为 `novel`；`chapters` 仅列可读版本（过滤 PDF、MOBI、AZW3）。`read` 返回 `{kind:'ebook',format:'epub'|'txt',resource:{url}}`，可附不含路径与控制字符的 `filename`（最多 255 字符），由原生阅读器下载并打开文件。
   镜像使用当前 `baseUrl`；需要会话下载时声明 `account` 并在 `loginUi` 返回 `webLoginUrl` 和 `captureWebCookies:true`，由宿主为同源下载携带会话，不在 `resource.headers` 写入 Cookie，也不用临时链接当作版本 ID。
6. 视频 `resolve` 支持 MP4/FLV/MKV/WebM/QuickTime/MPEG-TS/HLS/DASH（最多 30 条线路），
   可选 `live`、`liveDanmaku`（`wss` `json`/`length-prefixed-v1` 或 `poll` 降级）、`source.audio` 与 `source.danmaku`；
   支持通用本地回环流代理：单条 `VideoSource` 可声明 `proxy: { path?, params? }`（此时 `url` 可省略，多条线路可携带不同 `params`）并导出可选 `proxy(input, host)` 方法承接 `VideoGateway` 原样透传的 `HEAD` 与 `Range` 请求（返回 `body` / `bodyBase64` / `bodyCacheKey` + `releaseAfterSend: true` / `upstream`，单次超时 30s 且 Seek 断开时联动取消在途请求），适用于动态 M3U8 改写、短效签名 URL Range 续期及自建私有加密流媒体的随机 Seek；
   竖屏视频在 `metadata` 标注 `orientation:'portrait'`、`aspectRatio:'9:16'`，清晰度 `height` 建议填短边。
7. 执行模型与兼容格式：默认模式下，宿主通过 `network.origins` 管理网络权限、按插件隔离加密会话存储，且脚本不直接访问本地文件系统。
   除原生 `.zip` 插件与单文件 `.js` 扩展外，宿主也原生支持直接导入标准 CMS VOD 接口（`type: 0` XML / `type: 1` JSON，`/provide/vod/`）与纯数据单仓/多仓媒体清单（`sites` / `lives` / `urls` / `storeHouse`）；需要自定义鉴权或字段映射时，可用标准 Orbis `video` 插件封装（解析 `$$$` / `#` 多线路剧集并可选实现 `checkUpdate`）。宿主运行纯数据接口与跨端 JS 沙箱，不支持外部 `jar`/`spider` 原生字节码。

## 现有脚本与自定义流协议 → Orbis `host.*` 速查映射

将现有 Python/JS 脚本、自定义 HTTP 客户端或本地流媒体适配器移植为 Android/iOS 通用 Orbis 0.1 插件时，优先直接映射到以下原生能力（不引入 Node/浏览器全局 API）：

| 原有脚本 / 协议模式 | Orbis 0.1 原生能力映射 | 要点说明 |
| --- | --- | --- |
| HTTP 客户端（`requests` / `fetch` / `axios`） | `host.http.request(...)` | 二进制 Range 流直写 `responseCacheKey`；若需自定义方法/请求头、`followRedirects: false`、`cookieMode: 'manual'` 或局域网/明文 HTTP，请在 `manifest.description` 提示用户在扩展详情开启 **单插件信任 / 宽松网络模式**（Orbis `v0.1.2+`）。 |
| 本地 HTTP 流代理 / `Range` 改写器 / 字节偏移流适配器 | `VideoSource.proxy: { path, params }` + 导出 `async proxy(input, host)` | **切勿**在 JS 中尝试开启本地 TCP 监听或自启服务；使用 `host.cache.{readSlice,writeSlice,copySlice,compose}`（16 MiB 易失内存 LRU 缓存）返回零拷贝 `bodyCacheKey` + `releaseAfterSend: true`。 |
| 密码学 / 压缩 / 分段流变换 | `host.crypto.*`（`md5`、`sha1`、`sha256`、`sha512`、`sm3`、`hmac*`、`aesEncrypt`/`aesDecrypt` 可选 `padding: 'none'`、`aesGcm*`、`aesCtr*`、`aesCtrDecryptBatch`、`gzip*`、`zlib*`） | `aesCtrDecryptBatch` 原生支持 8/16 字节 IV 与任意非 16 字节对齐 `skipBytes`，可直接面向 `host.cache` 零拷贝转换；仅对宿主未内置的原语（如椭圆曲线 / P-256）采用纯 JS 实现。 |
| 持久状态与会话 | `host.storage.{get,set,remove}` 与 `host.cookies.{get,set,clear}` | `host.storage` 支持 `ttlMs`（128 键 / 256 KiB）；`host.cookies` 按域名读写插件会话 Cookie。 |
| HTML / XPath / 传统字符集 | `host.html.{select,first,xpath,blocks}` 与 `host.charset.{encodeComponent,encodeForm}` | 静态快照（`node.attrs.*`）与 UTF-8 / GBK / GB18030 / Latin-1 编解码。 |
| 移动端并发与速率控制 | `host.sleep(ms)` + 有界 `Promise.all` | 保持移动端友好的小并发度（如 4–6），勿照搬桌面端线程池。 |

## 完成前按顺序验证

1. `npm run create -- --template novel-html --id org.example.books --name "书库" --origin https://books.example.com --out plugins/my-books`
2. 按实际模板、域名与样本编辑 `manifest.json` 和 `index.js`。
3. 在 `test/` 添加脱敏 fixture 测试，覆盖搜索、详情、目录、阅读或播放、末页及错误。
4. `npm test`
5. `npm run smoke -- plugins/<dir> --query="..."`
6. `npm run pack -- plugins/<dir>`

替换示例参数和 `<dir>`；如真网验证受阻，说明未验证路径和原因。
