<!-- github-only -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../assets/hero-dark.svg">
  <img src="../assets/hero-light.svg" width="100%" alt="Orbis Open Connector SDK">
</picture>

[简体中文](../README.md) · [繁體中文](README.zh-TW.md) · [English](README.en.md) · **日本語** · [한국어](README.ko.md)

<p align="center">
  <a href="https://github.com/hi-orbis/orbis-connector-starter/actions/workflows/validate.yml">Validate CI ↗</a> ·
  <a href="https://github.com/hi-orbis/orbis-connector-starter/actions/workflows/publish.yml">Pages ↗</a>
</p>
<!-- /github-only -->

[開発者ノート](https://hi-orbis.github.io/orbis-connector-starter/?lang=ja) · [変更履歴 v1.4.0](../CHANGELOG.md) · [Agent Skill](https://hi-orbis.github.io/orbis-connector-starter/?lang=ja#skill) · [Orbis 公式サイト](https://orbis.4-ox.com/?lang=ja) · [AI 用資料](https://hi-orbis.github.io/orbis-connector-starter/llms-full-ja.txt) · [パブリックドメインのサンプル](https://hi-orbis.github.io/orbis-connector-starter/index.json) · [セキュリティ](../SECURITY.md)

<!-- github-only -->

> **AI かんたん入門（新規作成・スクリプト移植）**：ドキュメントを全部読まなくても大丈夫です。`https://github.com/Hi-Orbis/orbis-connector-starter` を **Claude Code、Codex、Cursor、Antigravity などの AI Agent** に渡し、接続したいサイト・自前 API・メディアカタログを伝えるか、既存の Python/JS スクリプトや独自ストリーム規約の移植を依頼するだけで、`skills/orbis-plugin-dev/SKILL.md` とテンプレート（独自プロトコル・ローカル配信代理は `templates/custom-protocol/`）に沿って実際の対象ソース／スクリプトから Android/iOS 共通の Orbis 0.1 `.zip` プラグインを自動生成・テスト・パッケージ化できます。

<!-- /github-only -->

利用許可のある電子図書館、映像・音楽カタログ、評価プラットフォーム、自前のサーバーを Orbis に接続できます。この SDK には 8 種類のテンプレート（ループバック配信プロキシ対応 `custom-protocol` と `rating-provider` を含む）、7 グループの `host.*` 基盤 API（16 MiB 揮発メモリキャッシュ `host.cache`・`sm3`・非整列一括 AES-CTR・`proxy()`・アカウント同期/マルチサブソース分離ハーネスを含む）を備えたオフラインテスト用ホスト、配信用カタログのビルドツールが含まれます。コネクターはデータを提供し、閲覧・再生や進捗の管理は Orbis が担います。

<a id="whats-new"></a>

## 最新アップデート（v1.4.0 · Orbis v1.0.0 以降対応）

- **リーダー内段落・章・漫画ページコメント統一規約（Way 1）**：`manifest.features` に `"paragraphComments"`・`"pageComments"` を追加。軽量集計メソッド `commentSummary({ itemId, chapterId })`（`{ chapterCount?, paragraphs?, pages? }`）、`read()` の任意 `paraId`/`pageId`（128 文字以内、省略時は挿絵ブロックを除いた 0 始まり本文段落番号 `"0"`,`"1"`,… へフォールバック）・`commentCount`・`chapterCommentCount`、および `reviews`/`postReview`/`likeReview` の `paraId`/`paraIndex`/`pageId`/`pageIndex` スコープを追加し、`resolveParagraphIds()`・`createReaderCommentsTestHarness()`・`smoke.mjs --probe-comments` を整備。
- **汎用アカウントコレクション・状態同期・項目アクション規約（v1.3.0）**：`accountCollections` / `mutateCollection`、`accountSync` / `accountSync:<scope>` + `syncAccountState`（プライバシーモード時は自動遮断）、`itemActions` / `runItemAction`（15 種アイコン・`confirmText`/`confirm`・最大 64 選択肢 `picker`）に対応。
- **マルチサブソース分離・切替メタデータと「発見」経路連動（v1.3.0）**：`subSources`（`scopeKey`/`origin`）による認証分離と `subSourceId`/切替メタデータ、`settings()` の `role: 'line'`、`search()` の `filter`/`field`/`authorId`/`tagId` 契約を提供。
- **後方互換性と詳細**：既存の `0.1` プラグインと 100% 後方互換です。段落・ページコメント規約を使うプラグインは **Orbis `v1.0.0+`**（アカウント拡張は `v0.1.3+`、`host.cache`/`sm3`/`proxy()` は `v0.1.2+`）を明記してください。詳細は [CHANGELOG.md](../CHANGELOG.md) を参照。

## Orbis でカタログを購読し、インストールする

マイページ → ソース管理 → ソース一覧 → 右上の「リポジトリ」を開きます。HTTPS の `index.json` URL または `owner/repo` を入力して「購読」をタップします。コネクターを選び、接続先の HTTPS ドメインを確認してインストールします。一括インポートも可能です。

公式のサンプルカタログはこちらです。自分で公開した場合は、その URL に置き換えます。

```text
https://hi-orbis.github.io/orbis-connector-starter/index.json
```

購読するとカタログだけが追加され、インストール時に接続先ドメインを個別に確認します。手元に `.zip` があれば「マイページ → ソース管理 → プラグインをインストール」でファイルを選び、権限を確認してください。カタログの購読は無料ですが、接続先のアカウント要件や利用条件は引き続き適用されます。また Orbis は、標準 CMS VOD API（`type: 0` XML / `type: 1` JSON、`/provide/vod/`）や純データの単一・複数リポジトリメディアマニフェスト（`sites` / `lives` / `urls` / `storeHouse`）の直接インポートに対応し、Android と iOS で共通の JS ランタイムを実行します（既定では `network.origins` による通信範囲管理、プラグイン単位の暗号化セッション隔離、ローカルファイル非アクセスで動作し、独自プロトコルや LAN サービス向けには緩和ネットワークモードを任意で有効化できます）。

## SDK に付属する 3 つのコネクター

| コネクター | できること | 利用条件 |
| --- | --- | --- |
| [Project Gutenberg の古典](../plugins/gutendex/) | 米国でパブリックドメインにある版を検索。目次にはまず全巻 EPUB が表示され、テキストや HTML を章に分けて読むこともできます。 | アカウント不要 |
| [Internet Archive の音声](../plugins/archive-audio/) | LibriVox の朗読と、パブリックドメインと明記された Musopen のクラシック録音を探し、曲を選んで再生できます。 | アカウント不要 |
| [OpenSubsonic / Navidrome](../plugins/subsonic/) | 利用許可のある自前の音楽サーバーでアルバム、プレイリスト、曲を再生し、配信される歌詞を表示できます。 | サーバーのアカウントまたは [Navidrome 公式デモ](https://navidrome.org/demo/) |

いずれも自分でインポートして初めて Orbis で有効になります。ZIP に入っているのはコードとマニフェストだけで、書籍・録音・認証情報は含まれません。配布前に、対象地域のルールと各版・各録音の権利表示を確認してください。著者や作曲家の生没年だけでは判断できません。

## 目的別ガイド

| やりたいこと | 参照先 |
| --- | --- |
| 10 分で最初の作品を開く | [8 種類のテンプレートと手順](https://hi-orbis.github.io/orbis-connector-starter/?lang=ja#start) · [機能一覧](https://hi-orbis.github.io/orbis-connector-starter/?lang=ja#features) |
| ページや API のデータを読む | [セレクター、JSON、SSR、GBK](https://hi-orbis.github.io/orbis-connector-starter/?lang=ja#data) |
| ログインや再生に対応する | [WebView・QR・確認ドロワー](https://hi-orbis.github.io/orbis-connector-starter/?lang=ja#login) · [ミラー・ライブ配信・縦長動画](https://hi-orbis.github.io/orbis-connector-starter/?lang=ja#lines) · [暗号処理と同期歌詞](https://hi-orbis.github.io/orbis-connector-starter/?lang=ja#lyrics) |
| 動作を確認して配布する | [テストとトラブル対処](https://hi-orbis.github.io/orbis-connector-starter/?lang=ja#test) · [カタログの公開](https://hi-orbis.github.io/orbis-connector-starter/?lang=ja#publish) · [単一 .js ファイルとの互換性](https://hi-orbis.github.io/orbis-connector-starter/?lang=ja#compat) · [標準 CMS VOD と純データマニフェスト](https://hi-orbis.github.io/orbis-connector-starter/?lang=ja#cms-vod) · [非サンドボックスと独自リクエスト仕様](https://hi-orbis.github.io/orbis-connector-starter/?lang=ja#unrestricted) · [汎用マルチプラットフォーム評価プラグイン](https://hi-orbis.github.io/orbis-connector-starter/?lang=ja#ratings) |
| フィールドやメソッドを調べる | [Orbis 0.1 型定義](../sdk/fanfan.d.ts) · [テスト用ホスト](../sdk/host-helpers.mjs) · [MIT](../LICENSE) |

SDK のコード、テンプレート、開発者ガイドは [MIT ライセンス](../LICENSE) で公開されています。Orbis の名称、ロゴ、およびクライアントソフトウェアは Orbis に帰属し、MIT ライセンスによる商標権の許諾は含まれません。

## 10 分でコネクターを作る

| 接続先の形式 | テンプレート | 閲覧・再生方法 |
| --- | --- | --- |
| 連載の HTML や章ごとの JSON | [novel-html](../templates/novel-html/index.js) または [novel](../templates/novel/index.js) | 章ごとに段落と挿絵を順番に表示 |
| 1 冊分の EPUB / TXT | [novel-ebook](../templates/novel-ebook/index.js) | 版ごとに目次を作成。`read` が `kind: 'ebook'` を返し、ネイティブリーダーで開く |
| ページごとの画像 | [manga](../templates/manga/index.js) | ページ順に読む |
| 映像・ライブ配信・音声ストリーム | [video](../templates/video/index.js) または [audio](../templates/audio/index.js) | 話・ライブ配信（リアルタイム弾幕・縦動画対応）や曲を選んで再生 |
| 独自プロトコル / 署名・暗号化 API とループバック配信プロキシ | [custom-protocol](../templates/custom-protocol/index.js) | 7 グループの `host.*` API（`host.cache` 16 MiB ゼロコピーキャッシュ・`responseCacheKey`・`sm3`・一括非整列 AES-CTR）と汎用ループバック `proxy()` を実装 |
| 外部評価・レビュープラットフォーム | [rating-provider](../templates/rating-provider/index.js) | `features: ["ratings"]` と `lookupRating` を宣言し、5/10/100 尺度・星分布・ネスト返信レビュー・複数プラットフォーム並列集約に対応 |

リポジトリのルートで Node.js 20 以上を使います。npm の依存パッケージは不要です。ローカルプラグイン作成時は例の URL を実際の接続先オリジンに置き換えてください（例の URL にサービスはありません）。

```sh
npm run create -- --template novel-html --id org.example.books \
  --name "私の書庫" --origin https://books.example.com --out plugins/my-books
# manifest.json と index.js を編集し、機密情報を除いた応答例を test/ に追加
npm run check
npm test
npm run smoke -- plugins/my-books --query="海"
npm run pack -- plugins/my-books my-books.zip
```

`check` は公式テンプレートを検証し、`test` はリポジトリのテストを実行します。`smoke` は指定したコネクターを実際の接続先で検証します。順序はマニフェストと構文 → 一覧・検索 → 詳細・表紙・目次 → 閲覧・再生先の解決で、`proxy` 宣言時は `HEAD` / `Range` と `releaseAfterSend` を自動検証し、`ratings` 宣言時は `--rating-title` / `--rating-year` / `--rating-media` / `--proxy-path` にも対応します。ローカルサービスや独自 HTTP プロトコルの結合確認には `--unrestricted`（または `--no-sandbox`）・`--header`・`--cookie` を併用できます（[第 11 章](https://hi-orbis.github.io/orbis-connector-starter/?lang=ja#unrestricted)・[第 12 章](https://hi-orbis.github.io/orbis-connector-starter/?lang=ja#ratings)参照）。実行前に必ずコードを確認してください。既存の例は `npm run smoke -- plugins/gutendex --query=Austen` で試せます。

## AI で下書きを作る

1. **チャット：** 開発者ノートで「AI プロンプトをコピー」を押すか、`llms-full-ja.txt` と機密情報を除いた HTML / JSON のサンプルを ChatGPT、Claude、DeepSeek などに渡します。
2. **コーディング支援：** Cursor、Claude Code、Codex などでリポジトリを開きます。[AGENTS.md](../AGENTS.md) が自動で読み込まれない場合は手動で指定します。
3. **コマンドライン：** `npm run ai:create` でサンプルから下書きとオフラインテストを生成します。

`npm run docs:build` を実行し、ブラウザーで `_docs/index.html?lang=ja` を開けばオフラインでも閲覧とコピーができます。

デスクトップの SDK ディレクトリで、モデル名と URL を変更して実行します。環境変数 `ORBIS_AI_API_KEY` またはサービスに対応する `OPENAI_API_KEY`、`ANTHROPIC_API_KEY`、`GEMINI_API_KEY` を設定してください。サンプル、URL、メモは選択したサービスへ直接送られます。利用許可があり、機密情報を除いたものだけを使います。

```sh
npm run ai:create -- --id org.example.books --name "私の書庫" --type novel \
  --url https://books.example.com --sample ./public-sample.html \
  --prompt "目次から章のタイトルとリンクを取得" --provider openai --model YOUR_MODEL --out ./my-books
```

`--sample` にはファイルかページ URL、`--type` には novel、comic、video、audio を指定します。プロトコルは openai、anthropic、gemini から選べます。互換サービスの API は `--base-url` で指定し、信頼できる宛先にそのサービス専用のキーだけを送ってください。

生成ツールは通信先を対象サイトに限定し、書き込み前にマニフェストと JS 構文を検証します。`my-books/index.js`（`main.js` の参照先）と `test/fixtures/routes.json` を確認し、`node --test my-books/test/smoke.test.mjs` で検索・詳細・目次・閲覧または再生をテストします。生成中にコードは実行されません。オフラインホストは安全な隔離環境ではありません。確認後に `npm run pack -- my-books` でパッケージ化します。

アプリ内のアシスタントが生成するのは、サンプルでプレビューできる宣言的な JSON 選択ルールだけです。実行可能な JavaScript はデスクトップで生成し、レビュー、テスト、パッケージ化を行います。

## Agent Skill で素早く開発する

このリポジトリには標準 Agent Skill [`orbis-plugin-dev`](../skills/orbis-plugin-dev/SKILL.md) と早見表 [`api-cheatsheet.md`](../skills/orbis-plugin-dev/references/api-cheatsheet.md) を同梱しています。8 種類のテンプレート作成、全 `Plugin` / `Feature` / `host.*` API（`host.cache`・`sm3`・一括非整列 AES-CTR・ループバック `proxy()` を含む）、応用機能（大規模フィルター、漫画タイル復元、ライブ弾幕・スタンプ、ネスト返信、マルチプラットフォーム評価、ログインと確認フロー）、オフラインテストとスモークテストの手順をまとめています。

[開発者ノートの Agent Skill セクション](https://hi-orbis.github.io/orbis-connector-starter/?lang=ja#skill)から `SKILL.md` をワンクリックでコピーするか、[orbis-plugin-dev-skill.zip](https://hi-orbis.github.io/orbis-connector-starter/orbis-plugin-dev-skill.zip) をダウンロードしてお使いのツールの skills ディレクトリへ展開できます。

```sh
curl -fsSL https://hi-orbis.github.io/orbis-connector-starter/orbis-plugin-dev-skill.zip -o orbis-plugin-dev-skill.zip
unzip -o orbis-plugin-dev-skill.zip -d ~/.claude/skills/   # ~/.codex/skills/、.cursor/skills/、.agents/skills/ にも対応
```

## 自分のカタログを公開する

`npm run market:build` で `plugins/` から [index.json](../index.json) と [dist/](../dist/) 内の ZIP を生成します。`npm run market:validate` はインデックス、ZIP 構造、マニフェスト、サイズ、SHA-256 を検証します。新しい Orbis は相対 URL をカタログと同じ HTTPS ディレクトリから解決します。絶対 URL が必要な旧版にも配布する場合はビルド時に `--base-url` を指定します。

- **GitHub Pages（推奨）：** フォーク後、Pages で GitHub Actions を選び、Actions から **Publish connector subscription** を実行します。既定ブランチが `main` なら以降は更新時に自動でデプロイされます。
- **Cloudflare Pages：** `npm run market:build -- --site-dir _site` を実行します。開発者ノートも公開する場合は `npm run docs:build -- --site-dir _site` を続けます。出力先は `_site` です。
- **購読：** 公開後の `https://…/index.json` をコピーし、冒頭の手順で購読します。

[デプロイと独自ドメイン](https://hi-orbis.github.io/orbis-connector-starter/?lang=ja#publish) · [コントリビューション](../CONTRIBUTING.md) · [セキュリティと著作権](../SECURITY.md)

## 利用上の注意と免責事項

- 本リポジトリは、汎用的なクロスプラットフォーム拡張インターフェース仕様、開発ツール、中立なテンプレートを提供します（一般的な RSS / OPDS / OpenSubsonic クライアント SDK と同様の位置づけです）。第三者サイトのコンテンツや商用サイト向けコネクターのホスティング・同梱は行いません。
- 本スターターリポジトリ内の公開ドキュメント、同梱テンプレート、リポジトリテストでは `example.com` のプレースホルダーと合成テストデータを使用しています。ローカルで自身のサービスや既存スクリプト向けコネクターを作成・移植する際は、実際の接続先オリジンとプロトコルロジックをそのまま使用してください。
- コネクターは利用者のローカル端末上で動作します。開発者または第三者が独自に作成・インストール・配布する拡張機能や購読カタログは各作成者・利用者の責任で管理し、適用条件やアクセス権限を尊重してください（本オープンソースプロジェクトとの提携や推奨を示すものではありません）。セキュリティや権利に関する連絡は [SECURITY.md](../SECURITY.md) を参照してください。
