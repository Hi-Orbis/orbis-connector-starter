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

[線上開發手冊](https://hi-orbis.github.io/orbis-connector-starter/?lang=zh-TW) · [Orbis 應用官網](https://orbis.4-ox.com/?lang=zh-TW) · [AI 參考資料](https://hi-orbis.github.io/orbis-connector-starter/llms-full-zh-TW.txt) · [公版示範來源](https://hi-orbis.github.io/orbis-connector-starter/index.json) · [安全與合規](../SECURITY.md)

將你有權存取的書庫、影音目錄、評分平台或自架服務連上 Orbis。這套獨立的 SDK 提供 8 種連接器範本（含 `custom-protocol` 自訂協定範本與 `rating-provider` 通用多平台評分範本）、完整 6 組 `host.*` 離線測試環境，以及自行建置和發布訂閱目錄的工具。連接器只提供資料；閱讀、播放和進度由 Orbis 管理。

## 在 Orbis 中訂閱與安裝（免費訂閱來源目錄）

我的 → 來源管理 → 訂閱來源目錄 → 右上角「儲存庫」（外掛程式儲存庫）→ 輸入 HTTPS `index.json` 連結或 `owner/repo` → 訂閱 → 選擇連接器確認 HTTPS 網域權限並安裝（或批次匯入）。

官方公版示範訂閱網址（自行架設時換成自己的部署網址）：

```text
https://hi-orbis.github.io/orbis-connector-starter/index.json
```

訂閱只新增目錄；安裝時逐項核對網域。已有本機 `.zip`？在「我的 → 來源管理 → 安裝外掛程式」選擇檔案並確認權限即可。訂閱目錄免費，來源自身的帳號和存取條件仍然適用。此外，Orbis 原生支援直接匯入獲授權的標準 CMS VOD 介面（`type: 0` XML / `type: 1` JSON，`/provide/vod/`）與純資料單倉/多倉媒體清單（`sites` / `lives` / `urls` / `storeHouse`）；為保障跨端一致性與使用者資產安全，宿主僅執行純資料介面與受控 JS 沙箱，不執行外部 `jar`/`spider` 原生位元組碼。嚴格的網域白名單（`network.origins`）、獨立加密 Vault 隔離與零本機檔案存取，不僅為了應用商店合規，更是為了防止惡意腳本竊取其他站點 Cookie/憑證、掃描家庭路由器/NAS 或讀取你的本機私密書庫。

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
| 自訂協定 / 簽章加密 API | [custom-protocol](../templates/custom-protocol/index.js) | 示範 6 組 `host.*` 底層能力（`http`/`storage`/`crypto`/`cookies`/`runtime`/`sleep`）與可見 WebView 驗證 |
| 第三方評分與口碑平台 | [rating-provider](../templates/rating-provider/index.js) | 宣告 `features: ["ratings"]` 與 `lookupRating`，支援 5/10/100 分制、星級分布、巢狀短評與多平台並行彙整 |

在這個目錄用 Node.js 20 或更新版本執行，無需安裝 npm 依賴。先換成獲授權的 HTTPS 網域；範例網址沒有線上服務。

```sh
npm run create -- --template novel-html --id org.example.books \
  --name "自己的書庫" --origin https://books.example.com --out plugins/my-books
# 修改產生目錄中的 manifest.json 和 index.js；在 test/ 新增去識別化回應樣本。
npm run check
npm test
npm run smoke -- plugins/my-books --query="關鍵字"
npm run pack -- plugins/my-books my-books.zip
```

`check` 驗證官方範本，`test` 執行儲存庫測試。`smoke` 對指定目錄做實際連線檢測：清單與語法 → 清單/搜尋 → 詳細資料/封面/目錄 → 閱讀/解析（宣告 `ratings` 時自動執行 `lookupRating`，支援 `--rating-title` / `--rating-year` / `--rating-media`）；聯調本機服務或自建 HTTP 協定堆疊時可加 `--unrestricted`（或 `--no-sandbox`）、`--header` 與 `--cookie`（詳見[第 11 章](https://hi-orbis.github.io/orbis-connector-starter/?lang=zh-TW#unrestricted)與[第 12 章](https://hi-orbis.github.io/orbis-connector-starter/?lang=zh-TW#ratings)）。只執行審閱過的腳本。想先體驗現成範例，可執行 `npm run smoke -- plugins/gutendex --query=Austen`。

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

## 發布自己的訂閱

`npm run market:build` 從 `plugins/` 產生 [index.json](../index.json) 和 [dist/](../dist/) 下的 ZIP；`npm run market:validate` 核對索引、ZIP 結構、清單、大小和 SHA-256。新版本 Orbis 可將相對下載網址解析為訂閱站同目錄的 HTTPS 資源。要給只支援絕對下載網址的版本提供訂閱，建置時傳入 `--base-url`。

- **GitHub Pages（推薦）：** Fork 後在 Pages 中選擇 GitHub Actions；在 Actions 中執行 **Publish connector subscription**。預設分支為 `main` 時，後續更新會自動建置和部署。
- **Cloudflare Pages：** 使用 `npm run market:build -- --site-dir _site` 建置索引和 ZIP；要同時發布文件，再執行 `npm run docs:build -- --site-dir _site`。輸出目錄為 `_site`。
- **訂閱：** 部署後複製實際站點的 `https://…/index.json`，按上面的安裝路徑訂閱。

[部署步驟及自訂網域設定](https://hi-orbis.github.io/orbis-connector-starter/?lang=zh-TW#publish) · [貢獻指南](../CONTRIBUTING.md) · [安全與版權通知](../SECURITY.md)

## App Store / Google Play 審查說明

以下步驟使用官方示範來源。自行架設時請換成自己部署的公開 HTTPS 網址，並在待審建置上按步驟實測。

```text
Orbis 是閱讀器與媒體播放器，不會自動訂閱任何儲存庫。
選用的示範目錄只提供連接器，不含書籍、錄音或登入憑證。

1. 開啟「我的 → 來源管理 → 訂閱來源目錄 → 右上角的儲存庫」。
2. 輸入 https://hi-orbis.github.io/orbis-connector-starter/index.json，點選「訂閱」。
3. 確認「Project Gutenberg 公版经典」的 HTTPS 權限並安裝。
   搜尋 Pride and Prejudice，開啟 Jane Austen 的作品並閱讀一章。
4. 確認「Internet Archive 公版音频」的 HTTPS 權限並安裝。
   搜尋 Pride and Prejudice，開啟 LibriVox 的錄音並播放一章。

步驟 1 至 4 不必登入或購買。各目錄已將這些版本或錄音標示為公版。
OpenSubsonic / Navidrome 為選用項目，需使用者所選音樂伺服器的帳號，審查時不必安裝。
```
