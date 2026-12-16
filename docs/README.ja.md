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

[開発者ノート](https://hi-orbis.github.io/orbis-connector-starter/?lang=ja) · [Orbis 公式サイト](https://orbis.4-ox.com/?lang=ja) · [AI 用資料](https://hi-orbis.github.io/orbis-connector-starter/llms-full-ja.txt) · [パブリックドメインのサンプル](https://hi-orbis.github.io/orbis-connector-starter/index.json) · [セキュリティ](../SECURITY.md)

利用許可のある電子図書館、映像・音楽カタログ、自前のサーバーを Orbis に接続できます。この SDK には 6 種類のテンプレート、オフラインのテスト用ホスト、配信用カタログのビルドツールが含まれます。コネクターはデータを提供し、閲覧・再生や進捗の管理は Orbis が担います。

## Orbis でカタログを購読し、インストールする

マイページ → ソース管理 → ソース一覧 → 右上の「リポジトリ」を開きます。HTTPS の `index.json` URL または `owner/repo` を入力して「購読」をタップします。コネクターを選び、接続先の HTTPS ドメインを確認してインストールします。一括インポートも可能です。

公式のサンプルカタログはこちらです。自分で公開した場合は、その URL に置き換えます。

```text
https://hi-orbis.github.io/orbis-connector-starter/index.json
```

購読するとカタログだけが追加されます。接続先はインストール時に個別に確認します。手元に `.zip` があれば「マイページ → ソース管理 → プラグインをインストール」でファイルを選び、権限を確認してください。カタログの購読は無料ですが、接続先のアカウント要件や利用条件は引き続き適用されます。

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
| 10 分で最初の作品を開く | [6 種類のテンプレートと手順](https://hi-orbis.github.io/orbis-connector-starter/?lang=ja#start) · [機能一覧](https://hi-orbis.github.io/orbis-connector-starter/?lang=ja#features) |
| ページや API のデータを読む | [セレクター、JSON、SSR、GBK](https://hi-orbis.github.io/orbis-connector-starter/?lang=ja#data) |
| ログインや再生に対応する | [WebView・フォーム・QR ログイン](https://hi-orbis.github.io/orbis-connector-starter/?lang=ja#login) · [ミラー・再生経路・試聴](https://hi-orbis.github.io/orbis-connector-starter/?lang=ja#lines) · [暗号処理と同期歌詞](https://hi-orbis.github.io/orbis-connector-starter/?lang=ja#lyrics) |
| 動作を確認して配布する | [テストとトラブル対処](https://hi-orbis.github.io/orbis-connector-starter/?lang=ja#test) · [カタログの公開](https://hi-orbis.github.io/orbis-connector-starter/?lang=ja#publish) · [単一 .js ファイルとの互換性](https://hi-orbis.github.io/orbis-connector-starter/?lang=ja#compat) |
| フィールドやメソッドを調べる | [Orbis 0.1 型定義](../sdk/fanfan.d.ts) · [テスト用ホスト](../sdk/host-helpers.mjs) · [MIT](../LICENSE) |

SDK のコード、テンプレート、開発者ガイドは [MIT ライセンス](../LICENSE) で公開されています。Orbis の名称、ロゴ、およびクライアントソフトウェアは Orbis に帰属し、MIT ライセンスによる商標権の許諾は含まれません。

## 10 分でコネクターを作る

| 接続先の形式 | テンプレート | 閲覧・再生方法 |
| --- | --- | --- |
| 連載の HTML や章ごとの JSON | [novel-html](../templates/novel-html/index.js) または [novel](../templates/novel/index.js) | 章ごとに段落と挿絵を順番に表示 |
| 1 冊分の EPUB / TXT | [novel-ebook](../templates/novel-ebook/index.js) | 版ごとに目次を作成。`read` が `kind: 'ebook'` を返し、ネイティブリーダーで開く |
| ページごとの画像 | [manga](../templates/manga/index.js) | ページ順に読む |
| 映像や音声のストリーム | [video](../templates/video/index.js) または [audio](../templates/audio/index.js) | 話や曲を選んで再生 |

リポジトリのルートで Node.js 20 以上を使います。npm の依存パッケージは不要です。例の URL にサービスはないため、許可された HTTPS オリジンに置き換えます。

```sh
npm run create -- --template novel-html --id org.example.books \
  --name "私の書庫" --origin https://books.example.com --out plugins/my-books
# manifest.json と index.js を編集し、機密情報を除いた応答例を test/ に追加
npm run check
npm test
npm run smoke -- plugins/my-books --query="海"
npm run pack -- plugins/my-books my-books.zip
```

`check` は公式テンプレートを検証し、`test` はリポジトリのテストを実行します。`smoke` は指定したコネクターを実際の接続先で検証します。順序はマニフェストと構文 → 一覧・検索 → 詳細・表紙・目次 → 閲覧・再生先の解決です。実行前に必ずコードを確認してください。既存の例は `npm run smoke -- plugins/gutendex --query=Austen` で試せます。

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

## 自分のカタログを公開する

`npm run market:build` で `plugins/` から [index.json](../index.json) と [dist/](../dist/) 内の ZIP を生成します。`npm run market:validate` はインデックス、ZIP 構造、マニフェスト、サイズ、SHA-256 を検証します。新しい Orbis は相対 URL をカタログと同じ HTTPS ディレクトリから解決します。絶対 URL が必要な旧版にも配布する場合はビルド時に `--base-url` を指定します。

- **GitHub Pages（推奨）：** フォーク後、Pages で GitHub Actions を選び、Actions から **Publish connector subscription** を実行します。既定ブランチが `main` なら以降は更新時に自動でデプロイされます。
- **Cloudflare Pages：** `npm run market:build -- --site-dir _site` を実行します。開発者ノートも公開する場合は `npm run docs:build -- --site-dir _site` を続けます。出力先は `_site` です。
- **購読：** 公開後の `https://…/index.json` をコピーし、冒頭の手順で購読します。

[デプロイと独自ドメイン](https://hi-orbis.github.io/orbis-connector-starter/?lang=ja#publish) · [コントリビューション](../CONTRIBUTING.md) · [セキュリティと著作権](../SECURITY.md)

## App Store / Google Play の審査用メモ

公式のサンプルを使う手順です。自前で公開した場合は公開 HTTPS URL に差し替え、審査対象のビルドで確認してください。

```text
Orbis はリーダー兼メディアプレーヤーです。自動で購読するリポジトリはありません。
任意のテスト用カタログはコネクターのみを提供し、書籍・録音・認証情報は含みません。

1. マイページ → ソース管理 → ソース一覧 → 右上の「リポジトリ」を開きます。
2. https://hi-orbis.github.io/orbis-connector-starter/index.json を入力し「購読」をタップします。
3. 「Project Gutenberg 公版经典」の HTTPS 権限を確認してインストールします。
   Pride and Prejudice を検索し、Jane Austen の作品を開いて 1 章読みます。
4. 「Internet Archive 公版音频」の HTTPS 権限を確認してインストールします。
   Pride and Prejudice を検索し、LibriVox の朗読を 1 章再生します。

手順 1～4 にログインや購入は不要です。各版や録音にはカタログでパブリックドメインと
表示されています。OpenSubsonic / Navidrome は任意で、選んだ音楽サーバーのアカウントが
必要ですが、審査には使いません。
```
