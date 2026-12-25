<!-- github-only -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../assets/hero-dark.svg">
  <img src="../assets/hero-light.svg" width="100%" alt="Orbis Open Connector SDK">
</picture>

[简体中文](../README.md) · **繁體中文** · [English](README.en.md) · [日本語](README.ja.md) · [한국어](README.ko.md)

<p align="center">
  <a href="https://github.com/hi-orbis/orbis-connector-starter/actions/workflows/validate.yml">Validate CI ↗</a> ·
  <a href="https://github.com/hi-orbis/orbis-connector-starter/actions/workflows/publish.yml">Pages ↗</a>
</p>
<!-- /github-only -->

[線上開發手冊](https://hi-orbis.github.io/orbis-connector-starter/?lang=zh-TW) · [更新日誌 v1.4.0](../CHANGELOG.md) · [Agent Skill](https://hi-orbis.github.io/orbis-connector-starter/?lang=zh-TW#skill) · [Orbis 應用官網](https://orbis.4-ox.com/?lang=zh-TW) · [AI 參考資料](https://hi-orbis.github.io/orbis-connector-starter/llms-full-zh-TW.txt) · [公版示範來源](https://hi-orbis.github.io/orbis-connector-starter/index.json) · [安全說明](../SECURITY.md)

<!-- github-only -->

> **一句話極簡上手（交給 AI 寫外掛／移植腳本）**：看不懂文件也沒關係——只需複製 `https://github.com/Hi-Orbis/orbis-connector-starter` 傳給 **Claude Code、Codex、Cursor、Antigravity 等 AI Agent**，告訴它你要串接的網站、自架 API 或媒體目錄，或直接將現有 Python/JS 腳本或自訂串流協定交給它適配，即可自動閱讀 `skills/orbis-plugin-dev/SKILL.md` 與範本（自訂協定與本機串流代理參考 `templates/custom-protocol/`），直接使用你的實際來源／腳本完成開發、測試並打包可匯入 Android/iOS 雙端 Orbis 的 `.zip` 外掛。

<!-- /github-only -->

將你有權存取的書庫、影音目錄、評分平台或自架服務連上 Orbis。這套獨立的 SDK 提供 8 種連接器範本（含 `custom-protocol` 自訂協定與回環串流代理範本及 `rating-provider` 通用多平台評分範本）、完整 7 組 `host.*` 離線測試環境（含 16 MiB 易失記憶體快取 `host.cache`、`sm3`、批次非對齊 AES-CTR、回環代理 `proxy()` 及帳號同步/多子源隔離測試工具），以及自行建置和發布訂閱目錄的工具。連接器只提供資料；閱讀、播放和進度由 Orbis 管理。

<a id="whats-new"></a>

## 最新更新（v1.4.0 · 對應 Orbis v1.0.0 及以上版本）

- **閱讀器段評 / 章評 / 漫畫頁評統一協定（Way 1）**：`manifest.features` 新增 `"paragraphComments"` 與 `"pageComments"`；新增可選輕量彙總方法 `commentSummary({ itemId, chapterId })` 回傳 `{ chapterCount?, paragraphs?, pages? }`；`read()` 段落塊與漫畫頁支援可選 `paraId` / `pageId`（≤ 128 字元，省略時按跳過插圖塊的 0-based 序號 `"0"`、`"1"`、… 兜底）、內聯 `commentCount` 及頂層 `chapterCommentCount`；既有 `reviews` / `postReview` / `likeReview` 統一支援 `paraId` / `paraIndex` / `pageId` / `pageIndex`，新增 `resolveParagraphIds()`、`createReaderCommentsTestHarness()` 與 `smoke.mjs --probe-comments`。
- **通用帳號收藏夾、狀態同步與條目動作協定（v1.3.0）**：支援 `accountCollections` / `mutateCollection`、`accountSync` / `accountSync:<scope>` + `syncAccountState` 與 `itemActions` / `runItemAction`（15 個白名單圖示、`confirmText`/`confirm`、最多 64 項 `picker` 與隱私模式靜默攔截）。
- **多子源隔離、換源中繼資料與發現頁線路聯動（v1.3.0）**：`manifest.json` / `loginUi()` 宣告 `subSources`（`scopeKey`/`origin`）按子源嚴格隔離憑證，作品附 `subSourceId` 及換源中繼資料；`settings()` `role: 'line'` 直接聯動發現頁線路切換，`search()` 支援多維 `filter` / `field` / `authorId` / `tagId`。
- **向後相容與完整紀錄**：100% 向後相容既有 `0.1` 外掛；使用段評/頁評新能力的外掛建議標註最低需求 **Orbis `v1.0.0+`**（帳號擴充需 `v0.1.3+`，`host.cache` / `sm3` / `proxy()` 需 `v0.1.2+`），詳見 [CHANGELOG.md](../CHANGELOG.md)。

## 在 Orbis 中訂閱與安裝（免費訂閱來源目錄）

我的 → 來源管理 → 訂閱來源目錄 → 右上角「儲存庫」（外掛程式儲存庫）→ 輸入 HTTPS `index.json` 連結或 `owner/repo` → 訂閱 → 選擇連接器確認 HTTPS 網域權限並安裝（或批次匯入）。

官方公版示範訂閱網址（自行架設時換成自己的部署網址）：

```text
https://hi-orbis.github.io/orbis-connector-starter/index.json
```

訂閱只新增目錄，安裝時逐項確認連接器請求的網域。已有本機 `.zip`？在「我的 → 來源管理 → 安裝外掛程式」選擇檔案並確認權限即可。訂閱目錄免費，來源自身的帳號和存取條件仍然適用。此外，Orbis 原生支援直接匯入標準 CMS VOD 介面（`type: 0` XML / `type: 1` JSON，`/provide/vod/`）與純資料單倉/多倉媒體清單（`sites` / `lives` / `urls` / `storeHouse`），並在 Android 與 iOS 上執行統一的受控 JS 執行環境（預設按 `network.origins` 管理網路權限、按外掛隔離加密工作階段且不存取本機檔案系統；對接自建協定或區域網路服務時可按需開啟寬鬆網路模式）。

## 隨包提供的三個連接器

| 連接器 | 可以做什麼 | 開始條件 |
| --- | --- | --- |
| [Project Gutenberg 公版經典](../plugins/gutendex/) | 尋找在美國屬於公有領域的版本。目錄優先列出整本 EPUB，也可按純文字或 HTML 拆分的章節閱讀 | 不需要帳號 |
| [Internet Archive 公版音訊](../plugins/archive-audio/) | 瀏覽 LibriVox 有聲書與明確標記為公版的 Musopen 古典錄音，開啟曲目並播放 | 不需要帳號 |
| [OpenSubsonic / Navidrome](../plugins/subsonic/) | 瀏覽你獲准存取的自建音樂庫，播放專輯、歌單或單曲，讀取伺服器端提供的歌詞 | 有效的伺服器帳號；也可使用 [Navidrome 官方公開示範](https://navidrome.org/demo/) |

這三個連接器隨本工具包提供，使用者主動匯入後才在 Orbis 中啟用。ZIP 只有程式碼和清單，不含書籍、錄音或任何帳號。公版範圍以來源標記和使用地為準；發行前核對目標地區以及具體版本或錄音，不能只按作者或作曲家年代判斷。

## 開發導航

| 我想做什麼 | 從這裡開始 |
| --- | --- |
| 10 分鐘開啟第一部作品 | [八種範本與快速上手](https://hi-orbis.github.io/orbis-connector-starter/?lang=zh-TW#start) · [選用功能表](https://hi-orbis.github.io/orbis-connector-starter/?lang=zh-TW#features) |
| 讀取網頁或 API | [選擇器、JSON、SSR 與 GBK](https://hi-orbis.github.io/orbis-connector-starter/?lang=zh-TW#data) |
| 接入帳號與播放 | [WebView、掃碼與安全驗證抽屜](https://hi-orbis.github.io/orbis-connector-starter/?lang=zh-TW#login) · [鏡像站、多線路、直播與直式影片](https://hi-orbis.github.io/orbis-connector-starter/?lang=zh-TW#lines) · [加密與同步歌詞](https://hi-orbis.github.io/orbis-connector-starter/?lang=zh-TW#lyrics) |
| 驗證和散布 | [測試與疑難排解](https://hi-orbis.github.io/orbis-connector-starter/?lang=zh-TW#test) · [發布訂閱](https://hi-orbis.github.io/orbis-connector-starter/?lang=zh-TW#publish) · [單一檔案 .js 相容](https://hi-orbis.github.io/orbis-connector-starter/?lang=zh-TW#compat) · [標準 CMS VOD 與純資料清單](https://hi-orbis.github.io/orbis-connector-starter/?lang=zh-TW#cms-vod) · [非沙箱模式與自建請求規範](https://hi-orbis.github.io/orbis-connector-starter/?lang=zh-TW#unrestricted) · [通用多平台評分與口碑外掛](https://hi-orbis.github.io/orbis-connector-starter/?lang=zh-TW#ratings) |
| 查欄位和方法簽名 | [Orbis 0.1 型別契約](../sdk/fanfan.d.ts) · [離線測試宿主](../sdk/host-helpers.mjs) · [MIT](../LICENSE) |

SDK 程式碼、範本與開發手冊以 [MIT](../LICENSE) 授權條款開源；Orbis 名稱、徽標及用戶端軟體歸 Orbis 所有，不在 MIT 商標授權範圍內。

## 10 分鐘做一個自己的連接器

| 來源提供什麼 | 選擇範本 | 閱讀或播放結果 |
| --- | --- | --- |
| 連載網頁或分章 JSON | [novel-html](../templates/novel-html/index.js) 或 [novel](../templates/novel/index.js) | 按章節回傳段落和插圖 |
| 整本 EPUB / TXT 書庫 | [novel-ebook](../templates/novel-ebook/index.js) | 每個版本一個目錄項，`read` 回傳 `kind: 'ebook'`，原生閱讀器開啟檔案 |
| 逐頁圖片 | [manga](../templates/manga/index.js) | 按頁閱讀 |
| 影片、直播或音訊串流 | [video](../templates/video/index.js) 或 [audio](../templates/audio/index.js) | 按集、直播間或曲目播放，支援即時彈幕與直式劇場流 |
| 自訂協定 / 簽章加密 API 與回環串流代理 | [custom-protocol](../templates/custom-protocol/index.js) | 示範 7 組 `host.*` 底層能力（含 `host.cache` 16 MiB 零拷貝位元組快取、`responseCacheKey`、`sm3`、批次非對齊 AES-CTR）與通用本機回環串流代理 `proxy()` |
| 第三方評分與口碑平台 | [rating-provider](../templates/rating-provider/index.js) | 宣告 `features: ["ratings"]` 與 `lookupRating`，支援 5/10/100 分制、星級分布、巢狀短評與多平台並行彙整 |

在這個目錄用 Node.js 20 或更新版本執行，無需安裝 npm 依賴。建立本機外掛時將範例網域替換為你的實際目標位址；範例網址沒有線上服務。

```sh
npm run create -- --template novel-html --id org.example.books \
  --name "自己的書庫" --origin https://books.example.com --out plugins/my-books
# 修改產生目錄中的 manifest.json 和 index.js；在 test/ 新增去識別化回應樣本。
npm run check
npm test
npm run smoke -- plugins/my-books --query="關鍵字"
npm run pack -- plugins/my-books my-books.zip
```

`check` 驗證官方範本，`test` 執行儲存庫測試。`smoke` 對指定目錄做實際連線檢測：清單與語法 → 清單/搜尋 → 詳細資料/封面/目錄 → 閱讀/解析（線路宣告 `proxy` 時自動探測 `HEAD` / `Range` 與 `releaseAfterSend`，宣告 `ratings` 時自動執行 `lookupRating`，支援 `--rating-title` / `--rating-year` / `--rating-media` / `--proxy-path`）；聯調本機服務或自建 HTTP 協定堆疊時可加 `--unrestricted`（或 `--no-sandbox`）、`--header` 與 `--cookie`（詳見[第 11 章](https://hi-orbis.github.io/orbis-connector-starter/?lang=zh-TW#unrestricted)與[第 12 章](https://hi-orbis.github.io/orbis-connector-starter/?lang=zh-TW#ratings)）。只執行審閱過的腳本。想先體驗現成範例，可執行 `npm run smoke -- plugins/gutendex --query=Austen`。

## 用 AI 起草連接器

1. **網頁聊天 AI**：在開發手冊點選「複製 AI 開發提示詞」，或把 `llms-full-zh-TW.txt` 連同去識別化 HTML / JSON 樣本發給 ChatGPT、Claude 或 DeepSeek。
2. **AI 程式設計助手**：用 Cursor、Claude Code 或 Codex 開啟儲存庫。支援自動載入的助手會讀取 [AGENTS.md](../AGENTS.md)，其餘請手動引用該檔案。
3. **命令列**：用 `npm run ai:create` 從樣本產生初稿和離線測試。

執行 `npm run docs:build` 後，開啟 `_docs/index.html?lang=zh-TW` 即可離線閱讀文件和複製提示詞。

在桌面 SDK 目錄執行以下命令，把模型名和網址換成自己的。先在環境中設定 `ORBIS_AI_API_KEY`，也可設定所選服務的 `OPENAI_API_KEY`、`ANTHROPIC_API_KEY` 或 `GEMINI_API_KEY`。樣本、網址和備註會直接發往所選服務；使用獲授權、已去識別化的樣本。

```sh
npm run ai:create -- --id org.example.books --name "我的書庫" --type novel \
  --url https://books.example.com --sample ./public-sample.html \
  --prompt "用目錄中的章節標題和連結" --provider openai --model YOUR_MODEL --out ./my-books
```

`--sample` 接受檔案或頁面 URL；`--type` 支援 novel、comic、video、audio。協定可選 openai、anthropic、gemini。相容服務可用 `--base-url` 指定介面前置字串；請只向你信任的服務提供它自己的金鑰。

產生工具把網路權限限定為目標站點，寫檔案前檢查清單與 JS 語法。審閱 `my-books/index.js`（`main.js` 指向這個 SDK 入口）與 `test/fixtures/routes.json` 後，執行 `node --test my-books/test/smoke.test.mjs` 測試搜尋、詳細資料、章節及閱讀／播放。離線宿主不是安全沙箱；產生過程不會自動執行模型寫的程式碼。確認後用 `npm run pack -- my-books` 封裝。

App 內的助手只產生可在樣本上預覽的宣告式 JSON 選擇規則。需要可執行 JavaScript 的連接器在桌面產生，由開發者審閱、測試和封裝。

## 使用 Agent Skill 快速開發

本儲存庫隨附標準 Agent Skill [`orbis-plugin-dev`](../skills/orbis-plugin-dev/SKILL.md) 與精簡參考手冊 [`api-cheatsheet.md`](../skills/orbis-plugin-dev/references/api-cheatsheet.md)，涵蓋 8 種範本初始化、完整 `Plugin` / `Feature` / `host.*` API 速查（含 `host.cache`、`sm3`、批次非對齊 AES-CTR 與回環串流代理 `proxy()`）、進階能力（篩選分組、漫畫切片重排、直播彈幕與表情、巢狀回覆、多平台評分、登入與驗證）以及離線單元測試與本機冒煙流程。

你也可以在[線上開發手冊的 Agent Skill 區塊](https://hi-orbis.github.io/orbis-connector-starter/?lang=zh-TW#skill)一鍵複製 `SKILL.md`，或直接下載封裝好的 [orbis-plugin-dev-skill.zip](https://hi-orbis.github.io/orbis-connector-starter/orbis-plugin-dev-skill.zip) 並解壓至所使用的程式助手 Skill 目錄：

```sh
curl -fsSL https://hi-orbis.github.io/orbis-connector-starter/orbis-plugin-dev-skill.zip -o orbis-plugin-dev-skill.zip
unzip -o orbis-plugin-dev-skill.zip -d ~/.claude/skills/   # 亦支援 ~/.codex/skills/、.cursor/skills/、.agents/skills/
```

## 發布自己的訂閱

`npm run market:build` 從 `plugins/` 產生 [index.json](../index.json) 和 [dist/](../dist/) 下的 ZIP；`npm run market:validate` 核對索引、ZIP 結構、清單、大小和 SHA-256。新版本 Orbis 可將相對下載網址解析為訂閱站同目錄的 HTTPS 資源。要給只支援絕對下載網址的版本提供訂閱，建置時傳入 `--base-url`。

- **GitHub Pages（推薦）：** Fork 後在 Pages 中選擇 GitHub Actions；在 Actions 中執行 **Publish connector subscription**。預設分支為 `main` 時，後續更新會自動建置和部署。
- **Cloudflare Pages：** 使用 `npm run market:build -- --site-dir _site` 建置索引和 ZIP；要同時發布文件，再執行 `npm run docs:build -- --site-dir _site`。輸出目錄為 `_site`。
- **訂閱：** 部署後複製實際站點的 `https://…/index.json`，按上面的安裝路徑訂閱。

[部署步驟及自訂網域設定](https://hi-orbis.github.io/orbis-connector-starter/?lang=zh-TW#publish) · [貢獻指南](../CONTRIBUTING.md) · [安全與版權通知](../SECURITY.md)

## 使用說明與免責聲明

- 本儲存庫提供中立的跨端用戶端擴充介面規範、開發工具與基礎範本（類似通用 RSS / OPDS / OpenSubsonic 用戶端 SDK），不包含第三方站點內容或商業站點連接器。
- 本儲存庫公開文件、內建範本與儲存庫級離線測試使用 `example.com` 預留範例與合成資料；開發者在本機建置或適配自用連接器、自架服務或現有腳本時，直接替換為實際目標位址與協定邏輯即可。
- 連接器執行於使用者本機裝置；由開發者或第三方自行撰寫、安裝或散布的擴充與訂閱目錄由對應作者及使用者自行負責並遵守適用條款與存取權限，與本開源專案無隸屬或背書關係。如涉及安全或權利通知，請參閱 [SECURITY.md](../SECURITY.md)。
