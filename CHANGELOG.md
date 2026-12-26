# Changelog · 更新日志

本文件记录 **Orbis Open Connector SDK（`orbis-connector-starter`）** 各版本的新增能力、宿主行为对齐与兼容性说明。所有更新均保持 `apiVersion: "0.1"` 向后兼容。

## [1.4.0] - 2026-12-24

> **对应宿主 / Target Host**：**Orbis App `v1.0.0+`**（`v0.1.3` 及更早宿主可忽略未识别的新增可选字段与能力标签）。**兼容性说明 / Compatibility**：100% 向后兼容既有 `0.1` 插件，无需修改已有连接器。若插件声明 `paragraphComments` / `pageComments` 或导出 `commentSummary()`，建议在插件文档中标注最低宿主版本要求 **Orbis `v1.0.0+`**。

- **阅读器内嵌段评 / 章评 / 漫画页评统一协议（Way 1 高兼容扩展）**：
  - **清单能力标签**：`manifest.features` 新增可选 `"paragraphComments"`（小说段落级评论汇总与段评列表）与 `"pageComments"`（漫画单页级评论汇总与页评列表），与既有 `"chapterReviews"`、`"reviews"`、`"postReview"`、`"likeReview"`、`"spoiler"`、`"reviewSort"` 统一协同；无需另造第二套评论协议。
  - **正文块与漫画页可选内联元数据（零破坏）**：
    - `NovelContent` 新增可选顶层 `chapterCommentCount`；`NovelBlock` 段落块新增可选 `paraId`（不透明字符串，1–128 字符，无 ASCII 控制字符）与内联 `commentCount`。省略 `paraId` 时，宿主自动按**确定性 0-based 纯文本段落序号**（`"0"`、`"1"`、…，自动跳过插图块）兜底，站点特有编号映射完全留在外部连接器内。
    - `MangaContent` 新增可选顶层 `chapterCommentCount`；`MangaPageResource` 新增可选 `pageId`（1–128 字符，省略时按 0-based 页码 `"0"`、`"1"`、… 兜底）与内联 `commentCount`；`Chapter` 新增可选 `commentCount` 与 `commentsWebUrl`。
  - **轻量汇总方法 `commentSummary({ itemId, chapterId })`**：返回 `{ chapterCount?, paragraphs?: Record<string, number>, pages?: Record<string, number>, hotTeaser?: { author?, content, likeCount? } }`，一次轻量请求即可拿到本章总数、热评预览与全部有评论段落/页码的计数（无评论键可省略，单章最多 5,000 条段落键）；若正文已下发内联计数也可省略此方法。
  - **统一复用 `reviews` / `postReview` / `likeReview`**：新增可选作用域字段 `ReaderCommentScope`（`paraId?`、`paraIndex?`、`pageId?`、`pageIndex?`），天然复用楼中楼嵌套 `replies` / `threadId`、点赞、防剧透 `spoiler`、排序 `sort`（书评页传 `newest`/`popular`，阅读器评论抽屉传 `hot`/`latest`，建议同时兼容归一化）与登录/验证恢复机制；`Review` 同步支持可选作用域标注及 `avatar` / `quote` / `timeLabel`，分页结果支持可选 `totalCount`。
