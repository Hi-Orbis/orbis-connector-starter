# 接入第一个 Orbis 连接器

先选一条你有权接入的内容，把「搜到 → 打开详情 → 打开一章或一曲」走通。等这条路径成立，再加榜单、筛选、歌词或登录。

1. [六种模板与 10 分钟快速上手](#start)
2. [按需能力矩阵](#features)
3. [网页、JSON、SSR 与 GBK](#data)
4. [多线路、镜像与发现页](#lines)
5. [账号登录与验证](#login)
6. [加密辅助与同步歌词](#lyrics)
7. [测试、真网冒烟与排错](#test)
8. [发布免费订阅源目录](#publish)
9. [既有单文件 JavaScript 扩展格式兼容](#compat)

<a id="start"></a>

## 1. 六种模板与 10 分钟快速上手

想让 AI 起草？在文档站点击「复制 AI 开发提示词」，附上脱敏的列表、详情、目录和正文或播放响应。缺少字段时先补样本，再按第 7 章验证。

需要 Node.js 20 或更新版本。在仓库根目录运行：

```sh
npm run create -- --template novel --id org.example.books \
  --name "我的书库" --origin https://books.example.com --out plugins/my-books
```

这里选 `novel`，可直接配合第 7 节的离线测试。示例域名不提供接口，联网前换成自己的 HTTPS 域名、作者和许可证。保留反向域名格式的 ID、`apiVersion: "0.1"` 和 `entry: "index.js"`。站点 API、封面、字幕和媒体 CDN 都需要声明相应的 origin：`https://img.example.com` 或确有必要时用 `https://*.img.example.com`。通配匹配子域，不覆盖裸域或非默认端口；App 只允许可用的公网 HTTPS 域名。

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
| [video](../templates/video/index.js) | 把一季、一集与线路分开；`resolve` 放 MP4、HLS 或 DASH，字幕独立列出；没有字幕返回 `[]` | 一集内容可切到真实可用线路 |
| [audio](../templates/audio/index.js) | 把专辑、歌单和曲目区分开；`resolve` 给真实授权音频，`durationMs` 用毫秒 | 一首曲能完整播放，或明确标记试听 `trial:true` |

`search({query,page,filter})`、`detail({itemId})`、`chapters({itemId,page})` 是共同入口。列表和目录用 `{items,nextPage}`，从第 1 页开始，末页写 `null`。作品、章、集、曲的 ID 使用来源的稳定标识，不用标题、数组下标或临时播放 URL。目录每页最多 1,000 条，总计最多 10,000 个不同 ID。加了 `browse`、`filters`、`lyrics` 等清单能力时，应实现对应方法；详情 ID 与输入必须一致。完整字段见 [类型契约](../sdk/fanfan.d.ts)。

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
| `account` | 使用宿主默认凭据表单，或按第 5 节提供 `loginUi`、`login`、`profile` / `account` |
| `accountProfile` | `accountProfile()` 只读资料：`signedIn`、`displayName`、`handle`、`avatarUrl`、`tierLabel`、`vipActive`、`vipExpiresAt`、`quotaSummary` |
| `library` | `library({page})` 读取远端收藏，未登录抛 `AUTH_REQUIRED` |
| `bookshelf` | `addToLibrary({itemId})` 加入远端书架 |
| `removeFromLibrary` | `removeFromLibrary({itemId})` 移出远端书架；与读取、加入分别声明 |
| `related` | `related({itemId,relation,page})` 分页列出关联作品，无写入 |
| `recommend` | `recommend({itemId})` 提交一次推荐，不用于读取关联作品 |
| `reviews` | `reviews({itemId,page})` 读取书评；有回复时提供 `threadId`，再传回同一方法 |
| `chapterReviews` | 同一 `reviews` 方法加 `chapterId` 读取章评 |
| `reviewSort` | `reviews` 接受 `sort`：默认省略、最新 `newest`、热门 `popular` |
| `postReview` | `postReview({itemId,content,title,chapterId,threadId,spoiler})` 发帖或回复，按场景省略可选字段 |
| `spoiler` | 读写评论的布尔值 `spoiler`，用于标注剧透 |
| `likeReview` | `likeReview({itemId,reviewId,liked})` 设置目标状态；章评或回复可带 `chapterId`、`threadId` |
| `checkIn` | `checkIn()` 由用户发起签到，不在读取资料时执行 |
| `lyrics` | `lyrics({itemId,chapterId})` 返回歌词和格式 |
| `comments` | `comments({itemId,chapterId,page})` 返回曲评、视频或章节短评 `{items,nextPage}` |
| `danmaku` | `searchDanmaku({query,episode})` 返回 `{animes}`，每项含 `animeId,animeTitle,episodes`；`getDanmaku({episodeId})` 返回例如 `{comments:[{timeMs:1200,text:'海风'}]}` |

书评页返回 `{items,nextPage}`。每条至少有 `id,author,content`，可附 `liked,likeCount,spoiler,sort`。写操作等服务端确认后再返回 `{ok:true}`。下面是联动筛选示例，放在工厂返回的对象里；将选项键而非显示名传给上游，切换分类时忽略已失效的旧选项。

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

在 `resolve` 按 `chapterId` 取流，MP4、HLS 和 DASH 分别用 `video/mp4`、`application/vnd.apple.mpegurl` 和 `application/dash+xml`。过期时间为 Unix 毫秒，未知写 `null`。没有字幕时返回空数组。若提供 `resolveShareUrl`，仅解析授权分享链接并返回同样的视频结构。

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

<a id="login"></a>

## 5. 账号登录与验证桥接（不绕过授权）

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

WebView 在已批准的 HTTPS 范围内捕获指定 Cookie；所有登录页和探测页应在清单中。多个 Cookie 默认都需出现，只有站点协议明确允许任选一个时才加 `requireAnyCookie: true`。Cookie 捕获完成后仍要通过 `profile()` 检查，不能把 WebView 关闭或看到 Cookie 等同于登录成功。不要借连接器收集其他域、过网关验证所用的 Cookie 或用户主账号密码。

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

宿主展示二维码并轮询，无需在脚本里开定时器。`expiresIn` 单位为秒，上限 900，非正值表示已过期。`scanned` 只表示已扫码；等待用户确认，过期则重新发起。跨调用状态可用 `context` 传递，不依赖全局变量。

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

服务端明确要求人工验证时，抛出下列错误交给用户在可见 WebView 完成。只用已批准的同源验证地址，不采信任意跳转参数。普通权限不足用 `ACCESS_DENIED`，没有合法验证页就省略 `verifyUrl`，不要自动破解或循环重试。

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
| `npm run check` | 用离线夹具校验六个官方模板的清单与方法契约 | 改动 SDK 或模板后 |
| `npm test` | 运行仓库中的脱敏离线单元测试（不联网、可重复） | 每次提交前 |
| `npm run smoke -- <插件目录> [--query=词] [--settings='{...}']` | **一键 4 阶段真网冒烟检测**：1) 清单与语法 + VM 沙箱校验；2) `latest` / `search`；3) `detail` + 封面图 HTTP 探测 + `chapters`；4) `read` / `resolve` + 电子书文件、首图或音视频流探测 | 写完或修完真实站点连接器、打包安装前 |
| `npm run pack -- <插件目录> [输出.zip]` | 仅检查清单和 JS 语法并打包根目录的 `manifest.json` 与 `index.js`（不执行脚本） | 确认测试通过、准备导入手机时 |

`smoke` 在无 `fetch`/`URL`/`Buffer`/`process` 的 Node VM 隔离上下文中运行连接器，并强制检查 Orbis 真实的请求头白名单（发送自定义请求头须在 `manifest.features` 中声明 `account`）与域名授权，帮助你在安装到手机前就发现沙箱兼容问题。常用选项还包括 `--item=<id>`、`--chapter=<id>`、`--timeout=15000`、`--skip-media` 与 `--json`。不要用离线或真网宿主执行来源不明的未审查脚本。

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
| `ACCESS_DENIED` | 核实账号权限；仅在来源允许时打开验证页 |
| `CAPTCHA_REQUIRED` | 让用户在来源验证页完成挑战，再由用户重试 |
| `RATE_LIMITED` | 遵守上游等待时间，秒换算成 `retryAfterMs`，不要并发重试 |
| `NETWORK_ERROR` / `TIMEOUT` | 检查网络、HTTPS 证书和上游可达性 |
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

除原生 `.zip` 外，Orbis 沙箱也支持下方脚本头格式及其静态 JSON 数组索引。`fikushon` 对应小说，`manga` 对应漫画，`bangumi` 对应视频。与原生包一样，访问 HTTPS 域名须经用户确认，并受相同的沙箱限制。`@mirrors` 用逗号或空格分隔备用地址；切换时 `this.webSite` 保留主站路径。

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

本仓库仅提供技术互操作规范和公版示例，不托管、镜像或推荐任何未经授权的第三方内容仓库。
