# 建立第一個 Orbis 連接器

先選一部你有權存取的作品，試著搜尋、查看詳細資料，再開啟一章或播放一首歌。確認流程可用後，再加入排行榜、篩選、歌詞或登入功能。

1. [六種範本與 10 分鐘快速上手](#start)
2. [選用功能對照表](#features)
3. [網頁、JSON、SSR 與 GBK](#data)
4. [多線路、鏡像站與發現頁](#lines)
5. [帳號登入與驗證](#login)
6. [加密輔助與同步歌詞](#lyrics)
7. [測試、實際連線與疑難排解](#test)
8. [發布免費訂閱來源目錄](#publish)
9. [既有單一檔案 JavaScript 擴充套件的相容性](#compat)

<a id="start"></a>

## 1. 六種範本與 10 分鐘快速上手

想讓 AI 起草？在開發手冊點選「複製 AI 開發提示詞」，附上去識別化的清單、詳細資料、目錄和正文或播放回應。缺少欄位時先補樣本，再按第 7 章驗證。

需要 Node.js 20 或更新版本。在儲存庫根目錄執行：

```sh
npm run create -- --template novel --id org.example.books \
  --name "我的書庫" --origin https://books.example.com --out plugins/my-books
```

這裡選 `novel`，可直接配合第 7 節的離線測試。範例網域不提供介面，聯網前換成自己的 HTTPS 網域、作者和許可證。保留反向網域格式的 ID、`apiVersion: "0.1"` 和 `entry: "index.js"`。站點 API、封面、字幕和媒體 CDN 都需要宣告相應的 origin：`https://img.example.com` 或確有必要時用 `https://*.img.example.com`。萬用字元匹配子域，不涵蓋根網域或非預設連接埠；App 只允許可用的公網 HTTPS 網域。

| 時間 | 做什麼 |
| --- | --- |
| 0–2 分鐘 | 按下面的表選範本，產生兩份檔案 |
| 2–6 分鐘 | 用你站點的一筆真實回應替換示範介面、欄位或選擇器 |
| 6–8 分鐘 | 寫入去識別化回應測試資料；測試瀏覽或搜尋、詳細資料、目錄與閱讀或播放 |
| 8–10 分鐘 | 封裝、在 App 匯入並開啟同一筆內容；遇到網路或權限錯誤先看來源檢測 |

| 選這個範本 | 優先改這些地方 | 第一筆可用的結果 |
| --- | --- | --- |
| [novel-html](../templates/novel-html/index.js) | `SITE_CONFIG` 中清單、詳細資料、章節連結和正文的 CSS；先用 UTF-8 GET，站點要求時再改 POST 或位元組編碼 | `read` 按原順序回傳正文段落、插圖 |
| [novel](../templates/novel/index.js) | 將 JSON 的清單、詳細資料、章節欄位和 API 路徑映射到穩定 ID | `read` 回傳 `{kind:'novel',blocks:[{type:'paragraph',text:'一段正文'}]}` |
| [novel-ebook](../templates/novel-ebook/index.js) | 映射書目搜尋、詳細資料頁下載連結、鏡像站和登入網址 | `read` 回傳 `kind: 'ebook'`，由原生閱讀器開啟整本 EPUB 或 TXT |
| [manga](../templates/manga/index.js) | 將每話的圖片和必要的 Referer 按頁序映射；在清單加入 CDN | `read` 回傳 `{kind:'manga',pages:[{url:'https://img.example.com/page-1.jpg'}]}` |
| [video](../templates/video/index.js) | 把一季、一集與線路分開；`resolve` 放 MP4、HLS 或 DASH，字幕獨立列出；沒有字幕回傳 `[]` | 一集內容可切到真實可用線路 |
| [audio](../templates/audio/index.js) | 把專輯、歌單和曲目區分開；`resolve` 給真實授權音訊，`durationMs` 用毫秒 | 一首曲能完整播放，或明確標記試聽 `trial:true` |

`search({query,page,filter})`、`detail({itemId})`、`chapters({itemId,page})` 是共同入口。清單和目錄用 `{items,nextPage}`，從第 1 頁開始，末頁寫 `null`。作品、章、集、曲的 ID 使用來源的穩定標識，不用標題、陣列下標或臨時播放 URL。目錄每頁最多 1,000 條，總計最多 10,000 個不同 ID。加了 `browse`、`filters`、`lyrics` 等清單功能時，應實作對應方法；詳細資料 ID 與輸入必須一致。完整欄位見 [型別契約](../sdk/fanfan.d.ts)。

先跑 `npm run check` 和 `npm test`。改好介面後執行 `npm run smoke -- plugins/my-books --query=sea`，看到 `ALL PASSED (4/4)` 後用 `npm run pack -- plugins/my-books my-books.zip` 產生本機包。回到「我的 → 來源管理 → 安裝外掛程式」匯入，確認網域，再搜尋同一作品。

### 書庫提供整本檔案時，怎麼列目錄？

連載網站的每個項目代表一章，回傳 `kind: 'novel'` 和圖文塊。自建 Calibre-Web 或獲授權的數位典藏庫往往直接提供檔案：此時一項代表一個版本，`mediaType` 仍是 `novel`。用 [novel-ebook](../templates/novel-ebook/index.js) 起步，按實際書庫替換路徑和選擇器：

```sh
npm run create -- --template novel-ebook --id org.example.archive \
  --name "歸檔書庫" --origin https://books.example.com --out plugins/archive-books
```

1. `search` 讀取 JSON 的 `items` 和 `hasMore`，保留書目編號。比如編號 42 對應詳細資料頁 `/book/42`，從 HTML 的 `h1`、`.author` 和 `.description` 提取書名、作者和簡介。
2. `chapters` 讀取 `a.download`，只收同源的 .epub 和 .txt，忽略 PDF、MOBI、AZW3。若同一格式有多個版本，用來源的穩定編號區分。例如 `<a class="download" data-edition="art" href="/files/42.epub">插圖版</a>` 對應 `art:epub`。不要把臨時下載網址用作 ID。
3. `read` 根據版本 ID 重新取得目前的連結，回傳以下 `EbookContent`。宿主負責下載並開啟檔案，指令碼不需要把二進位資料轉成字串。

```js
return {
  kind: 'ebook', format: 'epub',
  resource: {url: 'https://books.example.com/files/42.epub',
    headers: {Referer: 'https://books.example.com/book/42'}},
  filename: '42.epub'
};
```

TXT 使用 `format: 'txt'` 和對應檔案網址。`filename` 可省略；填寫時只給檔名，最多 255 字元，不能含路徑分隔符、控制字元，也不能是 `.` 或 `..`。下載網址和 Referer 都要匹配已授權的 HTTPS 來源。

**鏡像站與登入。** 產生工具只會授權你輸入的網站。請依照[鏡像站設定](#lines)，在清單加入實際的 `mirrors` 和對應的 origins。範本的 `settings()` 提供 `role: 'baseUrl'`：留空時跟隨目前的鏡像站，也可以填入已獲授權的自架網站網域。若需要帳號，請宣告 `account`，讓 `loginUi()` 回傳目前網站的 `webLoginUrl` 和 `captureWebCookies: true`。使用者在畫面上的 WebView 登入後，宿主會在下載同源檔案時沿用登入狀態。請勿在資源的標頭中寫入 Cookie；切換網域後，必要時請重新登入。

**驗收。** `smoke` 預設抽查檔案開頭，`--skip-media` 只檢查回傳契約，不請求檔案。CLI 不繼承手機登入狀態。登入書庫還要在 App 中選中同一版本，確認能實際開啟。

<a id="features"></a>

## 2. 選用功能對照表：manifest.features

開發者宣告並實作什麼功能，Orbis 界面才顯示對應入口。例如只加 `"features": ["reviews"]` 並實作 `reviews`，讀者能看書評，不能發文。不要為點亮按鈕回傳虛假的成功結果。

| 標識 | 實作與可見行為 |
| --- | --- |
| `browse` | `latest({page})` 回傳發現清單 |
| `filters` | `filters({filter})` 回傳選項組；選擇變化後按目前條件重算，`search` 接收篩選值，關鍵字可能為空 |
| `tags` | 作品回傳 `tags` 和標籤名到穩定 ID 的 `tagIds` |
| `authorSearch` | `search({field:'author',authorId,query,page})`；同名作者用作品的穩定 `authorId` 區分 |
| `tagSearch` | `search({field:'tag',tagId,query,page})`；優先用 `tagIds` 對應的 ID |
| `account` | 使用宿主預設憑證表單，或按第 5 節提供 `loginUi`、`login`、`profile` / `account` |
| `accountProfile` | `accountProfile()` 只讀資料：`signedIn`、`displayName`、`handle`、`avatarUrl`、`tierLabel`、`vipActive`、`vipExpiresAt`、`quotaSummary` |
| `library` | `library({page})` 讀取遠端收藏，未登入拋 `AUTH_REQUIRED` |
| `bookshelf` | `addToLibrary({itemId})` 加入遠端書架 |
| `removeFromLibrary` | `removeFromLibrary({itemId})` 移出遠端書架；與讀取、加入分別宣告 |
| `related` | `related({itemId,relation,page})` 分頁列出關聯作品，無寫入 |
| `recommend` | `recommend({itemId})` 提交一次推薦，不用於讀取關聯作品 |
| `reviews` | `reviews({itemId,page})` 讀取書評；有回復時提供 `threadId`，再傳回同一方法 |
| `chapterReviews` | 同一 `reviews` 方法加 `chapterId` 讀取章評 |
| `reviewSort` | `reviews` 接受 `sort`：預設省略、最新 `newest`、熱門 `popular` |
| `postReview` | `postReview({itemId,content,title,chapterId,threadId,spoiler})` 發文或回復，按場景省略可選欄位 |
| `spoiler` | 讀寫評論的布爾值 `spoiler`，用於標注劇透 |
| `likeReview` | `likeReview({itemId,reviewId,liked})` 設定目標狀態；章評或回復可帶 `chapterId`、`threadId` |
| `checkIn` | `checkIn()` 由使用者發起簽到，不在讀取資料時執行 |
| `lyrics` | `lyrics({itemId,chapterId})` 回傳歌詞和格式 |
| `comments` | `comments({itemId,chapterId,page})` 回傳曲評、影片或章節短評 `{items,nextPage}` |
| `danmaku` | `searchDanmaku({query,episode})` 回傳 `{animes}`，每項含 `animeId,animeTitle,episodes`；`getDanmaku({episodeId})` 回傳例如 `{comments:[{timeMs:1200,text:'海風'}]}` |

書評頁回傳 `{items,nextPage}`。每條至少有 `id,author,content`，可附 `liked,likeCount,spoiler,sort`。寫操作等伺服器端確認後再回傳 `{ok:true}`。下面是聯動篩選範例，放在工廠回傳的物件裡；將選項鍵而非顯示名傳給上游，切換分類時忽略已失效的舊選項。

```js
async filters({filter = {}}) {
  const audio = filter.kind?.[0] === 'audio';
  return {items: {
    kind: {title:'類別', max:1, options:{book:'書籍', audio:'錄音'}},
    genre: {title:'分類', options:audio ? {speech:'朗讀'} : {essay:'散文', poem:'詩歌'}}
  }};
},
```

<a id="data"></a>

## 3. 網頁選擇器、JSON/SSR 內嵌狀態與 GBK 編碼實作

用 `await host.request({url, method, headers, body, charset})` 請求，然後檢查 `status`。GET 為預設，寫操作用 POST；`429` 回傳 `RATE_LIMITED`，`401` 回傳 `AUTH_REQUIRED`，`403` 回傳 `ACCESS_DENIED`。站點需使用者驗證時，只在有合法的同源驗證頁時附上 `{verifyUrl}`。連接器裡沒有瀏覽器 DOM、`fetch`、`URL`、Node 或檔案系統。

`host.html.select` 讀取靜態 DOM 快照、`first` 取第一項、`xpath` 取表達式結果；用 `host.html.blocks(html, '#content', {baseUrl,removeSelectors:['.ads']})` 按順序提取正文和合法插圖。它不會執行上游 HTML 中的腳本。GBK、GB18030 等來源可在請求裡指定 `charset`；用 `await host.charset.encodeComponent(query,'gbk')` 或 `encodeForm({q:query},'gbk')` 對網址和表單做位元組編碼。

音訊呼叫 `search`、`latest`、`detail`、`chapters`、`resolve`、`lyrics`、`library` 可以從 `input.settings` 讀取使用者儲存的值；為空時自行使用安全預設值。不同呼叫可在不同 JS 環境執行，不要依賴全域變數快取工作階段。以 [OpenSubsonic](../plugins/subsonic/index.js) 為例，新版 App 儲存自建伺服器的 `serverUrl` 時會請求確認新增的精確 HTTPS origin。舊版如沒有此確認流程，應只用公開示範，或者把自建網域明確加入自己的本機 ZIP 清單再匯入。不要向預設示範伺服器提交自建帳號。

### HTML：先用一筆清單記錄調整 SITE_CONFIG

在 `novel-html` 裡修改以下設定，保留範本其餘欄位。假設清單是 `<article class="book"><a class="title" href="/book/42/">海</a></article>`，用 `.book` 選容器，再在容器裡找 `a.title`。

```js
// 放在 SITE_CONFIG 內，替換同名項
rankings: {key:'rank', title:'榜單', default:'latest', options:{
  latest:{label:'最新', path:'/latest/{page}.html'},
  popular:{label:'熱門', path:'/popular/{page}.html'}
}},
search: {path:'/search?q={query}&page={page}', method:'GET'},
// 如果站點只收 POST，用下一行代替上面的 search：
// search: {path:'/search', method:'POST', form:{keyword:'{query}', page:'{page}'}},
chaptersPerPage: 500,
```

- `listSelectors` 設 `item:'.book', title:'a.title', cover:'img', coverAttrs:['data-src','_src','src']`，先取懶載入網址。保留 `/book/42/` 作 ID 時，`detailSelectors.path` 可寫 `'{id}'`。若只保留 `42`，改為 `'/book/{id}/'` 並同步修改 `catalogPath`。
- 單頁長目錄用 `chaptersPerPage` 切片；無分卷設 `volumeGroup:''`，倒序用 `reverseOrder:true`。若上游已分頁，直接請求對應頁。清單選擇器失效不能當作正常空頁。
- `chapterSelectors.nextSubpageLink` 指向同章下一屏。預設拼接 `7.html → 7_2.html → 7_3.html`，遇到 `8.html` 停止。其他規則要修改 `isSameChapterSubpage`，同時檢查章節身份和頁號。
- `account` 和 `reviewSelectors` 預設是 `null`。按範本注釋設定真實登入頁、暱稱選擇器或書評行欄位，再宣告相應功能。

### JSON 與伺服器渲染的頁面

`novel` 範本能直接讀取 `{"items":[{"id":"b1","title":"海"}],"nextPage":null}`。若同一結構藏在 `<script id="book-state" type="application/json">` 中，在 `json(path)` 檢查完 HTTP 狀態後，用以下片段替換原來的 JSON 解析。只解析資料，不執行腳本。

```html
<script id="book-state" type="application/json">{"items":[{"id":"b1","title":"海"}],"nextPage":null}</script>
```

```js
let raw = response.body;
if (raw.trimStart().startsWith('<')) {
  const node = await host.html.first(raw, 'script#book-state[type="application/json"]');
  if (!node) throw host.error('PARSE_ERROR', '找不到作品資料');
  raw = node.text;
}
try { return JSON.parse(raw); }
catch { throw host.error('PARSE_ERROR', '作品資料不是有效 JSON'); }
```

### 中文搜尋亂碼：分別處理請求參數和回應位元組

```js
const charset = 'gb18030'; // 站點使用 GBK 時換成 'gbk'
const base = 'https://books.example.com/search';
const q = await host.charset.encodeComponent('海 風', charset);
const result = await host.request({url:base + '?q=' + q, charset});
// POST 介面改用表單；不要再次 encodeURIComponent
const body = await host.charset.encodeForm({q:'海 風', page:'1'}, charset);
const submitted = await host.request({url:base, method:'POST', charset, body,
  headers:{'Content-Type':'application/x-www-form-urlencoded'}});
```

<a id="lines"></a>

## 4. 多線路、備用鏡像站與「發現頁」切換網域

鏡像站解決同一服務換網域，線路解決同一集有多個播放版本。先把以下欄位合併進清單：

```json
{
  "baseUrl": "https://catalog.example.com/api/v1",
  "mirrors": [{"label":"備用站","url":"https://mirror.example.org"}],
  "permissions": {"network":{"origins":["https://catalog.example.com","https://mirror.example.org","https://media.example.com"]}}
}
```

在「發現」選擇備用站後，`input.activeOrigin` 為 `https://mirror.example.org`，`input.baseUrl` 為 `https://mirror.example.org/api/v1`。請求用 `input.baseUrl + '/items'`，不要寫死主站。鏡像站也可寫成 HTTPS 字串。獨立 CDN 不跟著改，舊站憑證不轉發；自訂新網域需使用者另行確認。

若由連接器切換，`settings()` 回傳單選或文字項，`role` 取 `line`、`mirror`、`domain` 或 `baseUrl`。例如下例從 `input.settings?.line` 取 `main` 或 `backup`，再映射到已授權網址：

```js
async settings() {
  return {items:[{key:'line', title:'線路', type:'radio', role:'line',
    defaultValue:'main', options:{main:'主線', backup:'備用'}}]};
},
```

影片或音訊目錄中，同一集兩條線路共用季、集號和版本，但有各自穩定的 `id`。音軌還可附 `artist`、`album`、`isrc`。

```js
const episode = {title:'第三集', seasonId:'s1', seasonTitle:'第一季', seasonNumber:1,
  episodeNumber:3, editionId:'full', airDate:'2026-01-01', synopsis:'沿岸旅行',
  stillUrl:'https://media.example.com/3.jpg', durationMs:1200000};
return {items:[
  {...episode, id:'s1e3-a', lineId:'a', lineTitle:'主線'},
  {...episode, id:'s1e3-b', lineId:'b', lineTitle:'備用'}
], nextPage:null};
```

在 `resolve` 按 `chapterId` 取流，MP4、HLS 和 DASH 分別用 `video/mp4`、`application/vnd.apple.mpegurl` 和 `application/dash+xml`。過期時間為 Unix 毫秒，未知寫 `null`。沒有字幕時回傳空陣列。若提供 `resolveShareUrl`，僅解析授權分享連結並回傳同樣的影片結構。

```js
return {kind:'video', sources:[{id:'hd', label:'高清', expiresAt:null,
  url:'https://media.example.com/3.mpd', mimeType:'application/dash+xml'}],
  subtitles:[{label:'中文', language:'zh', mimeType:'text/vtt', url:'https://media.example.com/3.vtt'}]};
```

作品和章節還可帶 `credits.cast` / `credits.crew`（或直接用 `cast` / `crew`）、`rating` / `ratingInfo`、`reviews` / `embeddedReviews`、`wordCount`、`externalIds`、`trailer` / `trailerUrl` 和 `subtitles`。片頭片尾用 `markers:{introStartMs:0,introEndMs:3000,creditsStartMs:1180000,creditsEndMs:1200000}`，也可將四個欄位平鋪。所有資源都要核對 HTTPS 權限。

音訊只有授權試聽片段時明確標注；只有目錄時用 `sources:[]`、`previewOnly:true` 和搜尋提示，不把試聽偽裝成完整曲目。

```js
return {kind:'audio', previewOnly:true, fallbackQuery:'海風 林',
  sources:[{id:'clip', label:'試聽', trial:true, expiresAt:null,
    url:'https://media.example.com/clip.mp3', mimeType:'audio/mpeg'}]};
```

<a id="login"></a>

## 5. 帳號登入與驗證橋接（不繞過授權）

### WebView Cookie：讓使用者在官網完成登入

在清單加 `account` 並宣告 `https://music.example.com`。先在工廠內定義 `checkProfile`。範例服務只有工作階段有效時才回傳 `{"authenticated":true,"name":"讀者"}`；按你的介面調整判斷。

```js
async function checkProfile(headers = {}) {
  const r = await host.request({url:'https://music.example.com/api/me', headers});
  if (r.status === 401) return {loggedIn:false};
  if (r.status !== 200) throw host.error('HTTP_ERROR', '無法核對帳號');
  let user;
  try { user = JSON.parse(r.body); }
  catch { throw host.error('PARSE_ERROR', '帳號回應無效'); }
  return user?.authenticated === true ? {loggedIn:true, nickname:user.name} : {loggedIn:false};
}
```

把以下方法加入工廠回傳物件。`profile` 使用宿主儲存的同源工作階段。

```js
async loginUi() {
  const origin = 'https://music.example.com';
  return {
    webLoginUrl: origin + '/login',
    webLoginDesktopUrl: origin + '/login/desktop',
    captureWebCookies: true,
    requiredCookies: ['session'],
    cookieProbeUrls: [origin + '/'],
    fields: [{key: 'cookie', label: '工作階段 Cookie', type: 'password', secret: true}],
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

WebView 在已批准的 HTTPS 範圍內捕獲指定 Cookie；所有登入頁和探測頁應在清單中。多個 Cookie 預設都需出現，只有站點協定明確允許任選一個時才加 `requireAnyCookie: true`。Cookie 捕獲完成後仍要通過 `profile()` 檢查，不能把 WebView 關閉或看到 Cookie 等同於登入成功。不要借連接器收集其他域、過閘道驗證所用的 Cookie 或使用者主帳號密碼。

### 原生 QR 碼登入：發起、等待、確認

宣告 `account`。下面的範例工廠輔助函式假設你管理的服務在 `POST /qr/start` 回傳 `{id,text,ttl}`，`GET /qr/status?id=…` 回傳 `{status}`，僅確認時附工作階段 `token`。把 `...qrMethods(host)` 合併到原有工廠的回傳物件中，保留搜尋、詳細資料等方法。登入網域要列入清單。

```js
function qrMethods(host) {
  const origin = 'https://catalog.example.com';
  async function request(path, method = 'GET') {
    const r = await host.request({url:origin + path, method});
    if (r.status === 429) throw host.error('RATE_LIMITED', '請稍後重試');
    if (r.status !== 200) throw host.error('HTTP_ERROR', '掃描 QR 碼服務暫不可用');
    try { return JSON.parse(r.body); }
    catch { throw host.error('PARSE_ERROR', '掃描 QR 碼回應無效'); }
  }
  return {
    async loginUi() { return {qrLogin:true}; },
    async qrLoginStart() {
      const r = await request('/qr/start', 'POST');
      if (!r.id || !r.text) throw host.error('PARSE_ERROR', '二維碼資訊不完整');
      return {qrId:String(r.id), qrText:r.text, expiresIn:r.ttl ?? 180};
    },
    async qrLoginPoll({qrId}) {
      if (!qrId) return {status:'expired'};
      const r = await request('/qr/status?id=' + encodeURIComponent(qrId));
      if (['pending','scanned','expired','error'].includes(r.status)) return {status:r.status};
      if (r.status === 'confirmed' && typeof r.token === 'string' && r.token.trim()) {
        return {status:'confirmed', origin, token:r.token};
      }
      return {status:'error', message:'未收到有效授權'};
    }
  };
}
```

宿主展示二維碼並輪詢，無需在腳本裡開計時器。`expiresIn` 單位為秒，上限 900，非正值表示已過期。`scanned` 只表示已掃描 QR 碼；等待使用者確認，過期則重新發起。跨呼叫狀態可用 `context` 傳遞，不依賴全域變數。

### 表單、圖片驗證碼與受限驗證頁

表單登入用下列 `loginUi` 替代上面的入口。`login(values)` 將使用者填寫的欄位按站點協定提交到同源登入介面，伺服器端確認後回傳 `{success:true,session:{token}}`，拒絕則回傳 `{success:false}`。獨立的憑證設定用 `{key:'access',title:'存取憑證',type:'secret'}`，不設預設值。

```js
async loginUi() {
  return {fields:[
    {key:'user', label:'帳號', type:'text'},
    {key:'password', label:'密碼', type:'password', secret:true},
    {key:'code', label:'驗證碼', type:'captcha', imageUrl:'https://catalog.example.com/captcha'}
  ]};
},
```

伺服器端明確要求人工驗證時，拋出下列錯誤交給使用者在可見 WebView 完成。只用已批准的同源驗證網址，不採信任意跳轉參數。普通權限不足用 `ACCESS_DENIED`，沒有合法驗證頁就省略 `verifyUrl`，不要自動破解或迴圈重試。

```js
throw host.error('CAPTCHA_REQUIRED', '請在官網完成驗證',
  {verifyUrl:'https://catalog.example.com/verify'});
```

<a id="lyrics"></a>

## 6. 加密輔助與同步歌詞

### OAuth 2.0 PKCE：產生 S256 challenge

當你管理的授權服務要求 PKCE 時，用安全隨機位元組產生 verifier；用同一次授權工作階段儲存 verifier 和 state，回呼時先核對 state，再拿原 verifier 和 code 換 token。

```js
const randomHex = size => Array.from(new Uint8Array(host.random(size)),
  byte => byte.toString(16).padStart(2, '0')).join('');
const verifier = randomHex(32);
const state = randomHex(16);
const challenge = await host.crypto.sha256(verifier, 'base64url');
// 授權請求傳 code_challenge=challenge、code_challenge_method=S256 和 state。
```

此段只計算 PKCE 參數。使用服務允許的瀏覽器方式、登記的回呼 URI 和你控制的授權實作完成後續步驟；通用連接器 API 不自動接管 OAuth 回呼或儲存 verifier。不要把客戶端金鑰封裝到 JS，也不要繞過服務對嵌入式 WebView 登入的限制。

### 使用 host.crypto

方法均為非同步，文字預設以 UTF-8 編碼。摘要預設回傳小寫十六進制；需要時可選 `'base64'` 或無填充的 `'base64url'`。

| 方法 | 用法 |
| --- | --- |
| `await host.crypto.md5(text)`、`await host.crypto.sha1(text)` | 只用於與既有協定相容；例如 Subsonic 的 `md5(password + salt)` |
| `await host.crypto.sha256(text, encoding?)`、`await host.crypto.hmacSha256(key, text, encoding?)` | SHA-256 摘要或共享金鑰簽名 |
| `await host.crypto.base64Encode(text)`、`await host.crypto.base64Decode(data)` | 在 UTF-8 文字與 Base64 之間轉換 |
| `await host.crypto.aesEncrypt(input)`、`await host.crypto.aesDecrypt(input)` | AES-128/192/256，CBC/ECB 與 PKCS#7；CBC 需要 16 位元組 IV。明確宣告金鑰、IV、資料的編碼 |
| `await host.crypto.rsaModPow({messageHex,exponentHex,modulusHex,padHexLength})` | 僅用於上游指定的舊協定；是模冪運算，不含 RSA 填充 |
| `await host.crypto.zlibInflate(data)` | 解開 Base64 包裝的 zlib 或 raw deflate，得到 UTF-8 |
| `await host.crypto.krcDecode(data)` | 解開 Base64 包裝的 KRC（包括可選 `krc1` 前置字串），得到時軸文字 |

例：伺服器端要求以 Base64 傳輸 AES-CBC 密文，雙方約定用十六進制傳入 16 位元組隨機 IV：

```js
const params = {mode: 'cbc', key, keyEncoding: 'hex', iv, ivEncoding: 'hex'};
const cipher = await host.crypto.aesEncrypt({...params, data: text, outputEncoding: 'base64'});
const clear = await host.crypto.aesDecrypt({...params, data: cipher, dataEncoding: 'base64'});
```

輸入和解壓大小由宿主限制，參數錯誤回傳 `BAD_INPUT`。密碼、鹽之外的私密材料、Cookie、簽名過的臨時網址和 Token 不要寫進記錄、測試資料或包。

### 回傳同步歌詞、翻譯和注音

在清單加 `lyrics`，用曲目 ID 尋找原始歌詞，回傳真實格式。時間對齊的譯文和羅馬字可以用 LRC 的行級時間軸：

```js
async lyrics({chapterId}) {
  const lyric = await authorizedLyricsFor(chapterId);
  return {
    format: 'yrc', text: lyric.original,
    translation: '[00:05.00]海風',
    romaji: '[00:05.00]umikaze',
  };
}
```

| `format` | 時間軸範例 |
| --- | --- |
| `lrc` | `[00:05.00]海風`；可用行內時間戳表示逐詞 |
| `yrc` | `[5000,1000](5000,500,0)海(5500,500,0)風`；詞的開始時間為絕對毫秒 |
| `krc` | `[5000,1000]<0,500,0>海<500,500,0>風`；詞的開始時間相對行首。壓縮資料先用 `krcDecode` |
| `qrc` | `[5000,1000]海(5000,500)風(5500,500)`；詞的開始時間為絕對毫秒 |
| `ttml` | `<p begin="00:00:05.000" end="00:00:06.000">海風</p>`；傳完整 TTML 文字 |
| `vtt` | `WEBVTT` 檔案開頭，提示段如 `00:00:05.000 --> 00:00:06.000` |
| `srt` | 序號、`00:00:05,000 --> 00:00:06,000`、歌詞行，提示段之間空一行 |

沒有時間戳時加 `plainText`；只有上游明確表明是純音樂才設 `instrumental:true`。暫無歌詞與純音樂是不同狀態。

<a id="test"></a>

## 7. 離線測試、實際連線與疑難排解

先用一組去識別化資料驗證你**產生的**入口。這段程式碼可放進 `test/my-books.test.mjs`；其中網址、回傳欄位和後續斷言應改成你的介面。範例以 JSON 小說為例。

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import createPlugin from '../plugins/my-books/index.js';
import {createTestHost} from '../sdk/host-helpers.mjs';
import {validateManifest, validateMethods, validateResult} from '../sdk/validate.mjs';

test('搜尋回傳預期作品', async () => {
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
npm run smoke -- plugins/my-books --query="關鍵字"
npm run pack -- plugins/my-books my-books.zip
```

四條開發驗證命令的分工：

| 命令 | 做什麼 | 什麼時候跑 |
| --- | --- | --- |
| `npm run check` | 用離線測試資料驗證六個官方範本的清單與方法契約 | 改動 SDK 或範本後 |
| `npm test` | 執行儲存庫中的去識別化離線單元測試（不聯網、可重復） | 每次提交前 |
| `npm run smoke -- <外掛程式目錄> [--query=詞] [--settings='{...}']` | **一鍵 4 階段實際連線測試**：1) 清單與語法 + VM 沙箱驗證；2) `latest` / `search`；3) `detail` + 封面圖 HTTP 探測 + `chapters`；4) `read` / `resolve` + 電子書檔案、首圖或影音流探測 | 寫完或修完真實站點連接器、封裝安裝前 |
| `npm run pack -- <外掛程式目錄> [輸出.zip]` | 僅檢查清單和 JS 語法並封裝根目錄的 `manifest.json` 與 `index.js`（不執行腳本） | 確認測試通過、準備匯入手機時 |

`smoke` 在無 `fetch`/`URL`/`Buffer`/`process` 的 Node VM 隔離上下文中執行連接器，並強制檢查 Orbis 真實的請求頭白名單（發送自訂請求頭須在 `manifest.features` 中宣告 `account`）與網域授權，幫助你在安裝到手機前就發現沙箱相容問題。常用選項還包括 `--item=<id>`、`--chapter=<id>`、`--timeout=15000`、`--skip-media` 與 `--json`。不要用離線或實際連線宿主執行來源不明的未審查腳本。

| 場景 | Orbis 中如何安裝 |
| --- | --- |
| 先試自己的修改 | 「我的 → 來源管理 → 安裝外掛程式」選擇本機 ZIP |
| 同事只需一個包 | 在支援直鏈匯入的新版，從來源管理粘貼單個 HTTPS ZIP URL，預覽並確認清單 |
| 想散布多個連接器和更新 | 「我的 → 來源管理 → 訂閱來源目錄 → 右上角「儲存庫」」粘貼真實的 HTTPS `index.json`；重新整理、選中連接器，再確認安裝 |

`smoke` 使用清單的預設 `baseUrl`（含路徑）和 `activeOrigin`，不會讀取手機上的鏡像站選擇。只有搜尋的連接器必須帶 `--query`。若第 3 或 4 階段失敗，先用 `--skip-media` 區分欄位錯誤和資源問題，再恢復資源探測。Node VM 只近似模擬應用環境，不是執行不可信程式碼的安全邊界。命令列、報告與歷史記錄可能包含參數或簽名網址，不要傳真實憑證或公開原始輸出。

| 錯誤碼 | 先檢查什麼 |
| --- | --- |
| `PERMISSION_DENIED` | 對照清單檢查站點、重新導向、CDN、連接埠和請求頭；新增網域重新確認 |
| `OUTPUT_INVALID` | 對照型別檢查詳細資料 ID、分頁、非空正文、資源 MIME 和過期時間 |
| `PARSE_ERROR` | 用去識別化回應核對編碼、欄位和選擇器，排除實際回傳登入頁 |
| `AUTH_REQUIRED` | 工作階段缺失或失效，重新登入並呼叫 `profile` |
| `ACCESS_DENIED` | 覈實帳號權限；僅在來源允許時開啟驗證頁 |
| `CAPTCHA_REQUIRED` | 讓使用者在來源驗證頁完成挑戰，再由使用者重試 |
| `RATE_LIMITED` | 遵守上游等待時間，秒換算成 `retryAfterMs`，不要併發重試 |
| `NETWORK_ERROR` / `TIMEOUT` | 檢查網路、HTTPS 憑證和上游可達性 |
| `UNSUPPORTED_METHOD` | 核對功能名、匯出的方法和宿主版本 |

在實際手機上檢查匯入、網域授權、搜到內容、開啟正文或開始播放。URL 在測試資料裡能解析，不等於真機可存取上游、解碼音訊、完成登入或安裝。

<a id="publish"></a>

## 8. 發布免費訂閱來源目錄

準備發布前，把連接器放在 `plugins/連接器名/`；更新外掛程式時提升清單版本，然後重新產生根目錄的索引和 ZIP：

```sh
npm run market:build
npm test
npm run market:validate
```

**GitHub Pages。** Fork 此儲存庫，確認預設分支為 `main`，啟用 Actions。進入 Settings → Pages → Build and deployment，將 Source 設為 GitHub Actions。在 Actions 手動執行 **Publish connector subscription**，部署成功後將 Pages 站點網址加上 `/index.json`。之後推送到 `main` 會重新部署。工作流使用 Pages 回傳的站點根 URL，包含項目子路徑；請勿把儲存庫主頁連結當訂閱 URL。

**Cloudflare Pages。** 按 [Pages 建置設定](https://developers.cloudflare.com/pages/configuration/build-configuration/) 連接自己的儲存庫，根目錄留空，建置命令填 `npm run market:build -- --site-dir _site`，輸出目錄填 `_site`，Node 選 20 或更新版。Cloudflare 會把 `CF_PAGES_URL` 提供給建置；要固定自訂網域時設 `MARKET_BASE_URL`。也可選擇 Direct Upload，不接儲存庫：

```sh
npm run market:build -- --base-url https://connectors.example.com --site-dir _site
node market/validate-index.mjs _site/index.json --verify-dist
npm run docs:build -- --site-dir _site
```

將 `_site` 上傳至已綁定的 HTTPS 站點。若使用支援相對下載網址的新版 Orbis，也可直接部署根 `index.json` 和 `dist/` 的現成產物，無需設定 base URL。

**驗證發布。** 在瀏覽器開啟實際的 `index.json`，任選索引中一筆 ZIP 網址確認能下載，再使用 Orbis 訂閱和安裝。索引與 ZIP 必須同批部署：SHA-256 驗證失敗時不要繞過驗證，應重新發布匹配的檔案並重新整理 App 訂閱。任何新增網域都需要使用者確認；只發布自己有權散布的連接器。

<a id="compat"></a>

## 9. 既有單一檔案 JavaScript 擴充套件的相容性

除原生 `.zip` 外，Orbis 沙箱也支援下方腳本頭格式及其靜態 JSON 陣列索引。`fikushon` 對應小說，`manga` 對應漫畫，`bangumi` 對應影片。與原生包一樣，存取 HTTPS 網域須經使用者確認，並受相同的沙箱限制。`@mirrors` 用逗號或空格分隔備用網址；切換時 `this.webSite` 保留主站路徑。

以下 `coast.js` 只有虛構資料，不發網路請求。`latest` / `search` 回傳清單，`detail` 的 `episodes[].urls` 產生目錄，`watch` 為小說回傳 `content`、漫畫回傳圖片 `urls`、影片回傳播放資源。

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
    return {title:'海岸', url, desc:'一則虛構的短篇',
      episodes:[{title:'正文', urls:[{name:'第一章', url:'/books/1/1'}]}]};
  }
  async watch(url) { return {content:['潮水在清晨退去。']}; }
}
export default Coast;
```

相容索引的頂層是陣列，欄位與腳本頭一致，`url` 指向單個腳本。它與第 8 節建置的原生 ZIP 索引分開託管，不要混合兩種結構。

```json
[
  {"package":"org.example.coast","name":"Coast Example","version":"1.0.0",
   "author":"Example","type":"fikushon","url":"https://catalog.example.com/coast.js"}
]
```

本儲存庫僅提供技術互操作規範和公版範例，不託管、鏡像站或推薦任何未經授權的第三方內容儲存庫。
