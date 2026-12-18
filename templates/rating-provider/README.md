# `rating-provider` — 通用多平台评分与口碑插件模板

本模板展示如何在 Orbis 0.1 中基于 **`features: ["ratings"]` + `lookupRating(input)`** 对接任意第三方评分与口碑平台（全中立示例域名 `https://ratings.example.com` 与中立示例名 `示例评分库 / Sample Ratings`，无任何真实商业站点名或绕过逻辑）。

## 核心能力一览

1. **纯评分插件契约（零多余目录接口）**
   - 在 `manifest.json` 声明 `"features": ["ratings"]` 后，只需导出 `lookupRating(input)` 与可选 `settings()` 即可通过 `validateMethods` 与 Orbis 宿主校验；也可与 `search`/`detail`/`chapters`/`read`/`resolve` 组合为混合连接器。
2. **多平台并发聚合（全媒体覆盖）**
   - 用户可在 Orbis 中同时安装多个独立评分插件，宿主会按当前作品（影视、番剧、书籍、漫画、音乐）并发调用各插件的 `lookupRating(input)` 并聚合展示各平台评分卡片、星级分布与短评。
3. **可选 `settings()` 配置**
   - 预置可选只读 `apiKey`（`type: 'secret'`）、偏好语言 `language`、刻度换算 `scoreScale`（跟随上游原刻度或换算为 5 / 10 / 100 分制）及可覆写服务地址 `baseUrl`。
4. **精准多信号匹配**
   - 优先通过 `input.externalIds`（如 `catalogId` / `workCode` / `isbn` / `isrc`）精确命中；未命中时结合 `title` / `originalTitle`、`mediaType` / `mediaKind`、`year`、`author` 与 `season` 对候选条目加权打分，未达阈值时规范返回 `null`。
5. **多刻度评分、分布与嵌套短评**
   - 原生支持任意正数 `scale`（默认 `10`，如 `5` / `10` / `100`）、5 档或 10 档 `distribution`、`rank`、`tags` 与带嵌套 `replies` 的 `reviews` 列表。
6. **`host.storage` TTL 缓存与规范人工校验**
   - 通过 `host.crypto.sha256` 生成指纹键并写入 `host.storage`（命中缓存 30 分钟、未命中短缓存 5 分钟），大幅减少重复请求；遇到 `403` 防刷或人机校验时，规范抛出附白名单 `verifyUrl` 的 `ACCESS_DENIED` / `CAPTCHA_REQUIRED`，交由 Orbis 可见 WebView 由用户手动完成验证。

## 快速开始

```sh
# 1. 基于模板创建自己的评分插件
npm run create -- --template rating-provider \
  --id org.example.myratings --name "我的评分库" \
  --origin https://ratings.example.com --out plugins/my-ratings

# 2. 实测评分查询（支持自定义片名/书名、年份与媒体类型）
npm run smoke -- plugins/my-ratings \
  --rating-title="星海来信" --rating-year=2026 --rating-media=video

# 3. 对接本地测试评分服务时可附加 --unrestricted
npm run smoke -- plugins/my-ratings \
  --rating-title="星海来信" --rating-year=2026 --rating-media=video \
  --unrestricted --settings='{"baseUrl":"http://127.0.0.1:8080"}'
```
