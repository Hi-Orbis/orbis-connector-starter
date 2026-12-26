# 建立第一個 Orbis 連接器

先選一部你有權存取的作品，試著搜尋、查看詳細資料，再開啟一章或播放一首歌。確認流程可用後，再加入排行榜、篩選、歌詞或登入功能。

> **最新更新（SDK v1.4.0 · 對應 Orbis `v1.0.0` 及以上版本）**：100% 向後相容既有 `0.1` 外掛；使用段評/頁評協定的外掛建議標註最低需求 **Orbis `v1.0.0+`**（帳號擴充需 `v0.1.3+`，`host.cache`/`sm3`/`proxy()` 需 `v0.1.2+`），完整紀錄見 [CHANGELOG.md](../CHANGELOG.md)。

- **閱讀器段評 / 章評 / 漫畫頁評統一協定（Way 1）**：`manifest.features` 新增 `paragraphComments` 與 `pageComments`；新增可選 `commentSummary({ itemId, chapterId })` 回傳 `{ chapterCount?, paragraphs?, pages? }`；`read()` 段落塊支援可選 `paraId`（≤ 128 字元，省略時按跳過插圖塊的 0-based 正文段號 `"0"`、`"1"`、… 兜底）與 `commentCount`，漫畫頁支援 `pageId`/`commentCount`，頂層支援 `chapterCommentCount`；既有 `reviews`/`postReview`/`likeReview` 複用同一協定並增加可選 `paraId`/`paraIndex`/`pageId`/`pageIndex`，配套 `resolveParagraphIds()`、`createReaderCommentsTestHarness()` 與 `smoke.mjs --probe-comments`。
- **通用帳號收藏夾、狀態同步與條目動作協定（v1.3.0）**：新增 `accountCollections` / `mutateCollection`、`accountSync` / `accountSync:<scope>` + `syncAccountState` 與 `itemActions` / `runItemAction`（支援 `confirmText`/`confirm`、15 個白名單圖示、最多 64 項 `picker` 與隱私模式靜默攔截）。
- **多子源隔離與發現頁線路聯動（v1.3.0）**：`manifest.json` / `loginUi()` 支援 `subSources`（`scopeKey`/`origin`）嚴格隔離憑證，作品支援 `subSourceId` 及換源中繼資料，`settings()` `role: 'line'` 聯動發現頁線路切換，`search()` 支援 `filter`/`field`/`authorId`/`tagId`。

