<!-- github-only -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../assets/hero-dark.svg">
  <img src="../assets/hero-light.svg" width="100%" alt="Orbis Open Connector SDK">
</picture>

[简体中文](../README.md) · [繁體中文](README.zh-TW.md) · **English** · [日本語](README.ja.md) · [한국어](README.ko.md)

<p align="center">
  <a href="https://github.com/hi-orbis/orbis-connector-starter/actions/workflows/validate.yml">Validate CI ↗</a> ·
  <a href="https://github.com/hi-orbis/orbis-connector-starter/actions/workflows/publish.yml">Pages ↗</a>
</p>
<!-- /github-only -->

[Developer Notebook](https://hi-orbis.github.io/orbis-connector-starter/?lang=en) · [Orbis](https://orbis.4-ox.com/?lang=en) · [AI context](https://hi-orbis.github.io/orbis-connector-starter/llms-full-en.txt) · [Public domain examples](https://hi-orbis.github.io/orbis-connector-starter/index.json) · [Security](../SECURITY.md)

Connect Orbis to a library, media catalog, ratings service or self-hosted service you have permission to use. This standalone SDK includes eight templates (including `custom-protocol` and `rating-provider`), an offline test host covering all six `host.*` capability groups, and tools for publishing your own subscription catalog. Connectors supply data. Orbis handles reading, playback and progress.

## Subscribe and install in Orbis

Go to Me → Source Management → Source Directory → Repositories (top right). Enter an HTTPS `index.json` URL or `owner/repo`, then tap Subscribe. Choose a connector, review its HTTPS permissions and install it. You can also import several at once.

Use this public domain demo catalog, or substitute your own deployment URL:

```text
https://hi-orbis.github.io/orbis-connector-starter/index.json
```

Subscribing adds the catalog only. Check the domains for each connector when you install it. Already have a local `.zip`? Choose Me → Source Management → Install Plugin, select the file and confirm its permissions. Catalog subscriptions are free. Each source still sets its own account and access requirements. Orbis also natively imports authorized standard CMS VOD endpoints (`type: 0` XML / `type: 1` JSON, `/provide/vod/`) and pure-data single/multi-repo media manifests (`sites` / `lives` / `urls` / `storeHouse`). For cross-platform consistency and user asset safety, the host runs only pure-data endpoints and sandboxed JS plugins—never external `jar`/`spider` native bytecode. Strict origin allowlists (`network.origins`), isolated encrypted Vault storage and zero local-file access exist not just for store review, but to stop scripts from stealing cookies or credentials from other sites, scanning home routers or NAS devices, or reading your private local library.

## Three connectors included in this kit

| Connector | What you can do | Requirements |
| --- | --- | --- |
| [Project Gutenberg classics](../plugins/gutendex/) | Find editions in the US public domain. The contents list puts complete EPUBs first, followed by chapters split from plain text or HTML. | No account |
| [Internet Archive audio](../plugins/archive-audio/) | Browse LibriVox audiobooks and Musopen classical recordings explicitly marked as public domain. Open a track to play it. | No account |
| [OpenSubsonic / Navidrome](../plugins/subsonic/) | Browse your authorized music server, play albums, playlists or tracks and read server-supplied lyrics. | Server account or the [official Navidrome demo](https://navidrome.org/demo/) |

These connectors become active in Orbis only after you import them. The ZIP files contain code and manifests, not books, recordings or credentials. Check the catalog notice and the rules in your region for each edition or recording before distribution. The author's or composer's dates alone cannot establish its status.

## Find your starting point

| Goal | Read |
| --- | --- |
| Open your first item in ten minutes | [Eight templates and quick start](https://hi-orbis.github.io/orbis-connector-starter/?lang=en#start) · [Feature matrix](https://hi-orbis.github.io/orbis-connector-starter/?lang=en#features) |
| Read web pages or APIs | [Selectors, JSON, SSR and GBK](https://hi-orbis.github.io/orbis-connector-starter/?lang=en#data) |
| Add accounts and playback | [WebView, QR & verification drawer](https://hi-orbis.github.io/orbis-connector-starter/?lang=en#login) · [Mirrors, live streams & vertical video](https://hi-orbis.github.io/orbis-connector-starter/?lang=en#lines) · [Cryptography and synced lyrics](https://hi-orbis.github.io/orbis-connector-starter/?lang=en#lyrics) |
| Test and distribute | [Testing and diagnostics](https://hi-orbis.github.io/orbis-connector-starter/?lang=en#test) · [Publish a catalog](https://hi-orbis.github.io/orbis-connector-starter/?lang=en#publish) · [Single-file .js compatibility](https://hi-orbis.github.io/orbis-connector-starter/?lang=en#compat) · [Standard CMS VOD & pure-data manifests](https://hi-orbis.github.io/orbis-connector-starter/?lang=en#cms-vod) · [Unrestricted mode & custom request client](https://hi-orbis.github.io/orbis-connector-starter/?lang=en#unrestricted) · [Universal multi-platform ratings](https://hi-orbis.github.io/orbis-connector-starter/?lang=en#ratings) |
| Look up field and method signatures | [Orbis 0.1 types](../sdk/fanfan.d.ts) · [Offline test host](../sdk/host-helpers.mjs) · [MIT](../LICENSE) |

SDK code, templates and the developer handbook are open-sourced under the [MIT License](../LICENSE); the Orbis name, emblem and client software are proprietary to Orbis and no trademark rights are granted under MIT.

## Build a connector in ten minutes

| Source | Template | Result |
| --- | --- | --- |
| Serialized HTML or chapter JSON | [novel-html](../templates/novel-html/index.js) or [novel](../templates/novel/index.js) | Paragraphs and illustrations in reading order |
| Whole EPUB or TXT files | [novel-ebook](../templates/novel-ebook/index.js) | One entry per edition. `read` returns `kind: 'ebook'` and the native reader opens the file. |
| Page images | [manga](../templates/manga/index.js) | Pages in order |
| Video, live or audio streams | [video](../templates/video/index.js) or [audio](../templates/audio/index.js) | Episodes, live streams (with live danmaku & portrait metadata) or tracks |
| Custom protocol / signed encrypted API | [custom-protocol](../templates/custom-protocol/index.js) | Demonstrates all 6 `host.*` groups (`http`/`storage`/`crypto`/`cookies`/`runtime`/`sleep`) and visible WebView verification |
| Third-party ratings & reviews platform | [rating-provider](../templates/rating-provider/index.js) | Declares `features: ["ratings"]` and `lookupRating` for 5/10/100 scales, star distributions, nested reviews and concurrent multi-provider aggregation |

Run from the repository root with Node.js 20 or later. No npm dependencies are needed. Replace the example domain with an authorized HTTPS origin; the example has no live service.

```sh
npm run create -- --template novel-html --id org.example.books \
  --name "My library" --origin https://books.example.com --out plugins/my-books
# Edit manifest.json and index.js, then add sanitized fixtures under test/.
npm run check
npm test
npm run smoke -- plugins/my-books --query="sea"
npm run pack -- plugins/my-books my-books.zip
```

`check` validates the official templates. `test` runs the repository tests. `smoke` makes live requests for the selected connector: manifest and syntax → listing/search → details, cover and contents → reading or stream resolution (and automatically checks `lookupRating` with `--rating-title` / `--rating-year` / `--rating-media` when `ratings` is declared). Pass `--unrestricted` (or `--no-sandbox`), `--header` and `--cookie` to test local services or custom HTTP stacks (see [chapter 11](https://hi-orbis.github.io/orbis-connector-starter/?lang=en#unrestricted) and [chapter 12](https://hi-orbis.github.io/orbis-connector-starter/?lang=en#ratings)). Run only reviewed scripts. To try a working example, run `npm run smoke -- plugins/gutendex --query=Austen`.

## Draft a connector with AI

1. **Chat:** Choose “Copy AI prompt” in the notebook, or send `llms-full-en.txt` and sanitized HTML or JSON samples to ChatGPT, Claude or DeepSeek.
2. **Coding assistant:** Open the repository in Cursor, Claude Code or Codex. If your assistant does not load [AGENTS.md](../AGENTS.md) automatically, attach it.
3. **Command line:** Use `npm run ai:create` to generate a draft and offline tests from samples.

Run `npm run docs:build` and open `_docs/index.html?lang=en` in a browser to read and copy prompts offline.

From the desktop SDK directory, substitute your model and URL below. Set `ORBIS_AI_API_KEY` or the provider's `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` or `GEMINI_API_KEY` in your environment. The provider receives your samples, URLs and notes directly. Use only authorized, sanitized data.

```sh
npm run ai:create -- --id org.example.books --name "My library" --type novel \
  --url https://books.example.com --sample ./public-sample.html \
  --prompt "Use chapter titles and links from the contents list" --provider openai --model YOUR_MODEL --out ./my-books
```

`--sample` accepts a local file or page URL. `--type` accepts novel, comic, video or audio. Choose openai, anthropic or gemini as the protocol. For compatible endpoints, set `--base-url`. Send a service only its own key, and only if you trust it.

The generator limits network permissions to the target site and checks the manifest and JS syntax before writing files. Review `my-books/index.js` (`main.js` points to this SDK entry) and `test/fixtures/routes.json`. Run `node --test my-books/test/smoke.test.mjs` to exercise search, details, chapters and reading or playback. Generation never runs the model's code. The offline host is not a security sandbox. When satisfied, package with `npm run pack -- my-books`.

The in-app assistant produces only declarative JSON selection rules that you can preview against samples. Generate executable JavaScript on the desktop, then review, test and package it there.

## Publish your own catalog

`npm run market:build` builds [index.json](../index.json) and the ZIPs in [dist/](../dist/) from `plugins/`. `npm run market:validate` checks the index, ZIP structure, manifests, sizes and SHA-256 values. Recent Orbis versions resolve relative download paths against the HTTPS catalog directory. Pass `--base-url` at build time for clients that require absolute URLs.

- **GitHub Pages (recommended):** Fork the repository, choose GitHub Actions under Pages and run **Publish connector subscription** in Actions. With `main` as the default branch, future updates deploy automatically.
- **Cloudflare Pages:** Run `npm run market:build -- --site-dir _site`, then `npm run docs:build -- --site-dir _site` to include the handbook. Set the output directory to `_site`.
- **Subscribe:** Use your deployed `https://…/index.json` and follow the installation steps above.

[Deployment and custom domains](https://hi-orbis.github.io/orbis-connector-starter/?lang=en#publish) · [Contributing](../CONTRIBUTING.md) · [Security and copyright](../SECURITY.md)

## App Store / Google Play review notes

These steps use the official demo catalog. For self-hosting, substitute your public HTTPS URL. Test the steps on the build under review.

```text
Orbis is a reader and media player. It does not subscribe to repositories
automatically. The optional demo catalog provides connectors only. It
includes no books, recordings or credentials.

1. Open Me → Source Management → Source Directory → Repositories (top right).
2. Enter https://hi-orbis.github.io/orbis-connector-starter/index.json and tap Subscribe.
3. Install “Project Gutenberg 公版经典” and review its HTTPS permissions.
   Search for Pride and Prejudice, open the Jane Austen result and read a chapter.
4. Install “Internet Archive 公版音频” and review its HTTPS permissions.
   Search for Pride and Prejudice, open a LibriVox result and play a chapter.

Steps 1–4 require no sign-in or purchase. The catalogs identify these editions
or recordings as public domain. The optional OpenSubsonic / Navidrome connector
requires a user-selected music server account. It is not needed for review.
```
