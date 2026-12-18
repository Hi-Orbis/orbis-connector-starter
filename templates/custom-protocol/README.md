# `custom-protocol` — 自定义协议请求客户端与回环流代理模板

本模板展示如何在 Orbis 0.1 中组合使用全部 **7 组通用 `host.*` 底层能力**与**本地回环流代理 `proxy()`**，为获授权的自建服务、自定义协议 API 或自建私有加密流媒体封装一套干净、可复用的客户端（全中立示例域名 `https://api.example.com`，无任何真实商业站点逻辑）。

## 涵盖的 7 组 `host.*` 能力与回环流代理

1. **`host.http.request`（自定义 HTTP 协议栈 + 内存缓存直写）**
   - 同时演示 `GET`（目录/详情/Range 分片）、`HEAD`（流长度探测）、`POST`（加密握手与二进制正文字段）、`PUT`（结构化搜索）；
   - 自定义协议头（`X-Protocol-Version`、`X-Signature`、`X-Session-Token`）；
   - `followRedirects: false` 接管 3xx 重定向并持久化 `setCookies`；
   - `bodyEncoding: 'base64'` / `responseEncoding: 'base64'` 及 **`responseCacheKey` / `responseCacheTtlMs`**（原始响应字节直写 `host.cache`，零 Base64 进出 JS 堆，保留 `content-range`/`content-length`/`accept-ranges` 等元数据）。
2. **`host.cache`（每插件 16 MiB 纯内存易失 LRU 字节缓存，绝不落盘）**
   - 支持 `get`、`readSlice`、`set`、`copySlice`、`writeSlice`、`compose`/`concat`、`has`、`size`、`remove`、`keys`、`clear`，在宿主内存中以零拷贝句柄编排二进制分片。
3. **`host.storage`（带 TTL 的隔离 KV 缓存）**
   - 通过 `host.storage.get/set/remove` 缓存握手拿到的动态令牌（`proto:token`）与线路前缀（`proto:route`），并附带 `ttlMs` 自动过期。
4. **`host.crypto`（标准 RFC / GB 密码学与压缩原语）**
   - **`sm3`**（GB/T 32905-2016）与 `md5`/`sha1`/`sha256`/`sha512` 二进制输入及 `cacheKey` 零拷贝摘要；
   - **`aesCtrEncryptBatch` / `aesCtrDecryptBatch`**（支持 8/16 字节 IV、任意非 16 字节对齐 `skipBytes >= 0` 以及 `cacheKey` → `outputCacheKey` 零拷贝解密）；
   - `hmacSha512` 请求签名、`aesGcmEncrypt`（12 字节 IV + `aad`）加密握手报文、`aesEncrypt`/`aesDecrypt`（支持 `padding: 'pkcs7' | 'none'`）、`gzipDecompress` 解压响应。
5. **`host.cookies`（按域名隔离的 Cookie 助手）**
   - 配合 `cookieMode: 'manual'`，显式调用 `host.cookies.get`、`host.cookies.set` 与 `host.cookies.clear` 编排会话 Cookie。
6. **`host.runtime`（只读运行时元数据）**
   - 读取冻结对象 `host.runtime.{platform, apiVersion, unrestricted, userAgent}` 标注客户端元数据并感知当前网络模式。
7. **`host.sleep`（可取消的有界退避）**
   - 遇到短时间 `429` / `503` 响应时，使用 `host.sleep(ms)`（宿主钳制 `0..10000` ms）进行一次礼貌退避重试；长冷却则规范抛出 `RATE_LIMITED`。
8. **通用本地回环流代理 `proxy(input, host)` 与可见 WebView 验证**
   - `proxy()` 原样承接 `VideoGateway` 透传的 `HEAD` 与随机 `Range` Seek，使用 `responseCacheKey` + `sm3({ cacheKey })` + `aesCtrDecryptBatch(skipBytes)` 原地解密，并返回 `bodyCacheKey` + `releaseAfterSend: true`（发送期间锁定缓存防 LRU 驱逐，发送完成或断连后自动释放）；
   - 遇到 `403` 且服务端返回安全校验路径时，抛出带 `verifyUrl` 的 `host.error('ACCESS_DENIED', ..., { verifyUrl })`，由 Orbis 应用内可见 WebView 交由用户完成验证。

## 快速开始

```sh
# 1. 基于模板创建自己的自定义协议连接器
npm run create -- --template custom-protocol \
  --id org.example.myproto --name "我的协议源" \
  --origin https://api.example.com --out plugins/my-proto

# 2. 本地联调（支持 http://127.0.0.1:8080、PUT、自定义头、base64 与 --proxy-path 探测）
npm run smoke -- plugins/my-proto --query="sea" --unrestricted \
  --settings='{"baseUrl":"http://127.0.0.1:8080"}' \
  --proxy-path="/stream.mp4" --proxy-range="bytes=23-63"
```

> **提示**：由于本模板使用了 `PUT`、`HEAD`、自定义协议头、`followRedirects: false`、`cookieMode: 'manual'` 与二进制收发，在 Orbis App 内需由用户主动开启**单插件信任模式**或**全局关闭网络沙箱**，本地 CLI 实测需附加 `--unrestricted`（或 `--no-sandbox`）。