- **类型、校验器、离线测试工具与冒烟 CLI 同步升级**：[`sdk/fanfan.d.ts`](sdk/fanfan.d.ts) 与 `sdk/validate.mjs` 新增 `validateCommentSummary()` 及块级/页级边界校验；[`sdk/host-helpers.mjs`](sdk/host-helpers.mjs) 新增 `resolveParagraphIds()`（1:1 复现跳过插图块的 0-based 段落索引兜底）与 `createReaderCommentsTestHarness()`（模拟纯本地/关闭在线评论门控、内联与远端汇总合并及能力校验）；`scripts/smoke.mjs` 新增 `--probe-comments`、`--para-id`、`--para-index`、`--page-index`；Agent Skill（[`skills/orbis-plugin-dev/SKILL.md`](skills/orbis-plugin-dev/SKILL.md)）与 5 语开发手册同步升级。
- **宿主运行行为对齐（Orbis `v1.0.2+` · 2026-12-26）**：
  - **目录上限提升至 30,000 章**：`chapters({ itemId, page })` 累计唯一 ID 上限由 10,000 提升至 **30,000**（仍保持每页 ≤ 1,000；`v1.0.1` 及更早宿主维持 10,000）。
  - **音频试听/片段歌词偏移与多格式自动识别**：`AudioContent.sources` 新增可选毫秒偏移字段 `trialStartMs`、`trialEndMs`、`clipStartMs`、`clipEndMs`、`lyricOffsetMs`（同步补齐类型与校验器校验）；音频歌词运行时支持自动识别 `lrc` / `yrc` / `krc` / `qrc` / `ttml` / `vtt` / `srt`。
  - **小说单换行段落归一与视频实测清晰度对齐**：宿主对 `paragraph` 块内的 `\r\n` 与单 `\n` 自动按段拆分并保持 `paraId`/`commentCount` 序号对齐；视频播放器底栏清晰度标签在首帧解码后以真实分辨率为准并在规格栏标示源标差异。

## [1.3.0] - 2026-12-22

> **对应宿主 / Target Host**：**Orbis App `v0.1.3`**。**兼容性说明 / Compatibility**：100% 向后兼容既有 `0.1` 插件，无需修改已有连接器。若插件使用通用账号收藏夹（`accountCollections` / `mutateCollection`）、账号状态同步（`accountSync` / `accountSync:<scope>` + `syncAccountState`）、条目上下文动作（`itemActions` / `runItemAction`）或多子源凭据隔离（`subSources` / `subSourceId`），建议在插件文档中标注最低宿主版本要求 **Orbis `v0.1.3+`**。

- **通用扩展账号收藏夹、状态同步与条目动作协议**：
  - `accountCollections` & `mutateCollection`：声明 `features: ["accountCollections"]` 并导出 `accountCollections(input)`（最多 128 个集合，`id` ≤ 128 字符无控制字符，`title` ≤ 80、`subtitle` ≤ 160，支持 `kind`、`count`、`writable`、`containsItem` 与根级/条目级 `canCreate`）及可选 `mutateCollection(input)`（`action: 'add' | 'remove' | 'create'`，支持批量 `itemIds`/`trackIds` 与附加元数据）。
  - `accountSync` / `accountSync:<scope>` & `syncAccountState`：支持声明宽泛 `accountSync`（默认同步 `favorite` 与 `progress`）或按细粒度作用域声明 `accountSync:<scope>`（如 `accountSync:favorite`、`accountSync:progress`、`accountSync:history`、`accountSync:bookshelf`、`accountSync:watchLater`），统一由 `syncAccountState(input)` 接收生命周期事件并由宿主在隐私模式或空间切换时自动静默隔离。
  - `itemActions` & `runItemAction`：声明 `features: ["itemActions"]` 并导出 `itemActions(input)`（面向 `contextMenu` / `detail` / `player` 三种入口，最多 16 项动作，15 个白名单图标、`confirmText`/`confirm` 二次确认与最多 64 项的 `picker` 单/多选器）及 `runItemAction(input)`（返回 `{ ok, active?, message? }`，`message` ≤ 240 字符）。
- **多子源声明、凭据隔离与换源元数据约定**：
  - 支持在 `manifest.json` 或 `loginUi()` 中声明 `subSources`（含 `scopeKey`、`origin`、分组与子源级表单字段）及动态 `perSite` / `subSourceSettingKey`，宿主按子源严格隔离凭据存储，并在多子源扩展缺失 `subSourceId` 时默认失败关闭（fail-closed）以防跨账号误写。
  - 作品与章节统一支持 `subSourceId`（顶层或 `metadata` 内，1–128 字符无控制字符）以及换源候选元数据（`sourceName`、`subSource`、`siteName`、`latestChapter`、`chapterCount`、`isComplete`），帮助聚合型多子源扩展在书源/换源列表中清晰展示来源与最新章节。
