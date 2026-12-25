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

[Developer Notebook](https://hi-orbis.github.io/orbis-connector-starter/?lang=en) · [Changelog v1.4.0](../CHANGELOG.md) · [Agent Skill](https://hi-orbis.github.io/orbis-connector-starter/?lang=en#skill) · [Orbis](https://orbis.4-ox.com/?lang=en) · [AI context](https://hi-orbis.github.io/orbis-connector-starter/llms-full-en.txt) · [Public domain examples](https://hi-orbis.github.io/orbis-connector-starter/index.json) · [Security](../SECURITY.md)

<!-- github-only -->

> **1-Sentence AI Quickstart (Build or Port with AI)**: No need to read the docs first—send `https://github.com/Hi-Orbis/orbis-connector-starter` to **Claude Code, Codex, Cursor, Antigravity, or any AI coding agent**, describe the website, self-hosted API, or media catalog you want to connect, or hand it an existing Python/JS script or custom stream protocol to adapt; it will follow `skills/orbis-plugin-dev/SKILL.md` and the templates (including `templates/custom-protocol/` for custom headers, caching, crypto, or loopback `proxy()`) using your actual target source/script directly to build, test, and package a cross-platform Android/iOS Orbis 0.1 `.zip` plugin.

<!-- /github-only -->

Connect Orbis to a library, media catalog, ratings service or self-hosted service you have permission to use. This standalone SDK includes eight templates (including `custom-protocol` with loopback stream proxy and `rating-provider`), an offline test host covering all seven `host.*` capability groups (including 16 MiB volatile `host.cache`, `sm3`, batch unaligned AES-CTR, `proxy()`, plus account sync & multi-sub-source test harnesses), and tools for publishing your own subscription catalog. Connectors supply data. Orbis handles reading, playback and progress.

<a id="whats-new"></a>

## What’s New (v1.4.0 · Orbis v1.0.0 and later)

- **Unified in-reader paragraph, chapter & manga page comments protocol (Way 1)**: Adds `"paragraphComments"` and `"pageComments"` to `manifest.features`, optional `commentSummary({ itemId, chapterId })` returning `{ chapterCount?, paragraphs?, pages? }`, optional `paraId` / `pageId` (≤ 128 chars, deterministic 0-based text-paragraph fallback `"0"`, `"1"`, … skipping image blocks), inline `commentCount`, and top-level `chapterCommentCount` on `read()`, plus `paraId` / `paraIndex` / `pageId` / `pageIndex` scope fields on `reviews`, `postReview`, and `likeReview` with `resolveParagraphIds()`, `createReaderCommentsTestHarness()`, and `smoke.mjs --probe-comments`.
- **Universal account collections, scoped state sync & contextual item actions (v1.3.0)**: Supports `accountCollections` / `mutateCollection`, `accountSync` / `accountSync:<scope>` + `syncAccountState` (automatically suppressed in private mode), and `itemActions` / `runItemAction` (15 allowlisted icons, `confirmText`/`confirm`, and up to 64-option `picker` dialogs).
- **Multi-sub-source isolation, source-switching metadata & Discover `role: 'line'` (v1.3.0)**: Declare `subSources` (`scopeKey`, `origin`) for strict per-sub-source vault isolation, emit `subSourceId` and source-switching metadata, bind `settings()` `role: 'line'` to Discover, and handle multi-dimensional `search()` `filter` / `field` / `authorId` / `tagId`.
- **Backward compatibility & full notes**: 100% backward compatible with existing `0.1` plugins; connectors using v1.4.0 reader-comments APIs should note **Orbis `v1.0.0+`** (v1.3.0 account APIs require `v0.1.3+`, `host.cache` / `sm3` / `proxy()` require `v0.1.2+`). See [CHANGELOG.md](../CHANGELOG.md).

## Subscribe and install in Orbis

Go to Me → Source Management → Source Directory → Repositories (top right). Enter an HTTPS `index.json` URL or `owner/repo`, then tap Subscribe. Choose a connector, review its HTTPS permissions and install it. You can also import several at once.

Use this public domain demo catalog, or substitute your own deployment URL:

```text
https://hi-orbis.github.io/orbis-connector-starter/index.json
```

Subscribing adds the catalog only; you confirm each connector's domains when installing it. Already have a local `.zip`? Choose Me → Source Management → Install Plugin, select the file and confirm its permissions. Catalog subscriptions are free, and each source sets its own account and access requirements. Orbis also natively imports standard CMS VOD endpoints (`type: 0` XML / `type: 1` JSON, `/provide/vod/`) and pure-data single/multi-repo media manifests (`sites` / `lives` / `urls` / `storeHouse`), running a consistent JS runtime across Android and iOS (scoping network requests to `network.origins` with isolated per-plugin encrypted sessions and no local filesystem access by default, with an opt-in relaxed network mode for self-hosted services and custom HTTP protocols).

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
| Custom protocol / signed encrypted API & loopback stream proxy | [custom-protocol](../templates/custom-protocol/index.js) | Demonstrates all 7 `host.*` groups (`host.cache` 16 MiB zero-copy byte handles, `responseCacheKey`, `sm3`, batch unaligned AES-CTR) and the universal loopback `proxy()` hook |
| Third-party ratings & reviews platform | [rating-provider](../templates/rating-provider/index.js) | Declares `features: ["ratings"]` and `lookupRating` for 5/10/100 scales, star distributions, nested reviews and concurrent multi-provider aggregation |

Run from the repository root with Node.js 20 or later. No npm dependencies are needed. Replace the example domain with your actual target origin when creating a local plugin; the example has no live service.

```sh
npm run create -- --template novel-html --id org.example.books \
  --name "My library" --origin https://books.example.com --out plugins/my-books
# Edit manifest.json and index.js, then add sanitized fixtures under test/.
npm run check
npm test
npm run smoke -- plugins/my-books --query="sea"
npm run pack -- plugins/my-books my-books.zip
```

`check` validates the official templates. `test` runs the repository tests. `smoke` makes live requests for the selected connector: manifest and syntax → listing/search → details, cover and contents → reading or stream resolution (automatically probing `HEAD` / `Range` and `releaseAfterSend` when a source declares `proxy`, and checking `lookupRating` with `--rating-title` / `--rating-year` / `--rating-media` / `--proxy-path` when applicable). Pass `--unrestricted` (or `--no-sandbox`), `--header` and `--cookie` to test local services or custom HTTP stacks (see [chapter 11](https://hi-orbis.github.io/orbis-connector-starter/?lang=en#unrestricted) and [chapter 12](https://hi-orbis.github.io/orbis-connector-starter/?lang=en#ratings)). Run only reviewed scripts. To try a working example, run `npm run smoke -- plugins/gutendex --query=Austen`.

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

## Develop faster with the Agent Skill

This repository ships a ready-to-use Agent Skill [`orbis-plugin-dev`](../skills/orbis-plugin-dev/SKILL.md) and compact API reference [`api-cheatsheet.md`](../skills/orbis-plugin-dev/references/api-cheatsheet.md) covering all 8 templates, `Plugin` / `Feature` / `host.*` APIs (including `host.cache`, `sm3`, batch unaligned AES-CTR and loopback `proxy()`), advanced workflows (grouped filters, manga tile transforms, live danmaku & emotes, nested replies, multi-platform ratings, sign-in & verification), offline unit tests and local smoke testing.

You can copy `SKILL.md` in one click from the [Agent Skill section of the Developer Notebook](https://hi-orbis.github.io/orbis-connector-starter/?lang=en#skill), or download [orbis-plugin-dev-skill.zip](https://hi-orbis.github.io/orbis-connector-starter/orbis-plugin-dev-skill.zip) and unzip it into your coding assistant's skills directory:

```sh
curl -fsSL https://hi-orbis.github.io/orbis-connector-starter/orbis-plugin-dev-skill.zip -o orbis-plugin-dev-skill.zip
unzip -o orbis-plugin-dev-skill.zip -d ~/.claude/skills/   # also works for ~/.codex/skills/, .cursor/skills/, .agents/skills/
```

## Publish your own catalog

`npm run market:build` builds [index.json](../index.json) and the ZIPs in [dist/](../dist/) from `plugins/`. `npm run market:validate` checks the index, ZIP structure, manifests, sizes and SHA-256 values. Recent Orbis versions resolve relative download paths against the HTTPS catalog directory. Pass `--base-url` at build time for clients that require absolute URLs.

- **GitHub Pages (recommended):** Fork the repository, choose GitHub Actions under Pages and run **Publish connector subscription** in Actions. With `main` as the default branch, future updates deploy automatically.
- **Cloudflare Pages:** Run `npm run market:build -- --site-dir _site`, then `npm run docs:build -- --site-dir _site` to include the handbook. Set the output directory to `_site`.
- **Subscribe:** Use your deployed `https://…/index.json` and follow the installation steps above.

[Deployment and custom domains](https://hi-orbis.github.io/orbis-connector-starter/?lang=en#publish) · [Contributing](../CONTRIBUTING.md) · [Security and copyright](../SECURITY.md)

## Notice & Disclaimer

- This repository provides a neutral, cross-platform client extension specification, developer tooling, and starter templates (similar to a general RSS / OPDS / OpenSubsonic client SDK). It does not host or bundle third-party site content or commercial site connectors.
- Public documentation, built-in templates, and repository-level tests in this starter repo use `example.com` placeholders and synthetic fixture data. When building or adapting your own local connector, self-hosted service, or existing script, substitute your actual target origins and protocol logic directly.
- Connectors run locally on the user's device; extensions and subscription catalogs authored, installed, or distributed by developers or third parties remain the responsibility of their respective authors and users under applicable terms and access permissions, with no affiliation with or endorsement by this open-source project. For security or rights notices, see [SECURITY.md](../SECURITY.md).
