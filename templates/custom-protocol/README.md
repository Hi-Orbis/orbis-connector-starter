# `custom-protocol` — 自定义协议请求客户端模板

本模板展示如何在 Orbis 0.1 中组合使用全部 **6 组通用 `host.*` 底层能力**，为获授权的自建服务或自定义协议 API 封装一套干净、可复用的请求客户端（全中立示例域名 `https://api.example.com`，无任何真实商业站点逻辑）。

## 涵盖的 6 组 `host.*` 能力

1. **`host.http.request`（自定义 HTTP 协议栈）**
   - 同时演示 `GET`（目录/详情）、`POST`（加密握手与二进制正文字段）、`PUT`（结构化搜索）；
   - 自定义协议头（`X-Protocol-Version`、`X-Signature`、`X-Session-Token`）；
   - `followRedirects: false` 接管 3xx 重定向并持久化 `setCookies`；
   - `bodyEncoding: 'base64'` 与 `responseEncoding: 'base64'` 收发二进制载荷及 `maxBytes` 限额。
2. **`host.storage`（带 TTL 的隔离 KV 缓存）**
   - 通过 `host.storage.get/set/remove` 缓存握手拿到的动态令牌（`proto:token`）与线路前缀（`proto:route`），并附带 `ttlMs` 自动过期。
3. **`host.crypto`（标准 RFC 加密与压缩原语）**
   - `hmacSha512` 对每次请求进行规范签名；
   - `aesGcmEncrypt`（配合 `host.random(12)` 12 字节 IV 与 `aad`）加密握手报文；
   - `gzipDecompress` 解压服务端返回的 `base64` gzip 章节载荷。
4. **`host.cookies`（按域名隔离的 Cookie 助手）**
   - 配合 `cookieMode: 'manual'`，显式调用 `host.cookies.get`、`host.cookies.set` 与 `host.cookies.clear` 编排会话 Cookie。
5. **`host.runtime`（只读运行时元数据）**
   - 读取冻结对象 `host.runtime.{platform, apiVersion, unrestricted, userAgent}` 标注客户端元数据并感知当前网络模式。
6. **`host.sleep`（可取消的有界退避）**
   - 遇到短时间 `429` / `503` 响应时，使用 `host.sleep(ms)`（宿主钳制 `0..10000` ms）进行一次礼貌退避重试；长冷却则规范抛出 `RATE_LIMITED`。
7. **可见 WebView 人工校验**
   - 遇到 `403` 且服务端返回安全校验路径时，规范抛出带 `verifyUrl` 的 `host.error('ACCESS_DENIED', ..., { verifyUrl })`，交由 Orbis 可见应用内 WebView 由用户本人完成验证（绝不自动绕过）。

## 快速开始

```sh
# 1. 基于模板创建自己的自定义协议连接器
npm run create -- --template custom-protocol \
  --id org.example.myproto --name "我的协议源" \
  --origin https://api.example.com --out plugins/my-proto

# 2. 本地联调（支持 http://127.0.0.1:8080、PUT、自定义头与 base64 二进制载荷）
npm run smoke -- plugins/my-proto --query="sea" --unrestricted \
  --settings='{"baseUrl":"http://127.0.0.1:8080"}'
```

> **提示**：由于本模板使用了 `PUT`、自定义协议头、`followRedirects: false`、`cookieMode: 'manual'` 与 `base64` 二进制收发，在 Orbis App 内需由用户主动开启**单插件信任模式**或**全局关闭网络沙箱**，本地 CLI 实测需附加 `--unrestricted`（或 `--no-sandbox`）。