- **发现页 `role: 'line'` 线路联动与搜索期多维筛选规范**：
  - `settings()` 声明 `role: 'line'`（及 `mirror`、`domain`、`baseUrl`、`route`、`source`、`site`、`provider`、`subSource`）与可选 `optionGroups` 可直接联动发现页顶部线路切换栏，切换后自动刷新 `filters()` 与发现列表。
  - 明确 `search()` 对多维筛选 `filter`（支持空关键词按筛选浏览）、`field`（`'author' | 'tag' | 'title' | 'all'`）、`authorId` 与 `tagId` 的参数契约与离线/冒烟校验支持。
- **类型、校验器、离线测试宿主与真网冒烟同步升级**：[`sdk/fanfan.d.ts`](sdk/fanfan.d.ts) 与 `sdk/validate.mjs` 1:1 对齐 Orbis `v0.1.3` 宿主契约与边界限制；[`sdk/host-helpers.mjs`](sdk/host-helpers.mjs) 新增 `createSubSourceVault()` 与 `createAccountTestHarness()` 模拟隐私拦截、多子源隔离与账号写操作校验；`scripts/smoke.mjs` 新增 `--sub-source`、`--search-filter`、`--search-field`、`--author-id`、`--tag-id`、`--probe-login-ui`、`--probe-account-collections`、`--mutate-collection`、`--sync-event`、`--probe-item-actions`、`--run-item-action`；Agent Skill（[`skills/orbis-plugin-dev/SKILL.md`](skills/orbis-plugin-dev/SKILL.md)）与 5 语开发手册同步升级。

## v1.2.0（2026-12-18 · 对应 Orbis App v0.1.2）

> **兼容性说明 / Compatibility**：100% 向后兼容既有 `0.1` 插件，无需修改已有连接器。若插件使用 `host.cache`、`responseCacheKey`、`host.crypto.sm3`、`aesEncrypt`/`aesDecrypt`（`padding: 'none'`）、`aesCtrEncryptBatch`/`aesCtrDecryptBatch` 或本地回环流代理 `proxy()`，建议在插件文档中标注最低宿主版本要求 **Orbis `v0.1.2+`**。

