# Changelog · 更新日志

本文件记录 **Orbis Open Connector SDK（`orbis-connector-starter`）** 各版本的新增能力、宿主行为对齐与兼容性说明。所有更新均保持 `apiVersion: "0.1"` 向后兼容。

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