1. [八種範本與 10 分鐘快速上手](#start)
2. [選用功能對照表](#features)
3. [網頁、JSON、SSR 與 GBK](#data)
4. [多線路、鏡像站與發現頁](#lines)
5. [帳號登入與驗證](#login)
6. [加密輔助與同步歌詞](#lyrics)
7. [測試、實際連線與疑難排解](#test)
8. [發布免費訂閱來源目錄](#publish)
9. [既有單一檔案 JavaScript 擴充套件的相容性](#compat)
10. [標準 CMS VOD 介面（XML/JSON）與純資料媒體清單](#cms-vod)
11. [非沙箱寬鬆模式與自建請求規範指南](#unrestricted)
12. [通用多平台評分與口碑外掛](#ratings)

<a id="start"></a>

## 1. 八種範本與 10 分鐘快速上手

想讓 AI 起草？在開發手冊點選「複製 AI 開發提示詞」，附上去識別化的清單、詳細資料、目錄和正文或播放回應。缺少欄位時先補樣本，再按第 7 章驗證。

需要 Node.js 20 或更新版本。在儲存庫根目錄執行：

```sh
npm run create -- --template novel --id org.example.books \
  --name "我的書庫" --origin https://books.example.com --out plugins/my-books
```

這裡選 `novel`，可直接配合第 7 節的離線測試。範例網域不提供介面，聯網前換成自己的 HTTPS 網域、作者和許可證。保留反向網域格式的 ID、`apiVersion: "0.1"` 和 `entry: "index.js"`。站點 API、封面、字幕和媒體 CDN 都需要宣告相應的 origin：`https://img.example.com` 或確有必要時用 `https://*.img.example.com`。萬用字元匹配子域，不涵蓋根網域或非預設連接埠。預設模式下，宿主僅放行有效公網 HTTPS 網域（不接受私網/回環位址、裸 IP、失效憑證及 HTTPS 降級重新導向）；**舊站明文 HTTP 相容**：使用者在擴充設定開啟「允許明文 HTTP 連線（舊站相容）」後，宿主允許存取已宣告公網網域的明文 HTTP（支援指定連接埠與無帳號憑證的公開 GET/POST 請求，不附帶帳號 Cookie 或 Token）。如需對接本機或區域網路服務，見[第 11 章](#unrestricted)。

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
| [video](../templates/video/index.js) | 把一季、一集與線路分開；`resolve` 支援 MP4、FLV、MKV、WebM、QuickTime、MPEG-TS、HLS 或 DASH，可附直播/即時彈幕與直式影片中繼資料，字幕獨立列出（無字幕回傳 `[]`） | 一集或直播間可切到真實可用線路 |
| [audio](../templates/audio/index.js) | 把專輯、歌單和曲目區分開；`resolve` 給真實授權音訊，`durationMs` 用毫秒 | 一首曲能完整播放，或明確標記試聽 `trial:true` |
| [custom-protocol](../templates/custom-protocol/index.js) | 調整協定交握、簽章、加解密、記憶體快取與回環串流代理路由；本機聯調加 `--unrestricted` | 用 7 組 `host.*` 底層能力與 `proxy()` 跑通自訂協定及隨機 Range Seek 全鏈路 |
| [rating-provider](../templates/rating-provider/index.js) | 宣告 `features: ["ratings"]`，映射外部評分平台檢索、評分刻度、星級分布與短評 | `lookupRating` 回傳多刻度評分、分布與巢狀短評，未命中回傳 `null` |

`search({query,page,filter})`、`detail({itemId})`、`chapters({itemId,page})` 是共同入口。清單和目錄用 `{items,nextPage}`，從第 1 頁開始，末頁寫 `null`。作品、章、集、曲的 ID 使用來源的穩定標識，不用標題、陣列下標或臨時播放 URL。目錄每頁最多 1,000 條，總計最多 30,000 個不同 ID（Orbis `v1.0.2+`；較早宿主為 10,000）。加了 `browse`、`filters`、`lyrics` 等清單功能時，應實作對應方法；詳細資料 ID 與輸入必須一致。完整欄位見 [型別契約](../sdk/fanfan.d.ts)。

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

### 預設隔離模式如何運作

Orbis 在 iOS（JavaScriptCore）與 Android（QuickJS）上執行同一套預設隔離機制，讓常規公開站點連接器開箱即用，同時將網路與工作階段邊界明確到清單設定中：

- **宣告式網域範圍（`network.origins`）**：請求、圖片、字幕、媒體串流與驗證跳轉均需匹配清單宣告的 origin 並通過網域解析校驗。
- **預設公網 HTTPS 與按需寬鬆模式**：預設模式要求公網 HTTPS，不直接存取 `localhost`、`*.local`、`*.lan`、私網位址或裸 IP；如需對接本機服務、個人 NAS 或自訂 HTTP 協定堆疊，可按[第 11 章](#unrestricted)開啟單外掛信任模式或寬鬆網路模式。
- **外掛級獨立憑證儲存（Vault）**：每個外掛的帳號憑證與工作階段按宣告的 origin 隔離儲存；人機驗證產生的暫時 Cookie（`cf_*` / `__cf*` / `_cfuvid`）僅存於當次記憶體工作階段，不持久化保存。
- **純資料執行環境邊界**：指令碼運行在標準 ECMAScript 引擎中，不暴露 `fs` 或本機檔案路徑；連接器專注回傳結構化目錄與資源網址，閱讀與播放由 Orbis 原生介面完成。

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
| `account` | 使用宿主預設憑證表單，或按第 5 節提供 `loginUi`、`login`、`logout`、`profile` / `account` 及原生掃碼 `qrLoginStart` / `qrLoginPoll` |
| `accountProfile` | `accountProfile()` 唯讀富資料卡：`signedIn`、`displayName`、`handle`、`avatarUrl`、`tierLabel`、`vipActive`、`vipExpiresAt`、`quotaSummary` |
| `accountCollections` | `accountCollections(input)` 列出遠端收藏夾/歌單/書單（最多 128 項，含 `canCreate`），可選匯出 `mutateCollection(input)` 執行 `add` / `remove` / `create` |
| `accountSync` / `accountSync:<scope>` | `syncAccountState(input)` 同步收藏、進度或歷史等帳號狀態（寬泛 `accountSync` 預設啟用 `favorite` 與 `progress`，細粒度可用 `accountSync:favorite` / `progress` / `history` / `bookshelf` / `watchLater`），隱私模式自動靜默略過 |
| `itemActions` | `itemActions(input)` + `runItemAction(input)` 提供 `contextMenu` / `detail` / `player` 情境動作（最多 16 項、15 個白名單圖示、確認彈窗與最多 64 項 `picker`） |
| `library` | `library({page})` 讀取遠端個人庫/收藏，未登入拋 `AUTH_REQUIRED` |
| `bookshelf` | `addToLibrary({itemId})` 加入遠端書架/個人庫 |
| `removeFromLibrary` | `removeFromLibrary({itemId})` 移出遠端書架/個人庫；與讀取、加入分別宣告，實現雲端雙向管理 |
| `related` | `related({itemId,relation,page})` 分頁列出關聯作品，無寫入 |
| `recommend` | `recommend({itemId})` 提交一次推薦，不用於讀取關聯作品 |
| `reviews` | `reviews({itemId,page})` 讀取書評；有回復時提供 `threadId`，再傳回同一方法 |
| `chapterReviews` | 同一 `reviews` 方法加 `chapterId` 讀取章評，可配可選 `commentSummary({itemId,chapterId})` 回傳章評總數 |
| `paragraphComments` | 小說段落級段評：`read()` 段落塊可附可選 `paraId`（省略時按跳過插圖塊的 0-based 正文段號 `"0"`,`"1"`,… 兜底）與 `commentCount`，可選匯出 `commentSummary({itemId,chapterId})` 回傳 `{chapterCount?,paragraphs?}`，並由同一 `reviews` / `postReview` / `likeReview` 接收 `paraId`/`paraIndex` |
| `pageComments` | 漫畫單頁級頁評：`read()` 漫畫頁可附可選 `pageId` 與 `commentCount`，可選匯出 `commentSummary({itemId,chapterId})` 回傳 `{chapterCount?,pages?}`，並由同一 `reviews` / `postReview` / `likeReview` 接收 `pageId`/`pageIndex` |
| `reviewSort` | `reviews` 接受 `sort`：預設省略；書評頁傳 `newest`/`popular`，閱讀器評論抽屜傳 `hot`/`latest`（建議同時相容歸一化） |
| `postReview` | `postReview({itemId,content,title,chapterId,threadId,spoiler})` 發文或回復，按場景省略可選欄位 |
| `spoiler` | 讀寫評論的布爾值 `spoiler`，用於標注劇透 |
| `likeReview` | `likeReview({itemId,reviewId,liked})` 設定目標狀態；章評或回復可帶 `chapterId`、`threadId` |
| `checkIn` | `checkIn()` 由使用者發起簽到，不在讀取資料時執行 |
| `lyrics` | `lyrics({itemId,chapterId})` 回傳歌詞和格式 |
| `comments` | `comments({itemId,chapterId,page})` 回傳曲評、影片或章節短評 `{items,nextPage,hasMore}`，支援分頁遞增 |
| `danmaku` | `searchDanmaku({query,episode})` 回傳 `{animes}`，每項含 `animeId,animeTitle,episodes`；`getDanmaku({episodeId})` 回傳例如 `{comments:[{timeMs:1200,text:'海風'}]}`；隨選亦可由 `VideoContent.danmaku` / `source.danmaku` 提供，直播即時彈幕見第 4 節 |
| `ratings` | `lookupRating(input)` 回傳 `RatingLookupResult \| null`（支援 5 / 10 / 100 任意正數刻度、`distribution` 星級分布、`rank`、`tags` 與帶巢狀 `replies` 的短評）；純評分外掛只需匯出 `lookupRating` 與可選 `settings`，詳見[第 12 章](#ratings) |

書評頁回傳 `{items,nextPage}`。每條至少有 `id,author,content`，可附 `liked,likeCount,spoiler,sort`。寫操作等伺服器端確認後再回傳 `{ok:true}`。另有無需單獨在 `features` 宣告的可選擴充方法：`checkUpdate({itemId,url})` 回傳輕量更新摘要 `{update}`；`resolveShareUrl({url,shareUrl})` 解析獲授權的影片分享連結；`pollLiveDanmaku` / `parseLiveDanmaku` 配合直播即時彈幕；`logout()` 執行遠端登出。下面是聯動篩選範例，放在工廠回傳的物件裡；將選項鍵而非顯示名傳給上游，切換分類時忽略已失效的舊選項。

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

在 `resolve` 按 `chapterId` 取流（影片最多 30 條線路，`id` ≤ 1,024 字元，`label` ≤ 100 字元），支援 8 種 MIME：`video/mp4`、`video/x-flv`、`video/x-matroska`、`video/webm`、`video/quicktime`、`video/mp2t`、`application/vnd.apple.mpegurl`（HLS）和 `application/dash+xml`（DASH）。音畫分離流可在單條 `source` 附 `audio`（支援 `initRange`、`indexRange`、`codecs`），也可附單線路 `danmaku` 及 `quality`、`line`、`height`、`bandwidth`、`trial`。過期時間為 Unix 毫秒，未知寫 `null`。沒有字幕時回傳空陣列。若提供 `resolveShareUrl`，僅解析授權分享連結並回傳同樣的影片結構。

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

### 直播、即時彈幕與直式影片

直播內容在章節與播放結果中明確宣告 `live: true`（`Chapter.live`、`VideoContent.live` 或單線路 `source.live`），多畫質/多線路可同時提供 HLS（`application/vnd.apple.mpegurl`）與 FLV（`video/x-flv`）。在影片發現目錄中，可透過 `filters` / `latest` 提供直播頻道，以便用戶端按 `VideoCatalogChannel.live` 規則辨識直播分區。即時彈幕可在 `VideoContent.liveDanmaku`（頂層預設）或 `source.liveDanmaku`（線路級覆寫）設定：優先原生 `mode: 'websocket'`（`wss://` 須命中白名單 origin，支援 `framing: 'json' | 'length-prefixed-v1'`、`initMessages`、`heartbeat` 及 `usePluginParser: true` 配合 `parseLiveDanmaku({frames})` 自訂解包）；無 WebSocket 時可降級為 `mode: 'poll'`，由宿主按 `intervalMs` 呼叫 `pollLiveDanmaku({itemId,chapterId,cursor})`。直式短劇/直式影片在 `Item.metadata` / `Detail.metadata` 中標注 `orientation: 'portrait'` 與 `aspectRatio: '9:16'` 以啟用智慧沉浸劇場流，且直式線路的 `height` 建議填寫**短邊**（例如 720×1280 填 `720`），避免被誤判為超清橫式流。

```js
// 直式作品 metadata：orientation:'portrait', aspectRatio:'9:16'
return {
  kind: 'video', live: true,
  liveDanmaku: {
    mode: 'websocket', url: 'wss://live.example.com/sub', framing: 'length-prefixed-v1',
    initMessages: [{data: '00000010', encoding: 'hex'}],
    heartbeat: {data: 'aGk=', encoding: 'base64', intervalMs: 30000}, usePluginParser: true,
  }, // 降級輪詢時改為 {mode:'poll', intervalMs:4000} 並匯出 pollLiveDanmaku
  sources: [{id: 'live-hd', label: '高清 720P', line: '主線', quality: '720p', height: 720,
    live: true, url: 'https://live.example.com/room.flv', mimeType: 'video/x-flv', expiresAt: null}],
  subtitles: [],
};
```

<a id="login"></a>

## 5. 帳號登入與網頁驗證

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

WebView 在已批准的 HTTPS 範圍內捕獲指定 Cookie；所有登入頁和探測頁應在清單中。需要桌面頁 UA 時可附 `webDesktopUserAgent`（配合 `webLoginDesktopUrl`）。多個 Cookie 預設都需出現，只有站點協定明確允許任選一個時才加 `requireAnyCookie: true`。Cookie 捕獲完成後仍要通過 `profile()` 檢查，不能把 WebView 關閉或看到 Cookie 等同於登入成功；`login()` 回傳的布爾狀態相容 `loggedIn`、`success` 或 `ok`，登出時可實作 `logout()`。若需顯示頭像、等級或到期時間等富資料卡，另宣告 `accountProfile` 並回傳唯讀 `SourceAccountProfile`。工作階段捕獲僅限目前宣告的業務網域，不保存防刷挑戰 Cookie。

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

宿主展示二維碼並輪詢，無需在腳本裡開計時器。`expiresIn` 單位為秒，上限 900，非正值表示已過期。`scanned` 只表示已掃描 QR 碼；等待使用者確認，過期則重新發起。跨呼叫狀態可用 `context` 傳遞，不依賴全域變數。**多子域 Cookie 分發最佳實踐**：若上游的登入中心、主站 API 與直播/媒體介面分屬不同子域（如 `https://api.example.com` 與 `https://live.example.com`），可在 `qrLoginPoll` 確認結果中回傳 `cookiesByOrigin`，按已宣告的各個 origin 明確寫入對應工作階段 Cookie（字串或鍵值物件），避免主域憑證無法在子域生效。註：`cookie`、`cookies`、`cookiesByOrigin` 不接受 `cf_*`、`__cf*`、`_cfuvid` 等防刷挑戰 Cookie，`headers` 不接受 `Host`、`Connection`、`Content-Length`、`Transfer-Encoding`、`Range`、`Accept-Encoding` 或 `Proxy-*` 等由網路層託管的保留標頭。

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

伺服器端要求人工驗證或觸發防刷 / Cloudflare 安全挑戰時，拋出 `ACCESS_DENIED`（或 `CAPTCHA_REQUIRED`）並附上已宣告白名單內的同源 `verifyUrl`：宿主會彈出內建的**隔離 WebView 安全驗證抽屜**，交由使用者手動完成驗證。驗證通過後，本次記憶體工作階段內同域公開頁面請求可複用該隔離 WebView 工作階段續讀；防刷 Cookie 僅存於本次記憶體工作階段，不持久化落盤。普通權限不足且無驗證頁時省略 `verifyUrl`，避免迴圈重試。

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
| `npm run check` | 用離線測試資料驗證八個官方範本的清單與方法契約 | 改動 SDK 或範本後 |
| `npm test` | 執行儲存庫中的去識別化離線單元測試（不聯網、可重復） | 每次提交前 |
| `npm run smoke -- <外掛程式目錄> [--query=詞] [--settings='{...}']` | **一鍵實際連線測試**：1) 清單與語法 + VM 沙箱驗證；2) `latest` / `search`；3) `detail` + 封面圖 HTTP 探測 + `chapters`；4) `read` / `resolve` + 電子書檔案、首圖或影音流探測；宣告 `ratings` 時自動執行 `lookupRating` 階段（純評分外掛 2 階段，混合外掛 5 階段） | 寫完或修完真實站點連接器、封裝安裝前 |
| `npm run pack -- <外掛程式目錄> [輸出.zip]` | 僅檢查清單和 JS 語法並封裝根目錄的 `manifest.json` 與 `index.js`（不執行腳本） | 確認測試通過、準備匯入手機時 |

`smoke` 在無 `fetch`/`URL`/`Buffer`/`process` 的 Node VM 隔離上下文中執行連接器，並強制檢查 Orbis 真實的請求頭白名單（發送自訂請求頭須在 `manifest.features` 中宣告 `account`）與網域授權，幫助你在安裝到手機前就發現沙箱相容問題。常用選項還包括 `--item=<id>`、`--chapter=<id>`、`--rating-title=<標題>`、`--rating-year=<年份>`、`--rating-media=<video|novel|manga|audio>`、`--timeout=15000`、`--skip-media` 與 `--json`；需要測試本機服務或自建 HTTP 協定堆疊時，可加 `--unrestricted`（或 `--no-sandbox`）搭配 `--header` 與 `--cookie`（詳見[第 11 章](#unrestricted)）。不要用離線或實際連線宿主執行來源不明的未審查腳本。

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
| `ACCESS_DENIED` | 核實帳號權限；遇防刷/Cloudflare 挑戰時可附白名單 `verifyUrl`，觸發隔離 WebView 抽屜由使用者手動驗證並在記憶體工作階段續讀；無合法驗證頁時省略 |
| `CAPTCHA_REQUIRED` | 讓使用者在隔離 WebView 驗證抽屜完成來源挑戰，再由使用者重試 |
| `RATE_LIMITED` | 遵守上游等待時間，秒換算成 `retryAfterMs`，不要併發重試 |
| `NETWORK_ERROR` / `TIMEOUT` | 檢查網路、公網 HTTPS 憑證（不接受過期/錯配憑證與 HTTPS 降級重新導向）與上游可達性；舊站明文 HTTP 需在擴充設定開啟相容開關 |
| `SOURCE_ERROR` / `UNSUPPORTED_MEDIA` | 上游介面異常或串流格式不受支援，核對回應內容與 8 種影片 / 12 種音訊 MIME 契約 |
| `PAYMENT_REQUIRED` / `VIP_REQUIRED` | 來源內容需要付費或會員權限，直接回傳對應錯誤提示 |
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

除原生 `.zip` 外，Orbis 沙箱也支援下方腳本頭格式及其靜態 JSON 陣列索引。`fikushon` 對應小說，`manga` 對應漫畫，`bangumi` 對應影片。與原生包一樣，存取網域須經使用者確認，遵循相同的預設公網 HTTPS、使用者可選開啟舊站明文 HTTP 相容與隔離 WebView 驗證抽屜等沙箱規則。`@mirrors` 用逗號或空格分隔備用網址；切換時 `this.webSite` 保留主站路徑。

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

<a id="cms-vod"></a>

## 10. 標準 CMS VOD 介面（XML/JSON）與純資料媒體清單

除了原生 `.zip` 外掛與單一檔案 `.js` 擴充，Orbis 宿主已原生支援直接匯入**標準 CMS VOD 介面**（`type: 0` XML / `type: 1` JSON，通常位於 `/provide/vod/`，支援 `ac=list`、`ac=detail`、`t`、`pg`、`wd`、`ids`）以及**純資料單倉/多倉媒體清單**（頂層含 `sites` / `lives` / `urls` / `storeHouse` 欄位的 JSON）。匯入外部網址時由使用者逐項確認網域權限。

下方展示純資料單倉與多倉清單的最小結構（範例網域無線上服務）：

```json
{
  "sites": [
    {"key": "demo-vod", "name": "自架影音歸檔", "type": 1, "api": "https://vod.example.com/api.php/provide/vod/"}
  ],
  "lives": [
    {"name": "公開頻道表", "type": 0, "url": "https://vod.example.com/live/channels.m3u"}
  ],
  "urls": [
    {"name": "單倉範例", "url": "https://manifest.example.com/single.json"}
  ],
  "storeHouse": [
    {"sourceName": "多倉彙整範例", "sourceUrl": "https://manifest.example.com/multi.json"}
  ]
}
```

### 用標準 Orbis 影片外掛封裝自訂 CMS 介面

如果上游 CMS 增加了自訂鑑權、特殊欄位映射或需要獨立的篩選與追更邏輯，也可以用標準 Orbis `video` 外掛在 JS 沙箱中封裝。下方範例涵蓋 `filters`、`latest`、`search`、`detail`、`chapters`、`resolve`、`checkUpdate`，並按標準 `$$$`（線路分隔）與 `#` / `$`（劇集分隔）解析多線路播放表：

```js
const ORIGIN = 'https://vod.example.com';
const API = ORIGIN + '/api.php/provide/vod/';
const STREAM_ORIGINS = ['https://vod.example.com', 'https://cdn.example.com'];

function parseLines(row) {
  const names = String(row.vod_play_from || 'default').split('$$$');
  const groups = String(row.vod_play_url || '').split('$$$');
  return groups.map((group, gi) => {
    const lineId = `line-${gi + 1}`;
    const lineTitle = (names[gi] || `線路 ${gi + 1}`).trim() || lineId;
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
    if (res.status === 404) throw host.error('NOT_FOUND', '找不到對應項目');
    if (res.status === 429) throw host.error('RATE_LIMITED', '請求過於頻繁');
    if (res.status < 200 || res.status >= 300) throw host.error('HTTP_ERROR', 'HTTP ' + res.status);
    try { return JSON.parse(res.body); } catch { throw host.error('PARSE_ERROR', 'CMS JSON 解析失敗'); }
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
      return {items: {type: {title: '分類', options, default: ''}}};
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
      if (!row) throw host.error('NOT_FOUND', '找不到對應項目');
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
      if (!row) throw host.error('NOT_FOUND', '找不到對應項目');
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
      if (!row) throw host.error('NOT_FOUND', '找不到對應項目');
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
      if (!sources.length) throw host.error('NOT_FOUND', '白名單網域內無可用播放串流');
      return {kind: 'video', sources, subtitles: []};
    },
    async checkUpdate({itemId}) {
      const row = (await getJson(`ac=detail&ids=${encodeURIComponent(itemId)}`)).list?.[0];
      return row?.vod_remarks ? {update: String(row.vod_remarks)} : {};
    },
  };
}
```

### 支援範圍：純資料介面與跨端 JS 執行環境

為保持 Android 與 iOS 行為一致，Orbis 的媒體清單支援範圍如下：

- **純資料介面與 JS 外掛統一執行**：標準 CMS VOD（`type: 0` XML / `type: 1` JSON）、純資料清單與 Orbis JS 外掛共用同一套網路權限與記憶體模型，雙端行為一致。
- **不支援外部 `jar` / `spider` 原生位元組碼**：外部 JVM/DEX 位元組碼無法在 iOS 上跨端執行，宿主會略過此類條目；需要自訂解析邏輯時，可用標準 Orbis JS 外掛實作。
- **外掛化擴充**：所有解析邏輯均以標準外掛或純資料介面按需接入，保持核心播放器精簡與雙端一致。

<a id="unrestricted"></a>

## 11. 非沙箱寬鬆模式與自建請求規範指南

Orbis 提供兩套網路執行模式：**預設隔離模式**（新安裝擴充預設生效，按 `manifest.permissions.network.origins` 限定公網 HTTPS 存取）與**寬鬆網路模式**（在擴充詳情開啟單外掛信任，或在「來源管理」開啟全域寬鬆模式後生效）。公開發行的常規網站連接器建議優先適配預設模式；對接自架服務、區域網路裝置或自訂 HTTP 協定堆疊時，可按需開啟寬鬆模式並使用完整 HTTP 能力。

### 三種執行模式比較：預設沙箱、單外掛信任與全域關閉網路沙箱

| 面向 | 預設沙箱模式（未信任擴充預設） | 單外掛信任模式（擴充詳情單獨開啟） | 全域關閉網路沙箱（來源管理全域開關） |
| --- | --- | --- | --- |
| 生效範圍 | 所有新安裝或未單獨授權的外掛 | 僅目前被使用者明確信任的單一外掛 | 已安裝的全部外掛（僅建議自架/聯調環境） |
| 網域與協定 | 僅允許 `manifest.permissions.network.origins` 內的公網 HTTPS（舊站 HTTP 須單獨開相容且不帶憑證） | 放行合法 `http://` / `https://`（含本機 `127.0.0.1`、區域網路與動態鏡像），仍攔截 `file://`、`javascript:` 與控制字元注入 | 同左，放行動態網域與內網自建服務，仍攔截危險協定與 CRLF 注入 |
| HTTP 方法與請求頭 | 僅 `GET` / `POST`；非公共請求頭需宣告 `account` 且攔截保留頭 | 支援 `GET` / `POST` / `PUT` / `DELETE` / `PATCH` / `HEAD` 與自訂協定頭 | 同左，並開放完整回應頭與 `setCookies` 讀取 |
| 重新導向與 Cookie | 自動跟隨 HTTPS 重新導向；強制 `cookieMode: 'isolated'` 獨立加密罐 | 支援 `followRedirects: false` 接管 3xx，支援 `cookieMode: 'isolated' \| 'manual'` | 額外支援 `cookieMode: 'shared'` 在同工作階段內共用 Cookie |
| 二進位與回應上限 | UTF-8 / 指定字元集文字；標準回應大小上限 | 支援 `bodyEncoding: 'base64'`、`responseEncoding: 'base64'` 及 `maxBytes`（最高 32 MB） | 同左，最高 32 MB 串流上限 |
| 適用場景 | 公開發行、訂閱散布、常規公開網站連接器 | 個人 NAS、區網服務、自建 REST / 二進位協定外掛 | 本機開發聯調、多外掛共用內網閘道工作階段 |

無論處於哪種模式，JS 執行環境都不暴露本機檔案系統（`fs`）介面；站點需要人機驗證時，統一透過帶 `verifyUrl` 的錯誤交由應用內可見 WebView 處理。

### 封裝外掛自建請求用戶端（Custom Request Client）

在非沙箱 / 寬鬆模式下，外掛可透過 `host.http.request(...)`（與 `host.request(...)` 等價）統一封裝一套可重用的自建請求用戶端：自主控制 `method`、自訂協定頭、二進位 `base64` 收發、關閉自動跳轉（`followRedirects: false`）以手動讀取 `3xx` 的 `headers.location` 與 `setCookies`、使用 `cookieMode: 'manual'` 完全自管工作階段 Cookie，並在遇到站點安全驗證時規範拋出帶 `verifyUrl` 的 `CAPTCHA_REQUIRED` / `ACCESS_DENIED`，交由 App 可見 WebView 由使用者本人完成驗證。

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
      if (res.status === 401) throw host.error('AUTH_REQUIRED', '請先登入該服務');
      if (res.status === 403 && res.headers['x-verify-path']) {
        // 交由 App 彈出可見 WebView 讓使用者手動驗證，不自動繞過
        throw host.error('CAPTCHA_REQUIRED', '請在驗證頁完成人工確認', {
          verifyUrl: baseUrl + res.headers['x-verify-path'],
        });
      }
      if (res.status < 200 || res.status >= 300) throw host.error('HTTP_ERROR', 'HTTP ' + res.status);
      return res;
    }
    throw host.error('HTTP_ERROR', '重新導向次數過多');
  };
}
```

### 使用 `--unrestricted` 本機聯調與自動化驗證

`scripts/smoke.mjs` 原生支援以非沙箱寬鬆模式跑完 4 階段冒煙測試，並在文字與 `--json` 報告中明確標註執行模式（`mode: "unrestricted"` vs `"sandbox"`）。開發階段可對接本機 `http://127.0.0.1:8080` 或區網測試服務，並透過 `--header`（可重複）和 `--cookie` 注入聯調協定頭與工作階段。在單元測試中，也可使用 `createTestHost({manifest, unrestricted: true, request})` 與 `validateResult(method, res, manifest, input, {unrestricted: true})` 撰寫離線回歸案例。

```sh
# 非沙箱寬鬆模式聯調（--unrestricted 與 --no-sandbox 等價）
npm run smoke -- ./plugins/my-plugin --query="sea" --unrestricted \
  --header "X-Client-Proto: 2.0" --header "X-Trace-Id: dev-1" \
  --cookie "session=dev_fixture"

# 輸出包含 mode 欄位的 JSON 報告，方便 CI 或腳本斷言
npm run smoke -- ./plugins/my-plugin --query="sea" --no-sandbox --json
```

| 常見問題 | 原因與處理方式 |
| --- | --- |
| 不帶參數跑 `smoke` 報 `PERMISSION_DENIED` | 預設以嚴格 `sandbox` 模式執行，攔截非 HTTPS、本機 IP、`PUT`/`PATCH`/`DELETE`/`HEAD`、`base64` 載荷與未宣告請求頭；本機聯調請加 `--unrestricted`，公開發行的外掛須確保預設沙箱模式也能通過 |
| `followRedirects: false` 後沒有拿到 `setCookies` | 確認以 `--unrestricted` 執行，並讀取 `res.setCookies` 陣列（而非僅看單字串 `res.headers['set-cookie']`） |
| `cookieMode: 'manual'` 請求未自動帶上先前的 Cookie | `manual` 模式不會讀寫宿主 Cookie 罐，需由外掛自行儲存 `res.setCookies` 並在後續請求的 `headers.Cookie` 中傳入 |
| `bodyEncoding: 'base64'` 報 `BAD_INPUT` | 檢查傳入的 `body` 是否為合法 Base64 字串（勿帶多餘換行或非法字元） |
| 大回應觸發 `maxBytes` 錯誤 | 非沙箱模式單次請求可宣告最大 `33554432`（32 MB）的 `maxBytes`，超大媒體檔案仍應交由原生下載器或播放器串流拉取 |

### 7 組通用 `host.*` 底層能力與 `custom-protocol` 範本

除了基礎網路與解析原語，Orbis 0.1 宿主與離線/實測工具鏈（`createTestHost`、`scripts/smoke.mjs`）1:1 對齊提供以下 **7 組通用 `host.*` 底層能力**，協助外掛以標準 RFC / 國標方式編排快取、簽章、加解密、壓縮、工作階段與退避，無須依賴任何瀏覽器或 Node 全域物件：

| 能力組 | 核心方法 / 屬性 | 說明與限制 |
| --- | --- | --- |
| `host.http` | `host.http.request(req)`（等價於 `host.request`） | 支援自訂 HTTP 方法（`GET`/`POST`/`PUT`/`DELETE`/`PATCH`/`HEAD`）、自訂協定頭、`followRedirects: false`、`cookieMode`、`base64` 二進位收發、`maxBytes`（非沙箱最高 32 MB）以及 **`responseCacheKey` / `responseCacheTtlMs`**（`1000..3600000` ms，預設 `600000`，將原始回應位元組直寫 `host.cache`，回傳 `body: ''`、`bodyCacheKey`、`byteLength`/`bodyLength` 與 `content-range`/`content-length`/`accept-ranges` 等中繼資料） |
| `host.cache` | `get`、`readSlice`、`set`、`copySlice`、`writeSlice`、`compose` / `concat`、`has`、`size`、`remove`、`keys`、`clear` | 每外掛 **16 MiB 純記憶體易失 LRU 位元組快取（絕不落盤）**，支援在宿主側零拷貝切片、原地寫入與多片段拼接，避免大塊二進位經 Base64 往返 JS 堆積 |
| `host.storage` | `get(key)`、`set(key, value, {ttlMs?})`、`remove(key)`、`keys()`、`clear()` | 外掛隔離的 KV 快取，支援按 `ttlMs` 自動過期；單外掛配額上限 **128 個鍵 / 總計 256 KB** |
| `host.crypto` | `sm3`、`md5`/`sha1`/`sha256`/`sha512`（支援二進位與 `cacheKey`）、`hmacSha1`/`hmacSha512`、`aesEncrypt`/`aesDecrypt`（支援 `padding: 'pkcs7' \| 'none'`）、`aesGcm*`、`aesCtr*`、**`aesCtrEncryptBatch`/`aesCtrDecryptBatch`**、`gzip*`、`zlibDeflate` | 標準 GB/T 32905-2016 `sm3`、支援 `inputEncoding` 與 `cacheKey` 的摘要、無填充 AES、`aesCtr*Batch`（支援 8/16 位元組 IV、任意非 16 位元組對齊 `skipBytes >= 0` 與 `cacheKey` → `outputCacheKey` 零拷貝轉換）及帶 2 MiB 解壓上限的 gzip/zlib |
| `host.cookies` | `get(url)`、`set(url, cookieHeader)`、`clear(url?)` | 按網域作用域管理工作階段 Cookie（支援 `Set-Cookie` 屬性與 `k=v; ...` 字串），與外掛 Cookie 罐同步；預設沙箱仍校驗網域並攔截防禦 Cookie |
| `host.runtime` | 唯讀凍結物件：`platform`、`apiVersion: '0.1'`、`unrestricted`、`userAgent` | 同步回傳目前宿主平台標識、API 版本、是否處於非沙箱寬鬆模式及預設 UA |
| `host.sleep` | `sleep(ms)` | 可取消的有界休眠，自動鉗制於 `0..10000` ms，適合短時 `429`/`503` 禮貌退避（取消時拋出 `CANCELLED`） |

開箱即用的 [custom-protocol](../templates/custom-protocol/index.js) 範本完整示範上述 7 組能力與 `proxy()` 回環串流代理（加密握手 + 302 跳轉 + `host.storage` 令牌/線路快取 + `hmacSha512` 請求簽章 + `gzipDecompress` 回應解壓 + `responseCacheKey` / `host.cache` / `sm3({cacheKey})` / `aesCtrDecryptBatch(skipBytes)` + `proxy()` 隨機 Range Seek + 遇 `403` 規範拋出帶 `verifyUrl` 的 `ACCESS_DENIED`）：

```sh
# 1. 建立自訂協定連接器專案
npm run create -- --template custom-protocol \
  --id org.example.myproto --name "我的協定源" \
  --origin https://api.example.com --out plugins/my-proto

# 2. 對接本機測試服務跑完 4 階段非沙箱冒煙測試
npm run smoke -- plugins/my-proto --query="sea" --unrestricted \
  --settings='{"baseUrl":"http://127.0.0.1:8080"}'
```

```js
// 6 組 host.* 底層能力組合用法（全中立範例網域，不含 Node/瀏覽器全域 API）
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

### 本輪新增協定速查：直播互動、巢狀回覆、漫畫切片重排與大規模篩選

| 能力模組 | 新增型別 / 方法 / 欄位 | 用途說明 |
| --- | --- | --- |
| 直播互動 | `sendDanmaku`、`liveEmotes`、`PluginLiveEmote`、`PluginLiveEmoteGroup`、擴展 `DanmakuComment`（`sender` / `badge` / `emoteUrl` / `emoteText` / `emoteWidth` / `emoteHeight`）、`liveDanmaku.emotes` | 直播間發送彈幕或表情貼圖、載入分組表情面板，並在即時彈幕中呈現發送者、徽章與圖片表情 |
| 評論巢狀回覆 | `postReview({itemId, parentId, replyToId, replyToAuthor, content})`、`Review`（`parentId` / `replyToAuthor` / `replies`） | 支援直接對指定評論/子樓層發起巢狀回覆，並在書評/影評清單中回傳內聯子回覆樹 |
| 漫畫切片重排 | `Resource.imageTransform`（`horizontalReverse` / `verticalReverse` / `grid` / `slices` + `remainder: 'even' \| 'last' \| 'first'`）及動態掛鉤 `imageTransform` / `decodeImage` | 宣告式還原條帶/宮格切圖順序；切片規則依賴圖片實際寬高時透過 `imageTransform({url, width, height})` 動態計算，或透過 `decodeImage` 回傳解碼位元組/重排配方 |
| 發現頁大規模篩選 | `FilterGroup.optionGroups` 與 `{keep: true}` | 為數百/上千項篩選條件提供分組摺疊結構，切換維度時對未變更維度回傳 `{keep: true}` 以沿用宿主快取，避免重複回傳大體積篩選表 |

```js
// 1) 直播表情與富彈幕  2) 巢狀回覆  3) 漫畫切片重排  4) 篩選分組與增量快取
export const snippets = {
  liveEmotes: async () => ({
    groups: [{
      id: 'basic', title: '常用',
      emotes: [{id: 'wave', text: '[揮手]', url: 'https://live.example.com/e/wave.png', width: 48, height: 48}],
    }],
  }),
  sendDanmaku: async ({itemId, text, color = '#FFFFFF', emoteId}) => ({ok: true, message: `${itemId}:${emoteId || text}:${color}`}),
  nestedReview: {
    id: 'r1', author: '讀者甲', content: '節奏很穩',
    replies: [{id: 'r1-1', parentId: 'r1', author: '讀者乙', replyToAuthor: '讀者甲', content: '同意'}],
  },
  mangaPage: {
    url: 'https://img.example.com/ch1/01.jpg',
    imageTransform: {type: 'verticalReverse', count: 10, remainder: 'last'},
  },
  filters: async ({filter = {}}) => ({
    items: {
      catalog: filter.catalog?.length ? {keep: true} : {
        title: '目錄',
        optionGroups: [{title: '文學', options: {classic: '經典', essay: '散文'}}],
      },
    },
  }),
};
```

### 16 MiB 易失記憶體快取、密碼學補強與通用本機回環串流代理（`host.cache` / `proxy()`）

面向動態 M3U8 改寫、短效簽章 URL 的 Range 續期，以及自建私有加密串流媒體的隨機 Seek 等通用串流協定場景，Orbis 0.1 提供零拷貝記憶體位元組控制代碼與本機回環串流代理契約：

| 能力模組 | 核心介面 / 欄位 | 行為與限制 |
| --- | --- | --- |
| HTTP 記憶體快取直寫 | `host.http.request({ responseCacheKey, responseCacheTtlMs? })` | TTL 範圍 `1000..3600000` ms（預設 `600000`），原始回應位元組直寫 `host.cache`，回傳 `body: ''`、`bodyCacheKey`、`byteLength`/`bodyLength` 與 `content-range`、`content-length`、`accept-ranges`、`content-type` 等完整回應中繼資料 |
| 16 MiB 易失位元組快取 | `host.cache.{get, readSlice, set, copySlice, writeSlice, compose, concat, has, size, remove, keys, clear}` | 每外掛獨立 **16 MiB 純記憶體 LRU 快取，絕不落盤**；`readSlice` 預設 `'base64'`；`writeSlice` / `compose` / `concat` 支援混合 `{ cacheKey, offset?, length? }` 與 `{ data, encoding? }` |
| 密碼學補強 | `host.crypto.sm3`、升級 `md5`/`sha1`/`sha256`/`sha512`、`aesEncrypt`/`aesDecrypt(padding)`、`aesCtrEncryptBatch`/`aesCtrDecryptBatch` | `sm3` 預設 64 位小寫 hex；5 種雜湊皆支援二進位 `inputEncoding` 與 `{ cacheKey, offset?, length? }`（`sha256`/`sha512` 相容既有字串第二參數）；AES 支援 `padding: 'pkcs7' \| 'none'`（無填充需 16 位元組正整數倍）；批次 AES-CTR 支援 8/16 位元組 IV、任意非 16 位元組對齊 `skipBytes >= 0` 以及 `outputCacheKey` 零拷貝輸出 |
| 通用回環串流代理 | `VideoSource.proxy: { path?, params? }` + 外掛匯出 `proxy(input, host)` | 宣告 `proxy` 時 `url` 可省略，同一次 `resolve()` 的多條線路可攜帶不同 `params`；`VideoGateway` 原樣透傳 `HEAD` 與原始 `Range`，回傳 `body` / `bodyBase64` / `bodyCacheKey`（配 `releaseAfterSend: true` 在傳送期間鎖定快取防 LRU 驅逐、傳送完或斷線後自動釋放）或 `upstream`；單次逾時 30s 且播放器 Seek 斷開時連動取消在途請求 |

```js
// 自建私有加密串流媒體隨機 Range Seek 範例（全中立 example.com，零 Base64 進出 JS 堆積）
export const streamProxyExample = {
  resolve: async ({chapterId}) => ({
    kind: 'video',
    sources: [{
      id: 'private-mp4', label: '1080P 回環代理', mimeType: 'video/mp4', expiresAt: null,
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

### 通用帳號收藏夾/同步/條目動作、多子源隔離與換源中繼資料（Orbis `v0.1.3+`）

面向需要遠端收藏夾管理、跨端狀態同步、自訂條目情境操作或聚合多個子源站點的連接器，SDK `v1.3.0`（對應 Orbis `v0.1.3+`）提供完整且向後相容的協定：

| 能力模組 | 核心介面 / 欄位 | 邊界與宿主行為 |
| --- | --- | --- |
| 遠端收藏夾 | `features: ["accountCollections"]` + `accountCollections` / `mutateCollection` | 最多回傳 128 個唯一集合（不透明 `id` 1–128 字元無控制字元，`title` ≤ 80、`subtitle` ≤ 160、`kind`: `favorite\|playlist\|watchlist\|shelf\|custom`，支援根級 `canCreate`）；`mutateCollection` 支援 `action: 'add' \| 'remove' \| 'create'`（`create` 時 `title` 必填） |
| 帳號狀態同步 | `features: ["accountSync"]` 或 `["accountSync:<scope>"]` + `syncAccountState` | 寬泛 `accountSync` 預設同步 `favorite` 與 `progress`；細粒度作用域遵循 `/^accountSync:[a-z][a-zA-Z0-9_-]{0,27}$/`（如 `favorite`/`progress`/`history`/`bookshelf`/`watchLater`）。隱私模式或隱私空間切換時由宿主直接靜默略過（零外發請求） |
| 條目情境動作 | `features: ["itemActions"]` + `itemActions` / `runItemAction` | 面向 `contextMenu`/`detail`/`player` 最多回傳 16 項動作（`id` 1–128、`label` 1–64、`subtitle` ≤ 140、`confirmText`/`confirm` ≤ 240、15 個白名單圖示與最多 64 項 `picker`）；`runItemAction` 回傳 `{ ok, active?, message? }`（`message` ≤ 240） |
| 多子源隔離與換源 | `subSources`、`loginUi`（`scopeKey`/`origin`）、`subSourceId`、換源中繼資料、`settings()` `role: 'line'`、`search()` 多維篩選 | `manifest.json` / `loginUi()` 宣告 `subSources` 實現按子源隔離的憑證儲存（多子源擴充缺 `subSourceId` 時預設失敗關閉）；作品附 `subSourceId` 及 `sourceName`/`subSource`/`siteName`/`latestChapter`/`chapterCount`/`isComplete`；`settings()` 宣告 `role: 'line'` 聯動發現頁線路切換，`search()` 接收 `filter`/`field`/`authorId`/`tagId` |

```js
// 多子源隔離、帳號收藏夾/同步/條目動作與發現線路聯動範例（全中立 example.com）
export const accountAndSubSourceExample = {
  settings: async () => ({
    items: [{key: 'line', title: '發現線路', type: 'radio', role: 'line', defaultValue: 'alpha', options: {alpha: '書源甲', beta: '書源乙'}}],
  }),
  loginUi: async () => ({
    scopeKey: 'site', defaultSubSource: 'alpha',
    subSources: [
      {id: 'alpha', label: '書源甲', origin: 'https://alpha.example.com', fields: [{key: 'token', label: '權杖', type: 'password', secret: true}]},
      {id: 'beta', label: '書源乙', origin: 'https://beta.example.com', fields: [{key: 'token', label: '權杖', type: 'password', secret: true}]},
    ],
  }),
  search: async ({query, filter, field, authorId, tagId}) => ({
    items: [{
      id: 'alpha:b1', title: `星海來信 (${query || field || 'all'})`, url: 'https://alpha.example.com/b/1',
      subSourceId: 'alpha', sourceName: '書源甲', latestChapter: '第 88 章 歸途', chapterCount: 88, isComplete: false,
      metadata: {subSourceId: 'alpha', latestChapter: '第 88 章 歸途', chapterCount: 88, filter, authorId, tagId},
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
      id: 'move-folder', label: '移動到分組', subtitle: placement, icon: 'folder', confirmText: '確認修改分組？',
      picker: {title: '選擇目標分組', multiSelect: true, options: [{id: 'g1', label: '精選', selected: true}, {id: 'g2', label: '待讀'}]},
    }],
  }),
  runItemAction: async ({actionId, selectedOptionIds = []}) => ({ok: true, active: true, message: `${actionId}:${selectedOptionIds.join(',')}`}),
};
```

### 現有腳本與自訂串流協定 → Orbis `host.*` 速查對照

將現有 Python/JS 目錄腳本、自訂 HTTP 用戶端或本機串流媒體適配器移植為 Android/iOS 通用 Orbis 0.1 外掛時，直接將各模組對應至下方原生能力即可（無須引入 Node／瀏覽器全域 API 或外部第三方依賴）：

| 原有腳本／協定模式 | Orbis 0.1 原生能力對應 | 遷移要點與約束 |
| --- | --- | --- |
| HTTP 用戶端（`requests` / `fetch` / `axios`） | `host.http.request(...)` | 二進位 `Range` 媒體串流可直寫 `responseCacheKey`；若需自訂 HTTP 方法／協定標頭、`followRedirects: false`、`cookieMode: 'manual'` 或區域網路／明文 HTTP，請在 `manifest.description` 提醒使用者於 Orbis 擴充詳情開啟 **單外掛信任 / 寬鬆網路模式**（Orbis `v0.1.2+`） |
| 本機 HTTP 串流代理 / `Range` 改寫器 / 位元組偏移串流適配器 | `VideoSource.proxy: { path, params }` + 匯出 `async proxy(input, host)` | **切勿**在 JS 中嘗試開啟本機 TCP 監聽或自啟 HTTP 服務；改用 `host.cache.{readSlice,writeSlice,copySlice,compose}`（16 MiB 純記憶體易失 LRU 快取）回傳零拷貝 `bodyCacheKey` + `releaseAfterSend: true` |
| 密碼學 / 壓縮 / 分段串流變換 | `host.crypto.*`（`md5`、`sha1`、`sha256`、`sha512`、`sm3`、`hmac*`、`aesEncrypt`/`aesDecrypt` 可選 `padding: 'none'`、`aesGcm*`、`aesCtr*`、`aesCtrDecryptBatch`、`gzip*`、`zlib*`） | `aesCtrDecryptBatch` 支援 8/16 位元組 IV 與任意非 16 位元組對齊 `skipBytes` 直接面向 `host.cache` 零拷貝轉換；僅對宿主未內建的原語（如橢圓曲線 / P-256）採用純 JS 實作 |
| 持久狀態與工作階段 | `host.storage.{get,set,remove}` 與 `host.cookies.{get,set,clear}` | `host.storage` 支援按 `ttlMs` 過期（128 鍵 / 256 KiB）；`host.cookies` 按網域同步讀寫外掛工作階段 Cookie |
| HTML / XPath / 傳統字元集 | `host.html.{select,first,xpath,blocks}` 與 `host.charset.{encodeComponent,encodeForm}` | 靜態節點快照（透過 `node.attrs.*` 取屬性）與 UTF-8 / GBK / GB18030 / Latin-1 編解碼 |
| 行動端並行與速率控制 | `host.sleep(ms)` + 有界 `Promise.all` | 保持行動端友善的小並行度（如 4–6 路在途請求），避免照搬桌面端高並行執行緒池 |

<a id="ratings"></a>

## 12. 通用多平台評分與口碑外掛（`features: ["ratings"]`）

Orbis 提供一套統一的評分與口碑外掛契約（`features: ["ratings"]` + `lookupRating(input)`）。開發者可以用同一套介面對接任意評分與評論服務（影視、番劇、書籍、漫畫、音樂），使用者在 App 中可以同時安裝多個獨立評分外掛：開啟作品詳細資料時，宿主會並行呼叫各評分外掛並自動彙整顯示各來源的評分卡片、星級分布、榜單排名與短評討論。

### `lookupRating(input)` 契約與多刻度評分適配

純評分外掛在 `manifest.json` 宣告 `"features": ["ratings"]` 後，只需匯出 `lookupRating(input)` 與可選 `settings()` 即可通過校驗，無需偽造 `search`/`detail`/`chapters`/`resolve`；既有內容連接器也可按需追加 `"ratings"` 成為混合外掛。評分支援任意正數刻度 `scale`（預設 `10`，原生相容 5 分、10 分與 100 分制），宿主按 `score / scale` 統一歸一化呈現；未配對到條目時應規範回傳 `null`。

| 方向與欄位 | 型別與說明 |
| --- | --- |
| 輸入 `title` / `originalTitle` | 必填標題與可選原名，用於精確或別名比對 |
| 輸入 `year` / `season` / `author` | 可選發行年份、季數與作者/導演/演職員，用於區分同名條目 |
| 輸入 `mediaType` / `mediaKind` / `externalIds` | 媒體型別（`video` / `novel` / `manga` / `audio`）、細分類別與外部標準編號映射（如 `catalogId`、`isbn`、`isrc`） |
| 輸入 `maxReviews` / `settings` | 期望回傳短評筆數上限，以及使用者在外掛設定中保存的可選 API Key、偏好語言等組態 |
| 輸出 `score` / `scale` / `votes` / `rank` | 評分（`0 <= score <= scale`）、正數刻度（預設 `10`，如 `5` / `10` / `100`）、評價人數與榜單排名（正整數） |
| 輸出 `distribution` / `summary` / `tags` | 可選 5 檔或 10 檔星級分布陣列（非負計數或比例）、口碑摘要與標籤清單 |
| 輸出 `provider` / `providerWorkId` / `url` / `reviews` | 來源名稱、外部作品 ID、白名單內詳情連結，以及支援巢狀 `replies` 的短評清單 `Review[]` |

### 使用 `rating-provider` 範本快速起步與 `smoke --rating-title` 實測

開箱即用的 [rating-provider](../templates/rating-provider/index.js) 範本完整示範了可選 `settings()`（API Key / 語言 / 刻度偏好）、`externalIds` 優先精確比對、標題 + 年份 + 作者 + 媒體型別加權計分、`host.storage` TTL 快取去重、多刻度適配與 `verifyUrl` 規範人工驗證（詳見 [範本說明](../templates/rating-provider/README.md)）：

```sh
# 1. 建立通用評分外掛鷹架
npm run create -- --template rating-provider \
  --id org.example.myratings --name "我的評分庫" \
  --origin https://ratings.example.com --out plugins/my-ratings

# 2. 使用 --rating-title / --rating-year / --rating-media 實測評分介面
npm run smoke -- plugins/my-ratings \
  --rating-title="星海來信" --rating-year=2026 --rating-media=video

# 3. 輸出 JSON 報告或在本機測試服務上附加 --unrestricted
npm run smoke -- plugins/my-ratings \
  --rating-title="星海來信" --rating-year=2026 --rating-media=video \
  --unrestricted --settings='{"baseUrl":"http://127.0.0.1:8080"}' --json
```

```js
// 最小評分外掛核心範例（全中立範例網域，相容 5 / 10 / 100 分制與 host.storage 快取）
export default function createPlugin(host) {
  const origin = 'https://ratings.example.com';
  return {
    async settings() {
      return {items: [{key: 'apiKey', title: 'API 金鑰（可選）', type: 'secret', secret: true}]};
    },
    async lookupRating({title, year, mediaType, externalIds, maxReviews = 5, settings = {}}) {
      if (!title?.trim()) throw host.error('BAD_INPUT', '缺少作品標題');
      const key = 'rating:' + (await host.crypto.sha256(`${title}|${year || ''}|${mediaType || ''}`, 'hex')).slice(0, 24);
      const cached = await host.storage.get(key);
      if (cached) return JSON.parse(cached);
      const query = `q=${encodeURIComponent(title.trim())}${year ? '&year=' + encodeURIComponent(year) : ''}` +
        `${settings.apiKey ? '&api_key=' + encodeURIComponent(settings.apiKey) : ''}`;
      const res = await host.request({url: `${origin}/v1/search?${query}`, headers: {Accept: 'application/json'}});
      if (res.status === 403) throw host.error('ACCESS_DENIED', '請完成安全驗證', {verifyUrl: origin + '/verify'});
      if (res.status === 404) return null;
      if (res.status !== 200) throw host.error('HTTP_ERROR', 'HTTP ' + res.status);
      const hit = JSON.parse(res.body).items?.[0];
      if (!hit) return null;
      const result = {
        provider: '示例評分庫', providerWorkId: String(hit.id), url: `${origin}/works/${encodeURIComponent(hit.id)}`,
        score: hit.score, scale: hit.scale ?? 10, votes: hit.votes, rank: hit.rank,
        distribution: hit.distribution, tags: hit.tags,
        reviews: (hit.reviews ?? []).slice(0, maxReviews), // 支援含 replies 的巢狀短評
      };
      await host.storage.set(key, JSON.stringify(result), {ttlMs: 1800_000});
      return result;
    },
  };
}
```

本儲存庫提供 Orbis 0.1 連接器協定規範、8 種官方範本、離線測試工具、Agent Skill 與公版參考範例。

**使用說明與免責聲明**

- 文件與範例中的所有網址與資料均為 `example.com` 預留範例或合成測試資料，不提供、不託管亦不內建第三方受著作權保護的內容或商業站點連接器。
- 開發者與使用者請僅對接合法公開、公版或已獲授權的資料來源，遵守適用法律法規與目標站點服務條款，尊重智慧財產權與存取限制。
- 第三方自行撰寫、安裝或散布的擴充由對應作者及使用者自行負責，與本開源專案無隸屬或背書關係。