- **通用本地回环流代理 `proxy()` 与多线路 `VideoSource.proxy`**：`VideoSource` 新增可选 `proxy: { path?, params? }`（可省略直连 `url`，同一 `resolve()` 多线路可各自携带独立 `proxy.params`），配合可选导出的 `proxy(input, host)` 接入宿主 `VideoGateway`。完整支持 `HEAD` 与原始 `Range` 请求（`206` 断点续传与随机 Seek）、M3U8 动态子路径重写与 `upstream: { url, headers }` 上游透传；支持返回 `bodyCacheKey` + `releaseAfterSend: true` 在发送期间防淘汰并写后自动释放；单请求超时 30 秒，拖动进度或断连时即时取消在途上游请求。
- **16 MiB 易失会话内存缓存 `host.cache` 与 `responseCacheKey`**：新增第 7 组宿主能力 `host.cache`（每插件独立 16 MiB 纯内存易失 LRU 缓存，不落盘），提供 12 项切片、拼包与读写原语（`get`、`readSlice`、`set`、`copySlice`、`writeSlice`、`compose`、`concat`、`has`、`size`、`remove`、`keys`、`clear`）。`host.http.request` / `host.request` 新增 `responseCacheKey` 与 `responseCacheTtlMs`（`1,000..3,600,000` ms，默认 `600,000` ms），大块二进制响应直写宿主内存且保留 `status`、`byteLength` / `bodyLength` 与 `headers`（含 `content-range`、`content-length`、`accept-ranges`、`content-type`）。
- **标准密码学补强 `host.crypto`**：新增国密标准哈希 `sm3`（GB/T 32905-2016 / ISO/IEC 10118-3:2018）；全系哈希（`md5`、`sha1`、`sha256`、`sha512`、`sm3`）支持二进制 `inputEncoding`（`'utf8' | 'hex' | 'base64'`）与零拷贝 `{ cacheKey, offset?, length? }`；`aesEncrypt` / `aesDecrypt` 新增 `padding: 'none'`；新增批量流式加解密 `aesCtrEncryptBatch` / `aesCtrDecryptBatch`，支持 8 字节或 16 字节 IV、任意非 16 字节对齐 `skipBytes >= 0` 与 `cacheKey` -> `outputCacheKey` 零拷贝转换。
- **宿主运行行为对齐说明（Orbis `v0.1.2`）**：多源聚合搜索改为流式增量展示；宽松/信任模式单次调用网络请求上限提升至 128 次；单条网络请求的 `timeoutMs` 独立隔离，不再连坐取消同调用中的其他并发请求；开启旧站明文 HTTP 兼容或脱离默认沙箱后，明文 `http://` 智能避开系统明文拦截，而 `https://` 继续走原生 HTTP/2；仅声明 `ratings` 的纯评分插件自动从发现页内容源列表中过滤。
- **Node.js 离线测试与模板升级**：[`sdk/host-helpers.mjs`](sdk/host-helpers.mjs) 与 `sdk/validate.mjs` 1:1 实现上述运行时与校验契约；`scripts/smoke.mjs` 自动探测声明 `proxy` 的线路（`HEAD` + `GET Range` + `releaseAfterSend` 释放校验）并新增 `--proxy-path`、`--proxy-params`、`--proxy-range`；[`templates/custom-protocol`](templates/custom-protocol/index.js) 补充完整流代理示例，Agent Skill（[`skills/orbis-plugin-dev/SKILL.md`](skills/orbis-plugin-dev/SKILL.md)）与 5 语开发手册同步更新。

## v1.1.0（2026-12-14 · 对应 Orbis App v0.1.0 – v0.1.1）

- **整本电子书支持（`EbookContent`）**：`read()` 新增 `kind: 'ebook'`（`format: 'epub' | 'txt'`），新增 [`templates/novel-ebook`](templates/novel-ebook/index.js) 模板（支持 `baseUrl` 镜像与 `captureWebCookies` 会话复用），示范连接器 `org.orbis.connector.gutendex` 同步提供整本 EPUB 版本。
- **6 组通用 `host.*` 原语与非沙箱自定义请求规范**：落地 `host.http`、`host.storage`、`host.crypto`、`host.cookies`、`host.runtime`、`host.sleep`，支持单插件信任模式与宽松网络模式（自定义 HTTP 方法、请求头、二进制载荷、`followRedirects: false`、`cookieMode` 与最大 32 MiB 响应），新增 [`templates/custom-protocol`](templates/custom-protocol/index.js) 模板与第 11 章开发指南。
- **通用多平台评分契约（`ratings`）**：新增 `features: ["ratings"]` 与 `lookupRating(input)` 契约（支持任意正数分制、5/10 档星级分布、嵌套短评与多平台并发聚合）、[`templates/rating-provider`](templates/rating-provider/index.js) 模板及 `smoke --rating-title` 实测支持。
- **Agent Skill、5 语开发手册与免责声明**：新增 [`orbis-plugin-dev`](skills/orbis-plugin-dev/SKILL.md) 标准 Agent Skill 及可下载压缩包，提供简中、繁中、英、日、韩 5 语 README 与 12 章教程，并统一中立使用说明与免责声明。

## v1.0.0（2026-12-14 · 对应 Orbis App v0.1.0）

- **初始发布**：提供 Orbis `0.1` 类型契约（[`sdk/fanfan.d.ts`](sdk/fanfan.d.ts)）、核心连接器模板（`novel`、`novel-html`、`manga`、`video`、`audio`）、离线单测宿主、真网冒烟校验 CLI、自托管订阅目录构建工具及三款公版示范连接器。
