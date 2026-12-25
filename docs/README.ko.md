<!-- github-only -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../assets/hero-dark.svg">
  <img src="../assets/hero-light.svg" width="100%" alt="Orbis Open Connector SDK">
</picture>

[简体中文](../README.md) · [繁體中文](README.zh-TW.md) · [English](README.en.md) · [日本語](README.ja.md) · **한국어**

<p align="center">
  <a href="https://github.com/hi-orbis/orbis-connector-starter/actions/workflows/validate.yml">Validate CI ↗</a> ·
  <a href="https://github.com/hi-orbis/orbis-connector-starter/actions/workflows/publish.yml">Pages ↗</a>
</p>
<!-- /github-only -->

[개발자 노트](https://hi-orbis.github.io/orbis-connector-starter/?lang=ko) · [변경 이력 v1.4.0](../CHANGELOG.md) · [Agent Skill](https://hi-orbis.github.io/orbis-connector-starter/?lang=ko#skill) · [Orbis 공식 사이트](https://orbis.4-ox.com/?lang=ko) · [AI 참고 자료](https://hi-orbis.github.io/orbis-connector-starter/llms-full-ko.txt) · [퍼블릭 도메인 예제](https://hi-orbis.github.io/orbis-connector-starter/index.json) · [보안](../SECURITY.md)

<!-- github-only -->

> **AI 한 문장 빠른 시작 (신규 제작 · 스크립트 이식)**: 문서를 처음부터 다 읽지 않아도 괜찮습니다. `https://github.com/Hi-Orbis/orbis-connector-starter` 링크를 **Claude Code, Codex, Cursor, Antigravity 같은 AI Agent**에 보내고 연결할 사이트·자체 호스팅 API·미디어 카탈로그를 말하거나 기존 Python/JS 스크립트·커스텀 스트림 프로토콜 이식을 맡기면, `skills/orbis-plugin-dev/SKILL.md`와 템플릿(커스텀 프로토콜 및 로컬 스트림 프록시는 `templates/custom-protocol/` 참고)을 바탕으로 실제 대상 소스/스크립트를 그대로 적용해 Android/iOS 공용 Orbis 0.1 `.zip` 플러그인을 자동으로 개발·테스트·패키징해 줍니다.

<!-- /github-only -->

이용 권한이 있는 전자 도서관, 미디어 카탈로그, 평점 플랫폼 또는 직접 운영하는 서버를 Orbis에 연결하세요. 이 독립형 SDK에는 템플릿 8종(루프백 스트림 프록시 지원 `custom-protocol` 및 `rating-provider` 포함), 7개 `host.*` 기본 API 그룹(16 MiB 휘발성 메모리 캐시 `host.cache`, `sm3`, 배치 비정렬 AES-CTR, `proxy()` 및 계정 동기화·다중 서브소스 격리 테스트 하네스 포함)을 갖춘 오프라인 테스트 호스트, 구독 목록 배포 도구가 들어 있습니다. 커넥터는 데이터를 제공하고 Orbis는 읽기, 재생, 진행 상황을 관리합니다.

<a id="whats-new"></a>

## 최신 업데이트 (v1.4.0 · Orbis v1.0.0 이상 호환)

- **리더 문단·장·만화 페이지 댓글 통합 프로토콜 (Way 1)**: `manifest.features`에 `"paragraphComments"`, `"pageComments"`를 추가하고, 경량 요약 메서드 `commentSummary({ itemId, chapterId })`(`{ chapterCount?, paragraphs?, pages? }`), `read()` 블록/페이지의 선택 `paraId`/`pageId`(128자 이하, 생략 시 삽화 블록을 제외한 0-based 본문 문단 번호 `"0"`,`"1"`,…로 자동 폴백)·`commentCount`·`chapterCommentCount`, 그리고 `reviews`/`postReview`/`likeReview`의 `paraId`/`paraIndex`/`pageId`/`pageIndex` 범위와 `resolveParagraphIds()`, `createReaderCommentsTestHarness()`, `smoke.mjs --probe-comments`를 추가했습니다.
- **범용 확장 계정 컬렉션·상태 동기화·항목 액션 프로토콜 (v1.3.0)**: `accountCollections` / `mutateCollection`, `accountSync` / `accountSync:<scope>` + `syncAccountState`(프라이빗 모드 자동 차단), `itemActions` / `runItemAction`(허용 아이콘 15종·`confirmText`/`confirm`·최대 64개 옵션 `picker`)을 지원합니다.
- **다중 서브소스 격리·전환 메타데이터 및 탐색 경로 연동 (v1.3.0)**: `subSources`(`scopeKey`/`origin`) 자격 증명 분리, `subSourceId` 및 소스 전환 메타데이터, `settings()`의 `role: 'line'`과 `search()`의 `filter`/`field`/`authorId`/`tagId` 계약을 제공합니다.
- **하위 호환성 및 전체 기록**: 기존 `0.1` 플러그인과 100% 하위 호환됩니다. v1.4.0 리더 댓글 API를 사용하는 플러그인은 **Orbis `v1.0.0+`**(계정 확장은 `v0.1.3+`, `host.cache`/`sm3`/`proxy()`는 `v0.1.2+`) 요구 사항 표기를 권장합니다. 자세한 내용은 [CHANGELOG.md](../CHANGELOG.md)을 참고하세요.

## Orbis에서 목록 구독 및 설치하기

내 정보 → 소스 관리 → 소스 목록 → 오른쪽 위 ‘저장소’로 이동합니다. HTTPS `index.json` 주소나 `owner/repo`를 입력한 뒤 ‘구독’을 누릅니다. 커넥터를 선택하고 HTTPS 도메인 권한을 검토한 후 설치합니다. 여러 개를 한 번에 가져올 수도 있습니다.

공식 퍼블릭 도메인 예제 목록입니다. 직접 호스팅한다면 배포한 주소로 바꾸세요.

```text
https://hi-orbis.github.io/orbis-connector-starter/index.json
```

구독하면 목록만 추가되며 설치할 때 커넥터의 도메인을 각각 확인합니다. 로컬 `.zip`이 있으면 ‘내 정보 → 소스 관리 → 플러그인 설치’에서 파일을 선택하고 권한을 확인하세요. 목록 구독은 무료이며 각 소스의 계정 및 이용 조건은 그대로 적용됩니다. 또한 Orbis는 표준 CMS VOD API(`type: 0` XML / `type: 1` JSON, `/provide/vod/`)와 순수 데이터 단일·다중 저장소 미디어 매니페스트(`sites` / `lives` / `urls` / `storeHouse`)의 직접 가져오기를 지원하며, Android와 iOS에서 동일한 JS 런타임을 실행합니다(기본 모드에서는 `network.origins`로 통신 범위를 관리하고 플러그인별 암호화 세션을 분리하며 로컬 파일 시스템에 접근하지 않습니다. 커스텀 프로토콜이나 LAN 서비스에는 필요 시 완화 네트워크 모드를 켤 수 있습니다).

## SDK에 포함된 커넥터 3종

| 커넥터 | 기능 | 이용 조건 |
| --- | --- | --- |
| [Project Gutenberg 고전](../plugins/gutendex/) | 미국에서 퍼블릭 도메인에 해당하는 판본을 찾습니다. 목차에는 책 전체를 담은 EPUB이 먼저 나오며 일반 텍스트나 HTML을 장별로 나눠 읽을 수도 있습니다. | 계정 불필요 |
| [Internet Archive 오디오](../plugins/archive-audio/) | LibriVox 오디오북과 퍼블릭 도메인으로 명시된 Musopen 클래식 녹음을 찾아 재생합니다. | 계정 불필요 |
| [OpenSubsonic / Navidrome](../plugins/subsonic/) | 접근 권한이 있는 개인 음악 서버에서 앨범, 재생 목록, 곡을 재생하고 서버가 제공하는 가사를 봅니다. | 서버 계정 또는 [Navidrome 공식 데모](https://navidrome.org/demo/) |

세 커넥터 모두 직접 가져와야 Orbis에서 활성화됩니다. ZIP에는 코드와 매니페스트만 들어 있고 책, 녹음, 계정 정보는 없습니다. 배포 전에는 판본이나 녹음별로 출처의 권리 표시와 대상 지역의 규정을 확인하세요. 저자나 작곡가의 생몰 연도만으로는 판단할 수 없습니다.

## 목적별 안내

| 목표 | 참고 자료 |
| --- | --- |
| 10분 안에 첫 작품 열기 | [템플릿 8종과 빠른 시작](https://hi-orbis.github.io/orbis-connector-starter/?lang=ko#start) · [기능표](https://hi-orbis.github.io/orbis-connector-starter/?lang=ko#features) |
| 웹 페이지 또는 API 읽기 | [선택자, JSON, SSR, GBK](https://hi-orbis.github.io/orbis-connector-starter/?lang=ko#data) |
| 로그인 및 재생 구현 | [WebView·QR·보안 검증 서랍](https://hi-orbis.github.io/orbis-connector-starter/?lang=ko#login) · [미러·라이브·세로 영상](https://hi-orbis.github.io/orbis-connector-starter/?lang=ko#lines) · [암호화와 동기화 가사](https://hi-orbis.github.io/orbis-connector-starter/?lang=ko#lyrics) |
| 테스트 및 배포 | [테스트와 문제 해결](https://hi-orbis.github.io/orbis-connector-starter/?lang=ko#test) · [목록 게시](https://hi-orbis.github.io/orbis-connector-starter/?lang=ko#publish) · [단일 .js 파일 호환성](https://hi-orbis.github.io/orbis-connector-starter/?lang=ko#compat) · [표준 CMS VOD 및 순수 데이터 매니페스트](https://hi-orbis.github.io/orbis-connector-starter/?lang=ko#cms-vod) · [비샌드박스 및 사용자 지정 요청 가이드](https://hi-orbis.github.io/orbis-connector-starter/?lang=ko#unrestricted) · [범용 멀티 플랫폼 평점 플러그인](https://hi-orbis.github.io/orbis-connector-starter/?lang=ko#ratings) |
| 필드와 메서드 확인 | [Orbis 0.1 타입 정의](../sdk/fanfan.d.ts) · [오프라인 테스트 호스트](../sdk/host-helpers.mjs) · [MIT](../LICENSE) |

SDK 코드, 템플릿 및 개발자 가이드는 [MIT 라이선스](../LICENSE)로 공개되며, Orbis 명칭, 로고 및 클라이언트 소프트웨어는 Orbis의 소유로 MIT 상표권 허여 범위에 포함되지 않습니다.

## 10분 만에 커넥터 만들기

| 소스 형식 | 템플릿 | 결과 |
| --- | --- | --- |
| 연재 웹 페이지 또는 장별 JSON | [novel-html](../templates/novel-html/index.js) 또는 [novel](../templates/novel/index.js) | 장마다 문단과 삽화를 순서대로 표시 |
| 책 한 권 단위의 EPUB / TXT | [novel-ebook](../templates/novel-ebook/index.js) | 판본마다 목차 항목 생성. `read`가 `kind: 'ebook'`을 반환하면 내장 리더로 파일 열기 |
| 페이지별 이미지 | [manga](../templates/manga/index.js) | 페이지 순서대로 읽기 |
| 동영상·라이브·오디오 스트림 | [video](../templates/video/index.js) 또는 [audio](../templates/audio/index.js) | 에피소드, 실시간 탄막·세로 영상 지원 라이브 또는 곡별 재생 |
| 커스텀 프로토콜 / 서명·암호화 API 및 루프백 스트림 프록시 | [custom-protocol](../templates/custom-protocol/index.js) | 7개 `host.*` 기본 API(`host.cache` 16 MiB 제로카피 바이트 캐시, `responseCacheKey`, `sm3`, 배치 비정렬 AES-CTR)와 범용 루프백 `proxy()` 시연 |
| 외부 평점·리뷰 플랫폼 | [rating-provider](../templates/rating-provider/index.js) | `features: ["ratings"]` 및 `lookupRating` 선언으로 5/10/100점제, 별점 분포, 중첩 답글 리뷰, 다중 플랫폼 병렬 집계 지원 |

저장소 루트에서 Node.js 20 이상으로 실행하세요. npm 패키지를 따로 설치할 필요가 없습니다. 로컬 플러그인을 만들 때는 예제 도메인을 실제 대상 출처로 바꿔 사용하세요(예제 주소에는 실제 서비스가 없습니다).

```sh
npm run create -- --template novel-html --id org.example.books \
  --name "내 서재" --origin https://books.example.com --out plugins/my-books
# manifest.json과 index.js를 수정하고 민감 정보를 제거한 응답 예제를 test/에 추가합니다.
npm run check
npm test
npm run smoke -- plugins/my-books --query="바다"
npm run pack -- plugins/my-books my-books.zip
```

`check`는 공식 템플릿을 검증하고 `test`는 저장소 테스트를 실행합니다. `smoke`는 지정한 커넥터를 실제 네트워크에서 매니페스트와 구문 → 목록 및 검색 → 상세 정보, 표지, 목차 → 읽기 또는 재생 주소 확인 순으로 검사하며, 스트림에 `proxy`가 선언된 경우 `HEAD` / `Range` 및 `releaseAfterSend`를 자동 검증하고 `ratings`가 선언된 경우 `--rating-title` / `--rating-year` / `--rating-media` / `--proxy-path`로 점검합니다. 로컬 서버나 사용자 지정 HTTP 프로토콜을 테스트할 때는 `--unrestricted`(또는 `--no-sandbox`), `--header`, `--cookie`를 함께 쓰세요([11장](https://hi-orbis.github.io/orbis-connector-starter/?lang=ko#unrestricted)·[12장](https://hi-orbis.github.io/orbis-connector-starter/?lang=ko#ratings) 참고). 검토한 스크립트만 실행하세요. 기존 예제는 `npm run smoke -- plugins/gutendex --query=Austen`으로 확인할 수 있습니다.

## AI로 초안 만들기

1. **채팅:** 개발자 노트에서 ‘AI 프롬프트 복사’를 누르거나 `llms-full-ko.txt`와 민감 정보를 제거한 HTML / JSON 예제를 ChatGPT, Claude, DeepSeek 등에 전달합니다.
2. **코딩 도우미:** Cursor, Claude Code, Codex에서 저장소를 엽니다. [AGENTS.md](../AGENTS.md)를 자동으로 읽지 않으면 직접 첨부합니다.
3. **명령줄:** `npm run ai:create`로 예제에서 초안과 오프라인 테스트를 생성합니다.

`npm run docs:build` 후 브라우저에서 `_docs/index.html?lang=ko`를 열면 오프라인에서도 문서를 읽고 프롬프트를 복사할 수 있습니다.

데스크톱 SDK 디렉터리에서 아래 모델명과 URL을 바꿔 실행합니다. 환경 변수 `ORBIS_AI_API_KEY` 또는 서비스에 맞는 `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`를 설정하세요. 예제, URL, 메모가 선택한 서비스로 직접 전송되므로 이용 권한이 있고 민감 정보를 제거한 자료만 사용하세요.

```sh
npm run ai:create -- --id org.example.books --name "내 서재" --type novel \
  --url https://books.example.com --sample ./public-sample.html \
  --prompt "목차의 장 제목과 링크 사용" --provider openai --model YOUR_MODEL --out ./my-books
```

`--sample`에는 파일 또는 페이지 URL을, `--type`에는 novel, comic, video, audio 중 하나를 지정합니다. 지원 프로토콜은 openai, anthropic, gemini입니다. 호환 서비스는 `--base-url`로 API 기본 주소를 지정합니다. 신뢰하는 서비스에 해당 서비스 전용 키만 보내세요.

생성기는 네트워크 권한을 대상 사이트로 제한하고 파일을 쓰기 전에 매니페스트와 JS 구문을 검증합니다. `my-books/index.js`(`main.js`가 가리키는 SDK 진입점)와 `test/fixtures/routes.json`을 검토한 뒤 `node --test my-books/test/smoke.test.mjs`로 검색, 상세 정보, 목차, 읽기 또는 재생을 테스트합니다. 생성 과정에서는 모델이 쓴 코드를 실행하지 않습니다. 오프라인 호스트는 보안 샌드박스가 아닙니다. 확인 후 `npm run pack -- my-books`로 패키징합니다.

앱 내 도우미는 예제로 미리 볼 수 있는 선언적 JSON 선택 규칙만 생성합니다. 실행 가능한 JavaScript는 데스크톱에서 생성하고 검토, 테스트, 패키징하세요.

## Agent Skill로 빠르게 개발하기

이 저장소에는 표준 Agent Skill [`orbis-plugin-dev`](../skills/orbis-plugin-dev/SKILL.md)와 간결한 API 요약표 [`api-cheatsheet.md`](../skills/orbis-plugin-dev/references/api-cheatsheet.md)가 포함되어 있습니다. 8종 템플릿 생성, 전체 `Plugin` / `Feature` / `host.*` API(`host.cache`, `sm3`, 배치 비정렬 AES-CTR, 루프백 `proxy()` 포함), 고급 기능(대규모 필터, 만화 타일 복원, 라이브 탄막·이모티콘, 중첩 답글, 멀티 플랫폼 평점, 로그인·검증 흐름), 오프라인 단위 테스트와 스모크 테스트 절차를 다룹니다.

[개발자 노트의 Agent Skill 섹션](https://hi-orbis.github.io/orbis-connector-starter/?lang=ko#skill)에서 `SKILL.md`를 한 번에 복사하거나 [orbis-plugin-dev-skill.zip](https://hi-orbis.github.io/orbis-connector-starter/orbis-plugin-dev-skill.zip)을 내려받아 코딩 도우미의 skills 폴더에 압축을 푸세요.

```sh
curl -fsSL https://hi-orbis.github.io/orbis-connector-starter/orbis-plugin-dev-skill.zip -o orbis-plugin-dev-skill.zip
unzip -o orbis-plugin-dev-skill.zip -d ~/.claude/skills/   # ~/.codex/skills/, .cursor/skills/, .agents/skills/ 지원
```

## 구독 목록 게시하기

`npm run market:build`는 `plugins/`에서 [index.json](../index.json)과 [dist/](../dist/)의 ZIP 파일을 생성합니다. `npm run market:validate`는 색인, ZIP 구조, 매니페스트, 크기, SHA-256을 검증합니다. 최신 Orbis는 상대 경로를 구독 목록이 있는 HTTPS 디렉터리 기준으로 해석합니다. 절대 주소만 지원하는 버전에는 빌드 시 `--base-url`을 지정합니다.

- **GitHub Pages(권장):** 포크한 후 Pages에서 GitHub Actions를 선택하고 Actions에서 **Publish connector subscription**을 실행합니다. 기본 브랜치가 `main`이면 이후 변경 사항이 자동 배포됩니다.
- **Cloudflare Pages:** `npm run market:build -- --site-dir _site`로 빌드합니다. 문서도 게시하려면 `npm run docs:build -- --site-dir _site`를 이어서 실행합니다. 출력 디렉터리는 `_site`입니다.
- **구독:** 배포한 `https://…/index.json` 주소를 복사하고 위의 설치 절차를 따릅니다.

[배포와 사용자 지정 도메인](https://hi-orbis.github.io/orbis-connector-starter/?lang=ko#publish) · [기여 방법](../CONTRIBUTING.md) · [보안과 저작권](../SECURITY.md)

## 이용 안내 및 면책 고지

- 이 저장소는 중립적인 크로스 플랫폼 클라이언트 확장 인터페이스 명세, 개발 도구 및 기본 템플릿을 제공합니다(범용 RSS / OPDS / OpenSubsonic 클라이언트 SDK와 같은 성격입니다). 제3자 사이트 콘텐츠나 상업 사이트용 커넥터를 호스팅하거나 내장하지 않습니다.
- 이 스타터 저장소의 공개 문서, 기본 템플릿 및 저장소 테스트에는 `example.com` 자리표시자와 합성 테스트 데이터를 사용합니다. 로컬에서 자신의 서비스, 자체 호스팅 API 또는 기존 스크립트용 커넥터를 개발·이식할 때는 실제 대상 출처와 프로토콜 로직을 그대로 적용하세요.
- 커넥터는 사용자의 로컬 기기에서 실행됩니다. 개발자나 제3자가 직접 작성·설치·배포하는 확장 기능과 구독 목록은 각 작성자와 사용자의 책임 아래 관련 약관과 접근 권한을 준수해 관리하며, 이 오픈소스 프로젝트와의 제휴나 보증을 의미하지 않습니다. 보안 및 권리 관련 문의는 [SECURITY.md](../SECURITY.md)를 참고하세요.
