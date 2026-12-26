# 첫 Orbis 커넥터 만들기

이용 권한이 있는 작품 하나를 고릅니다. 검색하고 상세 정보를 연 다음 한 장을 읽거나 한 곡을 재생해 보세요. 순위, 필터, 가사, 로그인은 이 과정이 제대로 작동한 뒤에 추가합니다.

> **최신 업데이트 (SDK v1.4.0 · Orbis `v1.0.0` 이상 호환)**: 기존 `0.1` 플러그인과 100% 하위 호환됩니다. v1.4.0 리더 댓글 프로토콜을 사용하는 플러그인은 **Orbis `v1.0.0+`**(계정 확장은 `v0.1.3+`, `host.cache`/`sm3`/`proxy()`는 `v0.1.2+`) 요구 사항 표기를 권장합니다. 전체 내용은 [CHANGELOG.md](../CHANGELOG.md)을 참고하세요.

- **리더 문단·장·만화 페이지 댓글 통합 프로토콜 (Way 1)**: `manifest.features`에 `paragraphComments`, `pageComments`를 추가하고, 선택적 `commentSummary({ itemId, chapterId })`(`{ chapterCount?, paragraphs?, pages? }`), `read()` 블록/페이지의 `paraId`/`pageId`(128자 이하, 생략 시 삽화 블록 제외 0-based 문단 번호 `"0"`,`"1"`,…로 폴백)·`commentCount`·`chapterCommentCount`, `reviews`/`postReview`/`likeReview`의 `paraId`/`paraIndex`/`pageId`/`pageIndex` 범위와 `resolveParagraphIds()`, `createReaderCommentsTestHarness()`, `smoke.mjs --probe-comments`를 추가했습니다.
- **범용 계정 컬렉션·상태 동기화·항목 액션 프로토콜 (v1.3.0)**: `accountCollections` / `mutateCollection`, `accountSync` / `accountSync:<scope>` + `syncAccountState`, `itemActions` / `runItemAction`(`confirmText`/`confirm`·허용 아이콘 15종·최대 64개 옵션 `picker`·프라이빗 모드 자동 차단)을 지원합니다.
- **다중 서브소스 격리 및 탐색 경로 연동 (v1.3.0)**: `subSources`(`scopeKey`/`origin`)로 자격 증명을 격리하며 `subSourceId`·전환 메타데이터, `settings()`의 `role: 'line'`, `search()`의 `filter`/`field`/`authorId`/`tagId`를 제공합니다.

1. [템플릿 8종으로 10분 안에 시작하기](#start)
2. [선택 기능 목록: manifest.features](#features)
3. [HTML 선택자, 내장 JSON, SSR과 GBK](#data)
4. [재생 경로, 미러와 탐색 화면의 도메인 전환](#lines)
5. [계정 로그인과 사용자 인증](#login)
6. [암호화 도구와 동기화 가사](#lyrics)
7. [테스트, 실제 네트워크 점검과 문제 해결](#test)
8. [무료 구독 목록 게시하기](#publish)
9. [단일 파일 JavaScript 확장 호환성](#compat)
10. [표준 CMS VOD API(XML/JSON) 및 순수 데이터 미디어 매니페스트](#cms-vod)
11. [비샌드박스 완화 모드 및 사용자 지정 요청 클라이언트 가이드](#unrestricted)
12. [범용 멀티 플랫폼 평점·리뷰 플러그인](#ratings)

<a id="start"></a>

## 1. 템플릿 8종으로 10분 안에 시작하기

AI에 초안을 맡기려면 개발자 노트에서 ‘AI 프롬프트 복사’를 누르고 목록, 상세 정보, 목차, 본문 또는 재생 응답에서 민감 정보를 제거한 뒤 첨부하세요. 필드가 빠졌다면 예제부터 보충하고 7장에 따라 검증합니다.

Node.js 20 이상으로 저장소 루트에서 실행합니다.

```sh
npm run create -- --template novel --id org.example.books \
  --name "내 서재" --origin https://books.example.com --out plugins/my-books
```

여기서는 7장의 오프라인 테스트와 맞는 `novel`을 선택합니다. 예제 도메인에는 실제 API가 없으므로 연결 전에 HTTPS 도메인, 작성자, 라이선스를 바꾸세요. 역순 도메인 형식의 ID와 `apiVersion: "0.1"`, `entry: "index.js"`는 유지합니다. API, 표지, 자막, 미디어 CDN 출처를 `https://img.example.com`처럼 선언합니다. 꼭 필요할 때만 `https://*.img.example.com`을 사용하세요. 하위 도메인에만 적용되며 상위 도메인과 기본 포트가 아닌 주소는 포함하지 않습니다. 기본 모드에서는 유효한 공개 HTTPS 도메인만 허용됩니다(사설·루프백 IP, IP 주소 직접 입력, 유효하지 않은 인증서, HTTPS 다운그레이드 리디렉션 제외). **구형 사이트 평문 HTTP 호환:** 사용자가 확장 설정에서 ‘평문 HTTP 연결 허용(구형 사이트 호환)’을 켜면 선언된 공개 도메인의 평문 HTTP(지정 포트 및 인증 정보 없는 공개 GET/POST 요청, 계정 쿠키·토큰 미전송)를 사용할 수 있습니다. 로컬이나 LAN 서비스 연동은 [11장](#unrestricted)을 참고하세요.

| 시간 | 작업 |
| --- | --- |
| 0~2분 | 아래 표에서 템플릿을 골라 파일 두 개를 생성합니다. |
| 2~6분 | 실제 응답 하나에 맞춰 예제 경로, 필드, 선택자를 바꿉니다. |
| 6~8분 | 민감 정보를 제거한 테스트 데이터로 탐색 또는 검색, 상세 정보, 목차, 읽기나 재생을 확인합니다. |
| 8~10분 | 패키지를 앱에 가져와 같은 작품을 엽니다. 네트워크나 권한 오류가 나면 소스 진단부터 확인합니다. |

| 템플릿 | 먼저 바꿀 부분 | 첫 결과 |
| --- | --- | --- |
| [novel-html](../templates/novel-html/index.js) | `SITE_CONFIG`의 목록, 상세 정보, 장 링크, 본문 CSS. UTF-8 GET으로 시작하고 필요하면 POST나 바이트 인코딩으로 변경 | `read`가 문단과 삽화를 원래 순서로 반환 |
| [novel](../templates/novel/index.js) | JSON 목록, 상세 정보, 장 필드와 API 경로를 고정 ID에 연결 | `read`가 `{kind:'novel',blocks:[{type:'paragraph',text:'본문'}]}` 반환 |
| [novel-ebook](../templates/novel-ebook/index.js) | 도서 검색, 상세 화면의 다운로드 링크, 미러, 로그인 주소 | `read`가 `kind: 'ebook'`을 반환하고 내장 리더가 책 한 권 분량의 EPUB 또는 TXT 열기 |
| [manga](../templates/manga/index.js) | 회차별 이미지와 필요한 Referer를 페이지 순서대로 지정하고 CDN 선언 | `read`가 `{kind:'manga',pages:[{url:'https://img.example.com/page-1.jpg'}]}` 반환 |
| [video](../templates/video/index.js) | 시즌, 회차, 재생 경로를 구분. `resolve`는 MP4·FLV·MKV·WebM·QuickTime·MPEG-TS·HLS·DASH를 지원하며 라이브/실시간 탄막과 세로 영상 메타데이터 추가 가능. 자막은 별도 배열, 없으면 `[]` | 한 회차나 라이브 방송에서 재생 경로 전환 |
| [audio](../templates/audio/index.js) | 앨범, 재생 목록, 곡을 구분. `resolve`에 허가된 음원을 지정하고 `durationMs`는 밀리초 사용 | 한 곡 전체를 재생하거나 미리 듣기를 `trial:true`로 표시 |
| [custom-protocol](../templates/custom-protocol/index.js) | 핸드셰이크·서명·암호화·메모리 캐시·루프백 스트림 프록시를 맞추고 로컬 점검 시 `--unrestricted` 추가 | 7개 `host.*` 기본 API와 `proxy()`로 커스텀 프로토콜 및 임의 Range 탐색 전체 흐름 실행 |
| [rating-provider](../templates/rating-provider/index.js) | `features: ["ratings"]`를 선언하고 외부 평점 검색·다중 만점 척도·분포·리뷰를 매핑 | `lookupRating`이 다중 척도 평점과 중첩 답글 리뷰, 미일치 시 `null` 반환 |

공통 진입점은 `search({query,page,filter})`, `detail({itemId})`, `chapters({itemId,page})`입니다. 목록과 목차는 `{items,nextPage}`를 반환합니다. 1페이지부터 시작하고 마지막은 `nextPage: null`로 지정합니다. 작품, 장, 회차, 곡에는 원본 서비스의 고정 ID를 쓰고 제목, 배열 인덱스, 임시 URL은 쓰지 않습니다. 목차는 페이지당 최대 1,000개, 전체 고유 ID는 Orbis `v1.0.2+` 기준 최대 30,000개(구형 호스트 10,000개)입니다. `browse`, `filters`, `lyrics` 등을 선언하면 해당 메서드도 구현합니다. 상세 정보 ID는 입력과 같아야 합니다. [타입 정의](../sdk/fanfan.d.ts)를 참고하세요.

먼저 `npm run check`와 `npm test`를 실행합니다. API를 수정한 뒤 `npm run smoke -- plugins/my-books --query=sea`를 실행해 `ALL PASSED (4/4)`가 나오면 `npm run pack -- plugins/my-books my-books.zip`로 패키징합니다. ‘내 정보 → 소스 관리 → 플러그인 설치’에서 가져와 도메인을 확인하고 같은 작품을 검색합니다.

### 책 전체를 파일로 제공할 때 목차는 어떻게 만들까요?

연재물은 목차 한 항목이 한 장이고 `kind: 'novel'`과 본문 블록을 반환합니다. 직접 운영하는 Calibre-Web이나 허가받은 디지털 자료실에서 완성된 파일을 제공한다면 항목 하나가 판본 하나입니다. `mediaType`은 `novel`로 유지합니다. [novel-ebook](../templates/novel-ebook/index.js)에서 시작해 경로와 선택자를 바꾸세요.

```sh
npm run create -- --template novel-ebook --id org.example.archive \
  --name "보존 서고" --origin https://books.example.com --out plugins/archive-books
```

1. `search`는 JSON의 `items`와 `hasMore`를 읽고 도서 번호를 유지합니다. 42번이면 `/book/42`에서 `h1`, `.author`, `.description`으로 제목, 저자, 소개를 추출합니다.
2. `chapters`는 `a.download`에서 출처가 같은 .epub과 .txt만 남기고 PDF, MOBI, AZW3는 제외합니다. 같은 형식의 판본은 원본의 고정 번호로 구분합니다. `<a class="download" data-edition="art" href="/files/42.epub">삽화판</a>`의 ID는 `art:epub`입니다. 임시 다운로드 주소를 ID로 쓰지 마세요.
3. `read`는 판본 ID로 현재 링크를 다시 찾아 아래 `EbookContent`를 반환합니다. 다운로드와 열기는 호스트가 처리하므로 바이너리를 문자열로 변환할 필요가 없습니다.

```js
return {
  kind: 'ebook', format: 'epub',
  resource: {url: 'https://books.example.com/files/42.epub',
    headers: {Referer: 'https://books.example.com/book/42'}},
  filename: '42.epub'
};
```

TXT는 `format: 'txt'`와 해당 파일 주소를 씁니다. `filename`은 생략할 수 있습니다. 지정할 때는 경로 구분자와 제어 문자가 없는 255자 이하 파일명만 허용하며 `.`이나 `..`은 안 됩니다. 주소와 Referer 모두 허가된 HTTPS 출처와 일치해야 합니다.

**미러와 로그인.** 생성기는 입력한 사이트만 허용합니다. [4장](#lines)에 따라 실제 `mirrors`와 출처를 매니페스트에 추가합니다. `settings()`의 `role: 'baseUrl'`은 비워 두면 선택한 미러를 따릅니다. 직접 입력할 때는 허가된 개인 서버 도메인을 씁니다. 계정이 필요하면 `account`를 선언하고 `loginUi()`가 현재 사이트의 `webLoginUrl`과 `captureWebCookies: true`를 반환하게 합니다. 사용자가 화면에 표시된 WebView에서 로그인하면 호스트가 같은 출처의 파일을 다운로드할 때 세션을 적용합니다. 리소스 헤더에 Cookie를 직접 넣지 말고 도메인 변경 후 필요하면 다시 로그인하세요.

**검증.** `smoke`는 기본적으로 파일 앞부분을 확인합니다. `--skip-media`를 쓰면 반환 형식만 검증합니다. CLI는 휴대폰의 로그인 상태를 공유하지 않으므로 로그인이 필요한 도서관은 앱에서 같은 판본을 직접 열어 보세요.

### 기본 격리 런타임 동작 방식

Orbis는 iOS(JavaScriptCore)와 Android(QuickJS)에서 동일한 기본 격리 런타임을 실행하여 매니페스트에 네트워크와 세션 범위를 명확히 정의합니다.

- **선언적 출처 범위(`network.origins`)**: API 요청, 이미지, 자막, 재생 스트림과 검증 리디렉션은 매니페스트에 선언된 출처와 DNS 검사를 통과해야 합니다.
- **기본 공개 HTTPS와 선택적 완화 모드**: 기본 모드에서는 공개 HTTPS를 사용하며 `localhost`, `*.local`, `*.lan`, 사설 IP 대역과 IP 직접 입력은 제외됩니다. 로컬 서버·개인 NAS·커스텀 HTTP 프로토콜에 연결하려면 [11장](#unrestricted)의 단일 플러그인 신뢰 또는 완화 모드를 활성화하세요.
- **플러그인별 독립 암호화 세션 저장소(Vault)**: 각 커넥터의 자격 증명과 쿠키는 선언된 출처 단위로 분리 보관됩니다. 확인 챌린지에서 생성된 임시 쿠키(`cf_*` / `__cf*` / `_cfuvid`)는 해당 메모리 세션에서만 유지되며 영구 저장되지 않습니다.
- **데이터 전용 런타임 경계**: 표준 ECMAScript 엔진에서 실행되며 `fs`나 기기 파일 경로를 노출하지 않습니다. 커넥터는 구조화된 목록과 리소스 URL 반환에 집중하고 읽기와 재생은 Orbis 기본 UI가 처리합니다.

<a id="features"></a>

## 2. 선택 기능 목록: manifest.features

Orbis는 선언하고 구현한 기능만 표시합니다. 예를 들어 `"features": ["reviews"]`와 `reviews`만 있으면 서평을 읽을 수 있지만 쓸 수는 없습니다. 버튼을 활성화하려고 성공 응답을 꾸며내지 마세요.

| 기능 | 구현과 동작 |
| --- | --- |
| `browse` | `latest({page})`가 탐색 목록을 반환합니다. |
| `filters` | `filters({filter})`는 선택이 바뀔 때마다 옵션 그룹을 다시 계산합니다. `search`는 필터값을 받으며 검색어가 비어 있을 수 있습니다. |
| `tags` | 작품에 `tags`와 이름을 고정 ID에 연결하는 `tagIds`를 포함합니다. |
| `authorSearch` | `search({field:'author',authorId,query,page})`에서 작품의 `authorId`로 동명이인을 구분합니다. |
| `tagSearch` | `search({field:'tag',tagId,query,page})`는 `tagIds`의 ID를 우선합니다. |
| `account` | 기본 인증 양식이나 5장의 `loginUi`, `login`, `logout`, `profile` / `account` 및 기본 QR 로그인(`qrLoginStart` / `qrLoginPoll`)을 사용합니다. |
| `accountProfile` | `accountProfile()`은 리치 프로필 카드(`signedIn`, `displayName`, `handle`, `avatarUrl`, `tierLabel`, `vipActive`, `vipExpiresAt`, `quotaSummary`)를 읽기 전용으로 제공합니다. |
| `accountCollections` | `accountCollections(input)`으로 원격 컬렉션/재생목록/서재를 조회하고(최대 128개, `canCreate` 지원) 선택적 `mutateCollection(input)`으로 `add`/`remove`/`create`를 수행합니다. |
| `accountSync` / `accountSync:<scope>` | `syncAccountState(input)`로 즐겨찾기·진행률·기록 등 계정 상태를 동기화합니다(광범위 `accountSync`는 `favorite`·`progress`, 세분화 선언은 `accountSync:favorite`/`progress`/`history`/`bookshelf`/`watchLater`). 프라이빗 모드에서는 자동 건너뜁니다. |
| `itemActions` | `itemActions(input)` + `runItemAction(input)`으로 `contextMenu`/`detail`/`player` 맥락 액션을 제공합니다(최대 16개, 허용 아이콘 15종, 확인 창, 최대 64개 옵션 `picker`). |
| `library` | `library({page})`로 원격 개인 라이브러리/즐겨찾기를 읽습니다. 로그인하지 않았다면 `AUTH_REQUIRED`를 던집니다. |
| `bookshelf` | `addToLibrary({itemId})`로 원격 서재/개인 라이브러리에 추가합니다. |
| `removeFromLibrary` | `removeFromLibrary({itemId})`로 원격 서재에서 삭제합니다. 읽기, 추가, 삭제를 따로 선언해 클라우드 서재를 양방향 관리합니다. |
| `related` | `related({itemId,relation,page})`로 관련 작품을 페이지별로 읽습니다. 쓰기는 하지 않습니다. |
| `recommend` | `recommend({itemId})`로 추천 한 건을 보냅니다. 관련 작품 조회용이 아닙니다. |
| `reviews` | `reviews({itemId,page})`로 서평을 읽고 답글이 있으면 `threadId`를 반환해 같은 메서드에 다시 넘깁니다. |
| `chapterReviews` | `reviews`에 `chapterId`를 추가해 장별 리뷰를 읽으며, 선택적 `commentSummary({itemId,chapterId})`로 총 댓글 수를 반환할 수 있습니다. |
| `paragraphComments` | 소설 문단 댓글: `read()` 문단 블록에 선택적 `paraId`(생략 시 삽화 제외 0-based 문단 번호 `"0"`,`"1"`,… 폴백)와 `commentCount`를 넣고, 선택적 `commentSummary({itemId,chapterId})` 및 `reviews`/`postReview`/`likeReview`의 `paraId`/`paraIndex`를 지원합니다. |
| `pageComments` | 만화 페이지 댓글: `read()` 페이지에 선택적 `pageId`·`commentCount`를 넣고, 선택적 `commentSummary({itemId,chapterId})` 및 `reviews`/`postReview`/`likeReview`의 `pageId`/`pageIndex`를 지원합니다. |
| `reviewSort` | `reviews`의 `sort`는 기본순이면 생략합니다. 서평은 `newest`/`popular`, 리더 댓글 서랍은 `hot`/`latest`를 전달하므로 두 표기를 함께 정규화하는 것을 권장합니다. |
| `postReview` | `postReview({itemId,content,title,chapterId,threadId,spoiler})`로 글이나 답글을 작성합니다. 필요 없는 선택 필드는 생략합니다. |
| `spoiler` | 불리언 `spoiler`로 스포일러 여부를 읽고 씁니다. |
| `likeReview` | `likeReview({itemId,reviewId,liked})`로 원하는 상태를 지정합니다. 필요한 경우 `chapterId`, `threadId`를 포함합니다. |
| `checkIn` | `checkIn()`은 사용자가 요청할 때만 호출하며 프로필 조회 시 실행하지 않습니다. |
| `lyrics` | `lyrics({itemId,chapterId})`가 가사와 형식을 반환합니다. |
| `comments` | `comments({itemId,chapterId,page})`가 곡, 영상, 장의 페이지네이션 댓글을 `{items,nextPage,hasMore}`로 반환합니다. |
| `danmaku` | `searchDanmaku({query,episode})`는 항목마다 `animeId,animeTitle,episodes`가 있는 `{animes}`를 반환합니다. `getDanmaku({episodeId})`의 예는 `{comments:[{timeMs:1200,text:'바닷바람'}]}`입니다. VOD 탄막은 `VideoContent.danmaku` / `source.danmaku`로도 제공하며 실시간 탄막은 4장을 참고하세요. |
| `ratings` | `lookupRating(input)`이 `RatingLookupResult \| null`(5/10/100 등 임의 양수 만점 척도, `distribution` 별점 분포, `rank`, `tags`, 중첩 `replies` 포함 `reviews`)을 반환합니다. 순수 평점 플러그인은 `lookupRating`과 선택 `settings`만 내보내면 됩니다([12장](#ratings) 참고). |

서평 페이지는 `{items,nextPage}`입니다. 항목마다 `id,author,content`가 필요하며 `liked,likeCount,spoiler,sort`는 선택 사항입니다. 쓰기는 서버 확인 후에만 `{ok:true}`를 반환합니다. 별도 `features` 선언 없이 쓸 수 있는 선택 메서드로 `checkUpdate({itemId,url})`(가벼운 `{update}` 갱신 확인), `resolveShareUrl({url,shareUrl})`(승인된 영상 공유 링크 해석), `pollLiveDanmaku` / `parseLiveDanmaku`(실시간 탄막), `logout()`(원격 로그아웃)도 있습니다. 다음 연동 필터를 팩토리가 반환하는 객체에 추가하세요. 서버에는 표시명 대신 옵션 키를 보내고 유형을 바꾸면 더 이상 유효하지 않은 선택은 무시합니다.

```js
async filters({filter = {}}) {
  const audio = filter.kind?.[0] === 'audio';
  return {items: {
    kind: {title:'유형', max:1, options:{book:'도서', audio:'녹음'}},
    genre: {title:'장르', options:audio ? {speech:'낭독'} : {essay:'수필', poem:'시'}}
  }};
},
```

<a id="data"></a>

## 3. HTML 선택자, 내장 JSON, SSR과 GBK

`await host.request({url, method, headers, body, charset})` 호출 뒤 `status`를 확인합니다. 기본은 GET이며 쓰기에는 POST를 사용합니다. 429는 `RATE_LIMITED`, 401은 `AUTH_REQUIRED`, 403은 `ACCESS_DENIED`에 대응합니다. 사용자 인증이 필요할 때 승인된 동일 출처의 인증 페이지가 있어야만 `{verifyUrl}`을 붙입니다. 브라우저 DOM, `fetch`, `URL`, Node, 파일 시스템은 없습니다.

`host.html.select`는 정적 DOM 스냅샷을, `first`는 첫 결과를, `xpath`는 표현식 결과를 반환합니다. `host.html.blocks(html, '#content', {baseUrl,removeSelectors:['.ads']})`는 페이지 스크립트를 실행하지 않고 본문과 허용된 삽화를 순서대로 추출합니다. GBK나 GB18030을 쓰는 소스는 요청의 `charset`을 지정하고 `await host.charset.encodeComponent(query,'gbk')` 또는 `encodeForm({q:query},'gbk')`로 검색어나 양식의 바이트를 인코딩합니다.

오디오의 `search`, `latest`, `detail`, `chapters`, `resolve`, `lyrics`, `library`는 `input.settings`의 저장값을 읽을 수 있습니다. 값이 없으면 안전한 기본값을 씁니다. 호출마다 JS 환경이 달라질 수 있으니 전역 변수에 세션을 저장하지 마세요. 최신 앱은 [OpenSubsonic](../plugins/subsonic/index.js)의 사용자 지정 `serverUrl`을 저장할 때 정확한 HTTPS 출처를 확인받습니다. 이 기능이 없는 이전 버전은 공개 데모를 쓰거나 로컬 ZIP 매니페스트에 개인 도메인을 추가해 가져옵니다. 개인 서버의 계정 정보를 데모로 보내지 마세요.

### HTML: 검색 결과 하나로 SITE_CONFIG 맞추기

`novel-html`에서 아래 항목만 변경합니다. `<article class="book"><a class="title" href="/book/42/">바다</a></article>`라면 `.book`을 선택하고 그 안에서 `a.title`을 찾습니다.

```js
// SITE_CONFIG의 같은 항목을 교체합니다.
rankings: {key:'rank', title:'순위', default:'latest', options:{
  latest:{label:'최신', path:'/latest/{page}.html'},
  popular:{label:'인기', path:'/popular/{page}.html'}
}},
search: {path:'/search?q={query}&page={page}', method:'GET'},
// POST만 받는 사이트는 아래 search를 사용합니다.
// search: {path:'/search', method:'POST', form:{keyword:'{query}', page:'{page}'}},
chaptersPerPage: 500,
```

- `listSelectors`는 `item:'.book', title:'a.title', cover:'img', coverAttrs:['data-src','_src','src']`로 설정해 지연 로딩 주소를 우선합니다. ID가 `/book/42/`라면 `detailSelectors.path`는 `'{id}'`입니다. `42`만 남기면 `'/book/{id}/'`로 바꾸고 `catalogPath`도 맞춥니다.
- 한 페이지에 긴 목차가 있으면 `chaptersPerPage`로 나눕니다. 권 구분이 없으면 `volumeGroup:''`, 역순이면 `reverseOrder:true`를 씁니다. 서버가 나눈 페이지는 직접 요청합니다. 잘못된 선택자를 정상적인 빈 목록으로 처리하지 마세요.
- `chapterSelectors.nextSubpageLink`는 같은 장의 다음 화면을 가리킵니다. 기본값은 `7.html → 7_2.html → 7_3.html`까지 합치고 `8.html`에서 멈춥니다. 규칙이 다르면 `isSameChapterSubpage`를 수정해 장과 페이지 번호를 모두 확인합니다.
- `account`와 `reviewSelectors`의 기본값은 `null`입니다. 주석에 따라 로그인 페이지, 닉네임 선택자, 서평 필드를 설정한 뒤 기능을 선언합니다.

### JSON과 서버에서 렌더링한 페이지

`novel`은 `{"items":[{"id":"b1","title":"바다"}],"nextPage":null}`을 바로 읽습니다. 같은 데이터가 아래처럼 들어 있다면 `json(path)`에서 HTTP 상태를 확인한 뒤 파싱 부분을 바꿉니다. 데이터만 읽고 스크립트는 실행하지 않습니다.

```html
<script id="book-state" type="application/json">{"items":[{"id":"b1","title":"바다"}],"nextPage":null}</script>
```

```js
let raw = response.body;
if (raw.trimStart().startsWith('<')) {
  const node = await host.html.first(raw, 'script#book-state[type="application/json"]');
  if (!node) throw host.error('PARSE_ERROR', '작품 데이터가 없습니다');
  raw = node.text;
}
try { return JSON.parse(raw); }
catch { throw host.error('PARSE_ERROR', '잘못된 작품 JSON입니다'); }
```

### 중국어 검색이 깨질 때: 요청 매개변수와 응답 바이트를 따로 처리하기

```js
const charset = 'gb18030'; // GBK 사이트는 'gbk' 사용
const base = 'https://books.example.com/search';
const q = await host.charset.encodeComponent('海 风', charset);
const result = await host.request({url:base + '?q=' + q, charset});
// POST는 양식을 사용하고 encodeURIComponent를 다시 호출하지 않습니다.
const body = await host.charset.encodeForm({q:'海 风', page:'1'}, charset);
const submitted = await host.request({url:base, method:'POST', charset, body,
  headers:{'Content-Type':'application/x-www-form-urlencoded'}});
```

<a id="lines"></a>

## 4. 재생 경로, 미러와 탐색 화면의 도메인 전환

미러는 같은 서비스의 도메인을 바꾸고 재생 경로는 한 회차의 재생 버전을 바꿉니다. 다음 필드를 매니페스트에 병합합니다.

```json
{
  "baseUrl": "https://catalog.example.com/api/v1",
  "mirrors": [{"label":"미러","url":"https://mirror.example.org"}],
  "permissions": {"network":{"origins":["https://catalog.example.com","https://mirror.example.org","https://media.example.com"]}}
}
```

탐색 화면에서 미러를 선택하면 `input.activeOrigin`은 `https://mirror.example.org`, `input.baseUrl`은 `https://mirror.example.org/api/v1`입니다. 기본 도메인을 고정하지 말고 `input.baseUrl + '/items'`를 사용하세요. 미러는 HTTPS 문자열로도 지정할 수 있습니다. 별도 CDN은 바뀌지 않으며 이전 사이트의 인증 정보는 전달되지 않습니다. 새 도메인은 사용자 확인이 필요합니다.

커넥터가 전환을 담당하면 `settings()`에서 라디오 버튼이나 텍스트 필드를 반환하고 `role`을 `line`, `mirror`, `domain` 또는 `baseUrl`로 지정합니다. 예를 들어 `input.settings?.line`의 `main` 또는 `backup`을 허가된 주소에 연결합니다.

```js
async settings() {
  return {items:[{key:'line', title:'재생 경로', type:'radio', role:'line',
    defaultValue:'main', options:{main:'기본', backup:'예비'}}]};
},
```

같은 회차의 경로 두 개는 시즌, 회차 번호, 판본을 공유하지만 각자 고유한 `id`가 있습니다. 음원에는 `artist`, `album`, `isrc`도 추가할 수 있습니다.

```js
const episode = {title:'3화', seasonId:'s1', seasonTitle:'시즌 1', seasonNumber:1,
  episodeNumber:3, editionId:'full', airDate:'2026-01-01', synopsis:'해안 여행',
  stillUrl:'https://media.example.com/3.jpg', durationMs:1200000};
return {items:[
  {...episode, id:'s1e3-a', lineId:'a', lineTitle:'기본'},
  {...episode, id:'s1e3-b', lineId:'b', lineTitle:'예비'}
], nextPage:null};
```

`resolve`는 `chapterId`로 스트림을 선택합니다(영상 최대 30개 경로, `id` ≤ 1,024자, `label` ≤ 100자). 8가지 영상 MIME을 지원합니다: `video/mp4`, `video/x-flv`, `video/x-matroska`, `video/webm`, `video/quicktime`, `video/mp2t`, `application/vnd.apple.mpegurl`(HLS), `application/dash+xml`(DASH). 오디오 분리 스트림은 각 `source`에 `audio`(`initRange`, `indexRange`, `codecs`)를 첨부할 수 있으며 경로별 `danmaku`, `quality`, `line`, `height`, `bandwidth`, `trial`도 지정할 수 있습니다. 만료 시각은 Unix 밀리초, 모르면 `null`입니다. 자막이 없으면 빈 배열을 반환합니다. `resolveShareUrl`은 허가된 공유 링크만 처리하고 같은 영상 형식을 반환합니다.

```js
return {kind:'video', sources:[{id:'hd', label:'고화질', expiresAt:null,
  url:'https://media.example.com/3.mpd', mimeType:'application/dash+xml'}],
  subtitles:[{label:'중국어', language:'zh', mimeType:'text/vtt', url:'https://media.example.com/3.vtt'}]};
```

작품과 장에는 `credits.cast` / `credits.crew`(또는 `cast` / `crew`), `rating` / `ratingInfo`, `reviews` / `embeddedReviews`, `wordCount`, `externalIds`, `trailer` / `trailerUrl`, `subtitles`를 추가할 수 있습니다. 오프닝과 엔딩은 `markers:{introStartMs:0,introEndMs:3000,creditsStartMs:1180000,creditsEndMs:1200000}` 또는 최상위 필드 네 개로 표시합니다. 모든 리소스의 HTTPS 권한을 확인하세요.

미리 듣기만 허가되면 명확히 표시합니다. 목록만 제공된다면 `sources:[]`, `previewOnly:true`와 검색 힌트를 사용합니다. 미리 듣기를 전체 곡으로 표시하지 마세요.

```js
return {kind:'audio', previewOnly:true, fallbackQuery:'바닷바람 린',
  sources:[{id:'clip', label:'미리 듣기', trial:true, expiresAt:null,
    url:'https://media.example.com/clip.mp3', mimeType:'audio/mpeg'}]};
```

### 라이브 스트림, 실시간 탄막과 세로 영상

라이브 콘텐츠는 `Chapter.live`, `VideoContent.live` 또는 경로별 `source.live`에 `live: true`를 명시하고, 다중 화질·경로로 HLS(`application/vnd.apple.mpegurl`)와 FLV(`video/x-flv`)를 함께 제공할 수 있습니다. 영상 탐색 목록에서는 `filters` / `latest`로 라이브 채널을 제공하면 클라이언트의 `VideoCatalogChannel.live` 매칭과 연동됩니다. 실시간 탄막은 `VideoContent.liveDanmaku`(기본값) 또는 `source.liveDanmaku`(경로별 재정의)로 설정합니다. 기본 `mode: 'websocket'`(허가된 출처의 `wss://`, `framing: 'json' | 'length-prefixed-v1'`, `initMessages`, `heartbeat`, `usePluginParser: true` + `parseLiveDanmaku({frames})`)을 우선 사용하며, WebSocket이 없을 때는 `mode: 'poll'`로 폴백해 호스트가 `intervalMs`마다 `pollLiveDanmaku({itemId,chapterId,cursor})`를 호출합니다. 세로 영상·숏폼은 `Item.metadata` / `Detail.metadata`에 `orientation: 'portrait'`와 `aspectRatio: '9:16'`을 지정하면 몰입형 세로 극장 피드에 자동 최적화되며, 화질 선택 시 가로 고화질로 오인되지 않도록 세로 경로의 `source.height`에는 **짧은 변**(예: 720×1280은 `720`)을 넣는 것을 권장합니다.

```js
// 세로 작품 metadata: orientation:'portrait', aspectRatio:'9:16'
return {
  kind: 'video', live: true,
  liveDanmaku: {
    mode: 'websocket', url: 'wss://live.example.com/sub', framing: 'length-prefixed-v1',
    initMessages: [{data: '00000010', encoding: 'hex'}],
    heartbeat: {data: 'aGk=', encoding: 'base64', intervalMs: 30000}, usePluginParser: true,
  }, // 폴링 폴백 시 {mode:'poll', intervalMs:4000}으로 두고 pollLiveDanmaku 내보내기
  sources: [{id: 'live-hd', label: '고화질 720P', line: '기본', quality: '720p', height: 720,
    live: true, url: 'https://live.example.com/room.flv', mimeType: 'video/x-flv', expiresAt: null}],
  subtitles: [],
};
```

<a id="login"></a>

## 5. 계정 로그인과 사용자 인증

### WebView 쿠키: 공식 사이트에서 로그인하기

매니페스트에 `account`와 `https://music.example.com`을 선언합니다. 팩토리 안에 `checkProfile`을 정의합니다. 예제 서비스는 세션이 유효할 때만 `{"authenticated":true,"name":"독자"}`를 반환합니다. 실제 API에 맞게 조건을 조정하세요.

```js
async function checkProfile(headers = {}) {
  const r = await host.request({url:'https://music.example.com/api/me', headers});
  if (r.status === 401) return {loggedIn:false};
  if (r.status !== 200) throw host.error('HTTP_ERROR', '계정을 확인할 수 없습니다');
  let user;
  try { user = JSON.parse(r.body); }
  catch { throw host.error('PARSE_ERROR', '잘못된 계정 응답입니다'); }
  return user?.authenticated === true ? {loggedIn:true, nickname:user.name} : {loggedIn:false};
}
```

다음 메서드를 반환 객체에 추가합니다. `profile`은 호스트가 저장한 동일 출처 세션을 사용합니다.

```js
async loginUi() {
  const origin = 'https://music.example.com';
  return {
    webLoginUrl: origin + '/login',
    webLoginDesktopUrl: origin + '/login/desktop',
    captureWebCookies: true,
    requiredCookies: ['session'],
    cookieProbeUrls: [origin + '/'],
    fields: [{key: 'cookie', label: '세션 쿠키', type: 'password', secret: true}],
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

WebView는 승인된 HTTPS 범위 안에서 지정한 쿠키를 가져옵니다. 모든 로그인 및 확인 주소를 매니페스트에 포함하세요. 데스크톱 페이지용 UA가 필요하면 `webLoginDesktopUrl`과 함께 `webDesktopUserAgent`를 지정합니다. 기본적으로 모든 쿠키가 필요하며 서비스가 어느 하나만 있어도 된다고 명시한 경우에만 `requireAnyCookie: true`를 설정합니다. 쿠키를 받은 후에도 `profile()`로 확인합니다. WebView가 닫히거나 쿠키가 생겼다고 해서 로그인이 완료된 것은 아닙니다. `login()`의 불리언 상태는 `loggedIn`, `success`, `ok`를 모두 허용하며 로그아웃은 `logout()`으로 구현합니다. 아바타·등급·만료일 등 리치 프로필 카드를 표시하려면 `accountProfile`을 선언하고 읽기 전용 `SourceAccountProfile`을 반환하세요. 세션 수집은 선언된 서비스 출처에 한정되며 확인 챌린지 쿠키는 영구 저장되지 않습니다.

### 기본 QR 로그인: 시작, 대기, 승인

`account`와 로그인 출처를 선언합니다. 직접 운영하는 서비스가 `POST /qr/start`에서 `{id,text,ttl}`, `GET /qr/status?id=…`에서 `{status}`를 반환하고 승인 시에만 세션 `token`을 추가하는 예입니다. 검색과 상세 정보 등 기존 메서드는 유지하고 반환 객체에 `...qrMethods(host)`를 병합합니다.

```js
function qrMethods(host) {
  const origin = 'https://catalog.example.com';
  async function request(path, method = 'GET') {
    const r = await host.request({url:origin + path, method});
    if (r.status === 429) throw host.error('RATE_LIMITED', '잠시 후 다시 시도하세요');
    if (r.status !== 200) throw host.error('HTTP_ERROR', 'QR 서비스를 이용할 수 없습니다');
    try { return JSON.parse(r.body); }
    catch { throw host.error('PARSE_ERROR', '잘못된 QR 응답입니다'); }
  }
  return {
    async loginUi() { return {qrLogin:true}; },
    async qrLoginStart() {
      const r = await request('/qr/start', 'POST');
      if (!r.id || !r.text) throw host.error('PARSE_ERROR', 'QR 정보가 부족합니다');
      return {qrId:String(r.id), qrText:r.text, expiresIn:r.ttl ?? 180};
    },
    async qrLoginPoll({qrId}) {
      if (!qrId) return {status:'expired'};
      const r = await request('/qr/status?id=' + encodeURIComponent(qrId));
      if (['pending','scanned','expired','error'].includes(r.status)) return {status:r.status};
      if (r.status === 'confirmed' && typeof r.token === 'string' && r.token.trim()) {
        return {status:'confirmed', origin, token:r.token};
      }
      return {status:'error', message:'유효한 승인이 없습니다'};
    }
  };
}
```

호스트가 QR 코드를 표시하고 상태를 확인하므로 JS 타이머는 필요 없습니다. `expiresIn`은 초 단위로 최대 900이며 0 이하는 만료입니다. `scanned`는 스캔만 했다는 뜻입니다. 승인을 기다리고 만료되면 다시 시작합니다. 호출 간 상태는 전역 변수 대신 `context`로 전달합니다. **다중 하위 도메인 쿠키 배포 모범 사례:** 로그인 센터, 메인 API, 라이브·미디어 엔드포인트가 서로 다른 하위 도메인(예: `https://api.example.com`, `https://live.example.com`)에 나뉘어 있다면 `qrLoginPoll` 승인 결과에 `cookiesByOrigin`을 반환해 선언된 각 출처별 세션 쿠키(문자열 또는 키-값 맵)를 명시 배포하세요. 참고: `cookie`, `cookies`, `cookiesByOrigin`에는 확인 챌린지 쿠키(`cf_*`, `__cf*`, `_cfuvid`)가 허용되지 않으며, `headers`에는 전송 계층 예약 헤더(`Host`, `Connection`, `Content-Length`, `Transfer-Encoding`, `Range`, `Accept-Encoding`, `Proxy-*`)를 넣을 수 없습니다.

### 양식, 이미지 인증과 제한된 인증 페이지

양식을 사용하려면 `loginUi`를 아래와 같이 바꿉니다. `login(values)`는 서비스 규격에 맞춰 같은 출처의 로그인 API에 값을 제출합니다. 승인되면 `{success:true,session:{token}}`, 거부되면 `{success:false}`를 반환합니다. 별도 인증 설정에는 기본값 없이 `{key:'access',title:'접근 키',type:'secret'}`를 사용합니다.

```js
async loginUi() {
  return {fields:[
    {key:'user', label:'계정', type:'text'},
    {key:'password', label:'비밀번호', type:'password', secret:true},
    {key:'code', label:'인증 코드', type:'captcha', imageUrl:'https://catalog.example.com/captcha'}
  ]};
},
```

서버가 사람의 확인을 요구하거나 봇 차단·Cloudflare 보안 검증이 발생하면 승인된 동일 출처 `verifyUrl`을 붙여 `ACCESS_DENIED`(또는 `CAPTCHA_REQUIRED`)를 던집니다. 호스트는 내장 **격리 WebView 보안 검증 서랍**을 열어 사용자가 직접 수동으로 검증을 완료하게 합니다. 통과 후 해당 메모리 세션 내 같은 출처의 공개 페이지 요청은 그 격리 WebView 세션을 재사용해 이어서 읽을 수 있으며, 확인 쿠키는 메모리 세션에만 유지되어 영구 저장되지 않습니다. 검증 페이지가 없는 일반 권한 부족에서는 `verifyUrl`을 생략하고 반복 재시도를 피하세요.

```js
throw host.error('CAPTCHA_REQUIRED', '공식 사이트에서 인증하세요',
  {verifyUrl:'https://catalog.example.com/verify'});
```

<a id="lyrics"></a>

## 6. 암호화 도구와 동기화 가사

### OAuth 2.0 PKCE: S256 챌린지 생성

운영하는 인증 서비스에서 PKCE가 필요하면 안전한 난수 바이트로 verifier를 만듭니다. 같은 인증 세션에 verifier와 state를 저장하고 콜백에서 state를 먼저 확인한 뒤 원래 verifier와 code로 토큰을 교환합니다.

```js
const randomHex = size => Array.from(new Uint8Array(host.random(size)),
  byte => byte.toString(16).padStart(2, '0')).join('');
const verifier = randomHex(32);
const state = randomHex(16);
const challenge = await host.crypto.sha256(verifier, 'base64url');
// 인증 요청에 code_challenge=challenge, code_challenge_method=S256, state를 포함합니다.
```

이 코드는 PKCE 매개변수만 계산합니다. 서비스가 허용한 브라우저 방식과 등록한 콜백 URI, 직접 관리하는 인증 절차로 나머지를 처리합니다. 공통 API는 OAuth 콜백이나 verifier 저장을 대신하지 않습니다. 클라이언트 비밀키를 JS에 넣거나 내장 WebView 로그인 제한을 우회하지 마세요.

### host.crypto 사용법

모든 메서드는 비동기입니다. 기본 텍스트 인코딩은 UTF-8, 다이제스트는 소문자 16진수입니다. 필요하면 `'base64'` 또는 패딩 없는 `'base64url'`을 선택합니다.

| 메서드 | 용도 |
| --- | --- |
| `await host.crypto.md5(text)`, `await host.crypto.sha1(text)` | Subsonic의 `md5(password + salt)` 등 기존 프로토콜 호환용으로만 사용합니다. |
| `await host.crypto.sha256(text, encoding?)`, `await host.crypto.hmacSha256(key, text, encoding?)` | SHA-256 다이제스트 또는 공유 키 서명입니다. |
| `await host.crypto.base64Encode(text)`, `await host.crypto.base64Decode(data)` | UTF-8 텍스트와 Base64를 서로 변환합니다. |
| `await host.crypto.aesEncrypt(input)`, `await host.crypto.aesDecrypt(input)` | AES-128/192/256, CBC/ECB와 PKCS#7을 지원합니다. CBC는 16바이트 IV가 필요합니다. 키, IV, 데이터 인코딩을 명시합니다. |
| `await host.crypto.rsaModPow({messageHex,exponentHex,modulusHex,padHexLength})` | 기존 프로토콜에서 요구하는 경우에만 쓰는 모듈러 거듭제곱입니다. RSA 패딩은 포함하지 않습니다. |
| `await host.crypto.zlibInflate(data)` | Base64로 감싼 zlib 또는 raw deflate를 UTF-8로 풉니다. |
| `await host.crypto.krcDecode(data)` | 선택적 `krc1` 접두사가 있는 Base64 KRC를 시간 정보가 담긴 텍스트로 풉니다. |

AES-CBC 암호문을 Base64로 전송하고 임의의 16바이트 IV를 16진수로 전달하는 예입니다.

```js
const params = {mode: 'cbc', key, keyEncoding: 'hex', iv, ivEncoding: 'hex'};
const cipher = await host.crypto.aesEncrypt({...params, data: text, outputEncoding: 'base64'});
const clear = await host.crypto.aesDecrypt({...params, data: cipher, dataEncoding: 'base64'});
```

호스트는 입력과 압축 해제 크기를 제한합니다. 매개변수 오류는 `BAD_INPUT`입니다. 비밀번호, 비밀 정보, 쿠키, 서명된 임시 주소, 토큰을 로그, 테스트 데이터, 패키지에 남기지 마세요.

### 동기화 가사, 번역과 발음 반환하기

`lyrics`를 선언하고 곡 ID로 원문을 찾아 실제 형식을 반환합니다. 번역과 로마자 표기는 LRC의 줄별 시간을 사용할 수 있습니다.

```js
async lyrics({chapterId}) {
  const lyric = await authorizedLyricsFor(chapterId);
  return {
    format: 'yrc', text: lyric.original,
    translation: '[00:05.00]바닷바람',
    romaji: '[00:05.00]umikaze',
  };
}
```

| `format` | 시간 표시 예 |
| --- | --- |
| `lrc` | `[00:05.00]바닷바람`. 줄 안에 시간을 넣어 단어 단위로 표시할 수 있습니다. |
| `yrc` | `[5000,1000](5000,500,0)바닷(5500,500,0)바람`. 단어 시작은 절대 밀리초입니다. |
| `krc` | `[5000,1000]<0,500,0>바닷<500,500,0>바람`. 줄 시작 기준 상대 시간입니다. 압축했다면 `krcDecode`부터 사용합니다. |
| `qrc` | `[5000,1000]바닷(5000,500)바람(5500,500)`. 단어 시작은 절대 밀리초입니다. |
| `ttml` | `<p begin="00:00:05.000" end="00:00:06.000">바닷바람</p>`. TTML 전체를 전달합니다. |
| `vtt` | `WEBVTT`로 시작합니다. 큐 예: `00:00:05.000 --> 00:00:06.000` |
| `srt` | 순번, `00:00:05,000 --> 00:00:06,000`, 가사 순으로 쓰고 큐 사이에 빈 줄을 둡니다. |

시간 정보가 없으면 `plainText`를 추가합니다. 서비스가 명시한 연주곡에만 `instrumental:true`를 설정합니다. 가사가 아직 없는 곡과 연주곡은 다릅니다.

<a id="test"></a>

## 7. 테스트, 실제 네트워크 점검과 문제 해결

민감 정보를 제거한 데이터로 **생성한** 진입점을 점검합니다. JSON 소설 예제를 `test/my-books.test.mjs`에 넣고 URL, 응답 필드, 검증 조건을 실제 API에 맞추세요.

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import createPlugin from '../plugins/my-books/index.js';
import {createTestHost} from '../sdk/host-helpers.mjs';
import {validateManifest, validateMethods, validateResult} from '../sdk/validate.mjs';

test('예상한 책이 검색된다', async () => {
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
npm run smoke -- plugins/my-books --query="바다"
npm run pack -- plugins/my-books my-books.zip
```

명령별 차이는 다음과 같습니다.

| 명령 | 검증 범위 | 시점 |
| --- | --- | --- |
| `npm run check` | 오프라인 예제로 공식 템플릿 8종의 매니페스트와 메서드 규격 검증 | SDK나 템플릿 수정 후 |
| `npm test` | 민감 정보를 제거한 반복 가능한 오프라인 단위 테스트 | 커밋 전 |
| `npm run smoke -- <dir> [--query=검색어] [--settings='{...}']` | 실제 연결 점검: 매니페스트·구문·VM 검사 → `latest` / `search` → `detail`, 표지 HTTP 검사, `chapters` → `read` / `resolve` 및 전자책·첫 이미지·스트림 확인. `ratings` 선언 시 `lookupRating` 단계 자동 실행(순수 평점은 2단계, 혼합은 5단계) | 구현이나 수정 후, 설치 전 |
| `npm run pack -- <dir> [출력.zip]` | 매니페스트와 구문을 확인한 뒤 루트의 `manifest.json`과 `index.js`를 실행하지 않고 패키징 | 테스트 후 휴대폰으로 가져오기 전 |

`smoke`는 `fetch`, `URL`, `Buffer`, `process`가 없는 Node VM에서 실행되며 Orbis의 요청 헤더 및 도메인 제한을 적용합니다. 사용자 지정 헤더에는 `manifest.features`의 `account`가 필요합니다. `--item=<id>`, `--chapter=<id>`, `--rating-title=<제목>`, `--rating-year=<연도>`, `--rating-media=<video|novel|manga|audio>`, `--timeout=15000`, `--skip-media`, `--json`도 사용할 수 있으며, 로컬 서버나 사용자 지정 HTTP 프로토콜을 점검할 때는 `--unrestricted`(또는 `--no-sandbox`)와 `--header`·`--cookie`를 함께 사용하세요([11장](#unrestricted) 참고). 어떤 호스트에서도 검토하지 않은 스크립트는 실행하지 마세요.

| 상황 | 설치 방법 |
| --- | --- |
| 직접 수정한 내용 확인 | 내 정보 → 소스 관리 → 플러그인 설치에서 로컬 ZIP 선택 |
| 패키지 하나 공유 | 지원 버전의 소스 관리에서 HTTPS ZIP 직접 링크를 붙여넣고 매니페스트 확인 |
| 여러 커넥터와 업데이트 배포 | 내 정보 → 소스 관리 → 소스 목록 → 오른쪽 위 ‘저장소’에 HTTPS `index.json`을 입력하고 새로 고친 뒤 선택 및 확인 |

`smoke`는 휴대폰의 미러 선택 대신 경로를 포함한 기본 `baseUrl`과 `activeOrigin`을 사용합니다. 검색만 가능하다면 `--query`가 필요합니다. 3~4단계가 실패하면 `--skip-media`로 필드와 리소스 문제를 구분한 뒤 리소스 검사도 다시 실행합니다. Node VM은 앱의 근사 환경이며 보안 경계가 아닙니다. 명령 기록과 보고서에 인수나 서명 URL이 남을 수 있으므로 실제 인증 정보를 넘기거나 원본 출력을 공개하지 마세요.

| 오류 | 먼저 확인할 내용 |
| --- | --- |
| `PERMISSION_DENIED` | 사이트, 리디렉션, CDN, 포트, 헤더를 매니페스트와 대조합니다. 새 도메인은 다시 승인합니다. |
| `OUTPUT_INVALID` | 상세 ID, 페이지 처리, 비어 있지 않은 본문, MIME, 만료 시각을 확인합니다. |
| `PARSE_ERROR` | 인코딩, 필드, 선택자를 예제와 비교하고 로그인 페이지가 반환되지 않았는지 봅니다. |
| `AUTH_REQUIRED` | 세션이 없거나 만료됐으면 다시 로그인하고 `profile`을 호출합니다. |
| `ACCESS_DENIED` | 계정 권한을 확인합니다. 봇 차단·Cloudflare 검증 시 승인된 `verifyUrl`을 붙이면 격리 WebView 서랍이 열려 사용자가 수동 검증 후 메모리 세션에서 이어 읽을 수 있습니다. 정상 페이지가 없으면 생략합니다. |
| `CAPTCHA_REQUIRED` | 격리 WebView 검증 서랍에서 사용자가 원본 사이트 인증을 완료한 후 직접 재시도합니다. |
| `RATE_LIMITED` | 대기 시간을 지키고 초를 `retryAfterMs`로 변환합니다. 동시에 재시도하지 않습니다. |
| `NETWORK_ERROR` / `TIMEOUT` | 네트워크, 공개 HTTPS 인증서(유효하지 않은 인증서 및 HTTPS 다운그레이드 리디렉션 제외), 접근 가능 여부를 확인합니다. 구형 사이트 평문 HTTP는 확장 설정에서 사용자가 직접 켜야 합니다. |
| `SOURCE_ERROR` / `UNSUPPORTED_MEDIA` | 원본 API 오류이거나 지원하지 않는 스트림 형식입니다. 응답과 8종 영상 / 12종 오디오 MIME 계약을 확인합니다. |
| `PAYMENT_REQUIRED` / `VIP_REQUIRED` | 원본 사이트의 유료 또는 멤버십 권한이 필요합니다. 해당 오류를 그대로 반환합니다. |
| `UNSUPPORTED_METHOD` | 기능명, 내보낸 메서드, 호스트 버전을 확인합니다. |

실제 휴대폰에서 가져오기, 도메인 승인, 검색, 본문 열기 또는 재생을 확인하세요. 테스트 데이터의 URL만으로는 실제 접속, 오디오 디코딩, 로그인이나 설치를 확인할 수 없습니다.

<a id="publish"></a>

## 8. 무료 구독 목록 게시하기

커넥터를 `plugins/<이름>/`에 넣고 업데이트할 때 매니페스트 버전을 올린 뒤 루트 색인과 ZIP을 다시 만듭니다.

```sh
npm run market:build
npm test
npm run market:validate
```

**GitHub Pages.** 저장소를 포크하고 기본 브랜치를 `main`으로 설정한 뒤 Actions를 활성화합니다. Settings → Pages → Build and deployment의 Source에서 GitHub Actions를 선택합니다. Actions에서 **Publish connector subscription**을 수동 실행하고 배포되면 Pages 주소에 `/index.json`을 붙입니다. 이후 `main`에 푸시하면 자동으로 다시 배포됩니다. 저장소 주소가 아니라 프로젝트 하위 경로까지 포함한 Pages 주소를 사용하세요.

**Cloudflare Pages.** [빌드 설정](https://developers.cloudflare.com/pages/configuration/build-configuration/)에서 저장소를 연결하고 루트는 비워 둡니다. 빌드 명령은 `npm run market:build -- --site-dir _site`, 출력은 `_site`, Node는 20 이상입니다. Cloudflare가 `CF_PAGES_URL`을 제공합니다. 사용자 지정 도메인을 고정하려면 `MARKET_BASE_URL`을 지정합니다. 저장소 연결 없이 Direct Upload를 쓰려면 다음과 같이 실행합니다.

```sh
npm run market:build -- --base-url https://connectors.example.com --site-dir _site
node market/validate-index.mjs _site/index.json --verify-dist
npm run docs:build -- --site-dir _site
```

`_site`를 연결된 HTTPS 사이트에 업로드합니다. 상대 주소를 지원하는 버전이라면 기본 URL 없이 기존 루트의 `index.json`과 `dist/`를 바로 배포해도 됩니다.

**배포 검증.** 실제 `index.json`을 열고 등록된 ZIP 하나를 내려받은 뒤 Orbis에서 구독하고 설치합니다. 색인과 ZIP은 함께 배포해야 합니다. SHA-256이 맞지 않으면 검사를 건너뛰지 말고 일치하는 파일을 다시 배포한 뒤 구독을 새로 고치세요. 새 도메인은 사용자 승인이 필요합니다. 배포 권한이 있는 커넥터만 게시하세요.

<a id="compat"></a>

## 9. 단일 파일 JavaScript 확장 호환성

Orbis는 기본 `.zip` 패키지 외에도 아래 헤더가 있는 스크립트와 정적 JSON 배열 색인을 지원합니다. `fikushon`은 소설, `manga`는 만화, `bangumi`는 영상입니다. 도메인 승인과 동일한 샌드박스 규칙(기본 공개 HTTPS, 사용자 선택 기반 구형 평문 HTTP 호환, 격리 WebView 검증 서랍)이 적용됩니다. `@mirrors`는 쉼표 또는 공백으로 구분합니다. 전환 시 `this.webSite`는 기본 사이트 경로를 유지합니다.

가상의 `coast.js`는 네트워크 요청을 하지 않습니다. `latest` / `search`는 목록을, `detail`의 `episodes[].urls`는 목차를 제공합니다. `watch`는 소설이면 `content`, 만화면 이미지 `urls`, 영상이면 재생 리소스를 반환합니다.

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
    return page === 1 ? [{title:'해안', url:'/books/1'}] : [];
  }
  async search(query, page) {
    return (await this.latest(page)).filter(row => row.title.includes(query));
  }
  async detail(url) {
    return {title:'해안', url, desc:'가상의 단편 소설',
      episodes:[{title:'본문', urls:[{name:'1장', url:'/books/1/1'}]}]};
  }
  async watch(url) { return {content:['새벽에 바닷물이 빠졌다.']}; }
}
export default Coast;
```

호환 색인의 최상위는 배열입니다. 각 필드는 스크립트 헤더와 일치하며 `url`은 스크립트 하나를 가리킵니다. 8장의 ZIP 색인과 따로 호스팅하고 두 형식을 섞지 마세요.

```json
[
  {"package":"org.example.coast","name":"Coast Example","version":"1.0.0",
   "author":"Example","type":"fikushon","url":"https://catalog.example.com/coast.js"}
]
```

<a id="cms-vod"></a>

## 10. 표준 CMS VOD API(XML/JSON) 및 순수 데이터 미디어 매니페스트

네이티브 `.zip` 플러그인과 단일 `.js` 확장 외에도 Orbis 호스트는 **표준 CMS VOD API**(`type: 0` XML / `type: 1` JSON, 보통 `/provide/vod/` 경로의 `ac=list`, `ac=detail`, `t`, `pg`, `wd`, `ids`)와 **순수 데이터 단일·다중 저장소 미디어 매니페스트**(최상위에 `sites` / `lives` / `urls` / `storeHouse`를 담은 JSON)의 직접 가져오기를 기본 지원합니다. 외부 주소를 가져올 때 사용자가 출처 권한을 확인합니다.

아래는 순수 데이터 매니페스트의 최소 구조 예시입니다(예제 도메인에는 실제 서비스가 없습니다).

```json
{
  "sites": [
    {"key": "demo-vod", "name": "직접 운영하는 영상 아카이브", "type": 1, "api": "https://vod.example.com/api.php/provide/vod/"}
  ],
  "lives": [
    {"name": "공개 채널 목록", "type": 0, "url": "https://vod.example.com/live/channels.m3u"}
  ],
  "urls": [
    {"name": "단일 저장소 예시", "url": "https://manifest.example.com/single.json"}
  ],
  "storeHouse": [
    {"sourceName": "다중 저장소 예시", "sourceUrl": "https://manifest.example.com/multi.json"}
  ]
}
```

### 표준 Orbis 영상 플러그인으로 커스텀 CMS API 감싸기

상위 CMS에 자체 인증, 특수 필드 매핑, 필터나 업데이트 확인 로직이 필요하면 JS 샌드박스에서 표준 Orbis `video` 플러그인으로 감쌀 수도 있습니다. 아래 예제는 `filters`, `latest`, `search`, `detail`, `chapters`, `resolve`, `checkUpdate`와 표준 `$$$`(경로 구분) 및 `#` / `$`(회차 구분) 다중 경로 파싱을 구현합니다.

```js
const ORIGIN = 'https://vod.example.com';
const API = ORIGIN + '/api.php/provide/vod/';
const STREAM_ORIGINS = ['https://vod.example.com', 'https://cdn.example.com'];

function parseLines(row) {
  const names = String(row.vod_play_from || 'default').split('$$$');
  const groups = String(row.vod_play_url || '').split('$$$');
  return groups.map((group, gi) => {
    const lineId = `line-${gi + 1}`;
    const lineTitle = (names[gi] || `경로 ${gi + 1}`).trim() || lineId;
    const episodes = group.split('#').map((entry, ei) => {
      const idx = entry.indexOf('$');
      const title = (idx >= 0 ? entry.slice(0, idx) : `${ei + 1}화`).trim();
      const url = (idx >= 0 ? entry.slice(idx + 1) : entry).trim();
      return url ? {key: `ep-${ei + 1}`, title: title || `${ei + 1}화`, url, episodeNumber: ei + 1} : null;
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
    if (res.status === 404) throw host.error('NOT_FOUND', '항목을 찾을 수 없습니다');
    if (res.status === 429) throw host.error('RATE_LIMITED', '요청이 너무 많습니다');
    if (res.status < 200 || res.status >= 300) throw host.error('HTTP_ERROR', 'HTTP ' + res.status);
    try { return JSON.parse(res.body); } catch { throw host.error('PARSE_ERROR', 'CMS JSON 파싱 실패'); }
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
      const options = {'': '전체'};
      for (const c of data.class || []) options[String(c.type_id)] = String(c.type_name);
      return {items: {type: {title: '분류', options, default: ''}}};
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
      if (!row) throw host.error('NOT_FOUND', '항목을 찾을 수 없습니다');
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
      if (!row) throw host.error('NOT_FOUND', '항목을 찾을 수 없습니다');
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
      if (!row) throw host.error('NOT_FOUND', '항목을 찾을 수 없습니다');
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
      if (!sources.length) throw host.error('NOT_FOUND', '허용 도메인 내에 재생 가능한 스트림이 없습니다');
      return {kind: 'video', sources, subtitles: []};
    },
    async checkUpdate({itemId}) {
      const row = (await getJson(`ac=detail&ids=${encodeURIComponent(itemId)}`)).list?.[0];
      return row?.vod_remarks ? {update: String(row.vod_remarks)} : {};
    },
  };
}
```

### 지원 범위: 순수 데이터 표준 API와 크로스 플랫폼 JS 런타임

Android와 iOS에서 일관된 동작을 유지하기 위해 미디어 매니페스트 지원 범위는 다음과 같습니다.

- **순수 데이터 API와 JS 플러그인의 일관된 실행**: 표준 CMS VOD(`type: 0` XML / `type: 1` JSON), 순수 데이터 매니페스트, Orbis JS 플러그인은 두 OS에서 동일한 출처 권한과 메모리 한도로 동작합니다.
- **외부 `jar` / `spider` 네이티브 바이트코드 미지원**: 외부 JVM/DEX 바이트코드는 iOS에서 크로스 플랫폼으로 실행할 수 없으므로 건너뜁니다. 커스텀 파싱 로직은 표준 Orbis JS 플러그인으로 작성하세요.
- **모듈형 확장 구조**: 모든 파서는 표준 플러그인이나 순수 데이터 피드로 필요에 따라 연결하여 코어 플레이어를 간결하고 일관되게 유지합니다.

<a id="unrestricted"></a>

## 11. 비샌드박스 완화 모드 및 사용자 지정 요청 클라이언트 가이드

Orbis는 두 가지 네트워크 실행 모드를 제공합니다. 새로 설치된 확장에 기본 적용되는 **기본 격리 모드**(`manifest.permissions.network.origins`의 공개 HTTPS 범위로 실행)와, 개별 플러그인 신뢰 또는 소스 관리의 전역 설정으로 켜는 **완화 네트워크 모드**입니다. 일반 공개 사이트 커넥터는 기본 모드에 맞추고, 자체 호스팅 서비스·LAN 도구·커스텀 HTTP 프로토콜을 다룰 때는 완화 모드를 활용할 수 있습니다.

### 세 가지 실행 모드 비교: 기본 샌드박스, 단일 플러그인 신뢰, 전역 샌드박스 해제

| 항목 | 기본 샌드박스(미신뢰 확장 기본값) | 단일 플러그인 신뢰(확장 상세에서 개별 허용) | 전역 네트워크 샌드박스 해제(소스 관리) |
| --- | --- | --- | --- |
| 적용 범위 | 새로 설치되거나 개별 신뢰하지 않은 모든 플러그인 | 사용자가 명시적으로 신뢰한 단일 플러그인 | 설치된 전체 플러그인(자체 호스팅·개발 검증 전용 권장) |
| 출처 및 프로토콜 | `manifest.permissions.network.origins`의 공개 HTTPS만 허용(구형 HTTP는 별도 허용 및 무인증) | 유효한 `http://` / `https://`(`127.0.0.1`, LAN, 동적 미러 포함) 허용, `file://`·`javascript:`·제어 문자 주입은 계속 차단 | 왼쪽과 동일, 동적 호스트 및 내부 서비스 허용, 위험 스킴·CRLF 주입 차단 |
| HTTP 메서드 및 헤더 | `GET` / `POST`만 허용, 커스텀 헤더는 `account` 선언 필수 및 예약 헤더 미지원 | `GET` / `POST` / `PUT` / `DELETE` / `PATCH` / `HEAD`와 사용자 지정 프로토콜 헤더 허용 | 왼쪽과 동일, 전체 응답 헤더와 `setCookies` 반환 |
| 리디렉션 및 쿠키 | HTTPS 자동 추적, `cookieMode: 'isolated'` 독립 암호화 저장소 강제 | `followRedirects: false`로 3xx 직접 처리, `cookieMode: 'isolated' \| 'manual'` 지원 | 동일 세션 공유용 `cookieMode: 'shared'` 추가 지원 |
| 바이너리 및 응답 한도 | UTF-8 / 지정 문자셋 텍스트, 표준 응답 크기 한도 | `bodyEncoding: 'base64'`, `responseEncoding: 'base64'`, `maxBytes` 최대 32 MB | 왼쪽과 동일, 최대 32 MB 스트리밍 한도 |
| 적합한 용도 | 공개 카탈로그 배포, 일반 공개 사이트 커넥터 | 개인 NAS, LAN 서비스, 커스텀 REST/바이너리 프로토콜 플러그인 | 로컬 개발 디버깅, 내부 게이트웨이 다중 플러그인 세션 공유 |

어느 모드에서도 JS 런타임은 로컬 파일 시스템(`fs`) API를 노출하지 않으며, 사이트 확인 챌린지는 `verifyUrl`을 통해 앱 내 가시 WebView로 전달합니다.

### 플러그인 내부에 사용자 지정 요청 클라이언트(Custom Request Client) 구성하기

비샌드박스 / 완화 모드에서는 `host.http.request(...)`(`host.request(...)`와 동일)를 감싸 재사용 가능한 요청 클라이언트를 만들 수 있습니다. 커스텀 `method`·프로토콜 헤더·`base64` 바이너리 송수신·`followRedirects: false`로 302와 `headers.location`·`setCookies` 직접 제어·`cookieMode: 'manual'` 세션 관리가 가능하며, 사이트 검증이 필요할 때는 `verifyUrl`을 포함한 `CAPTCHA_REQUIRED` / `ACCESS_DENIED`를 던져 앱의 가시 WebView에서 사용자가 직접 검증하도록 넘깁니다.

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
      if (res.status === 401) throw host.error('AUTH_REQUIRED', '로그인이 필요합니다');
      if (res.status === 403 && res.headers['x-verify-path']) {
        // 앱의 가시 WebView로 넘겨 사용자가 직접 검증(자동 우회 금지)
        throw host.error('CAPTCHA_REQUIRED', '검증 페이지에서 직접 확인을 완료해 주세요', {
          verifyUrl: baseUrl + res.headers['x-verify-path'],
        });
      }
      if (res.status < 200 || res.status >= 300) throw host.error('HTTP_ERROR', 'HTTP ' + res.status);
      return res;
    }
    throw host.error('HTTP_ERROR', '리디렉션 횟수가 너무 많습니다');
  };
}
```

### `--unrestricted`로 로컬 연동 점검 및 자동화 검증하기

`scripts/smoke.mjs`는 비샌드박스 완화 모드로 4단계 점검을 실행하고 콘솔 및 `--json` 보고서에 실행 모드(`mode: "unrestricted"` 또는 `"sandbox"`)를 명확히 표시합니다. 로컬 `http://127.0.0.1:8080`이나 LAN 서버와 연동할 때 반복 지정 가능한 `--header`와 `--cookie`로 헤더·세션을 주입할 수 있습니다. 오프라인 단위 테스트에서는 `createTestHost({manifest, unrestricted: true, request})`와 `validateResult(method, res, manifest, input, {unrestricted: true})`를 사용하세요.

```sh
# 비샌드박스 완화 모드 점검(--no-sandbox와 동일)
npm run smoke -- ./plugins/my-plugin --query="sea" --unrestricted \
  --header "X-Client-Proto: 2.0" --header "X-Trace-Id: dev-1" \
  --cookie "session=dev_fixture"

# mode 필드가 포함된 JSON 보고서 출력
npm run smoke -- ./plugins/my-plugin --query="sea" --no-sandbox --json
```

| 자주 겪는 문제 | 원인 및 해결 방법 |
| --- | --- |
| 옵션 없이 `smoke` 실행 시 `PERMISSION_DENIED` | 기본 엄격 `sandbox` 모드는 `http://`, 로컬 IP, `PUT`/`PATCH`/`DELETE`/`HEAD`, `base64` 페이로드, 미선언 헤더를 차단합니다. 로컬 연동에는 `--unrestricted`를 쓰고, 공개 배포 전에는 기본 모드도 통과하는지 확인하세요 |
| `followRedirects: false`에서 `setCookies`가 비어 있음 | `--unrestricted`로 실행했는지 확인하고, 단일 문자열 헤더 대신 배열 `res.setCookies`를 읽으세요 |
| `cookieMode: 'manual'`에서 이전 쿠키가 자동 첨부되지 않음 | `manual` 모드는 호스트 쿠키 저장소를 쓰지 않으므로 `res.setCookies`를 직접 저장해 `headers.Cookie`로 전달해야 합니다 |
| `bodyEncoding: 'base64'`에서 `BAD_INPUT` | 줄바꿈이나 잘못된 문자가 없는 올바른 Base64 문자열인지 확인하세요 |
| 큰 응답에서 `maxBytes` 초과 오류 | 비샌드박스 모드 최대치는 `33554432`(32 MB)이며, 더 큰 미디어는 네이티브 다운로더/플레이어 스트리밍에 맡겨야 합니다 |

### 7가지 범용 `host.*` 기본 API와 `custom-protocol` 스캐폴드 템플릿

Orbis 0.1 호스트와 로컬 테스트·점검 도구(`createTestHost`, `scripts/smoke.mjs`)는 아래 **7개 범용 `host.*` 기본 API 그룹**을 1:1로 제공합니다. 브라우저나 Node 전역 객체 없이도 캐시, 제로카피 바이트 처리, RFC/GB 서명·암호화, 압축, 쿠키, 런타임 정보 조회, 안전한 백오프 재시도를 깔끔하게 구현할 수 있습니다.

| 기능 그룹 | 주요 메서드 / 속성 | 설명 및 제한 |
| --- | --- | --- |
| `host.http` | `host.http.request(req)`(`host.request`와 동일) | 커스텀 HTTP 메서드(`GET`/`POST`/`PUT`/`DELETE`/`PATCH`/`HEAD`), 커스텀 헤더, `followRedirects: false`, `cookieMode`, `base64` 바이너리 송수신, `maxBytes`(비샌드박스 최대 32 MB) 및 **`responseCacheKey` / `responseCacheTtlMs`**(`1000..3600000` ms, 기본 `600000`, 응답 바이트를 `host.cache`에 직기록하고 `body: ''`, `bodyCacheKey`, `byteLength`/`bodyLength`, `content-range`/`content-length`/`accept-ranges` 메타데이터 유지) |
| `host.cache` | `get`, `readSlice`, `set`, `copySlice`, `writeSlice`, `compose` / `concat`, `has`, `size`, `remove`, `keys`, `clear` | 플러그인당 **16 MiB 순수 메모리 휘발성 LRU 바이트 캐시(디스크 미저장)**. 대용량 바이너리를 Base64로 JS 힙에 왕복시키지 않고 슬라이스·부분 덮어쓰기·조립 처리 |
| `host.storage` | `get(key)`, `set(key, value, {ttlMs?})`, `remove(key)`, `keys()`, `clear()` | 플러그인별 격리 KV 캐시(`ttlMs` 만료 지원, 한도 **128개 키 / 총 256 KB**) |
| `host.crypto` | `sm3`, 확장 `md5`/`sha1`/`sha256`/`sha512`(바이너리·`cacheKey` 지원), `hmacSha1`/`hmacSha512`, `aesEncrypt`/`aesDecrypt`(`padding: 'pkcs7' \| 'none'`), `aesGcm*`, `aesCtr*`, **`aesCtrEncryptBatch`/`aesCtrDecryptBatch`**, `gzip*`, `zlibDeflate` | 표준 GB/T 32905-2016 `sm3`, 바이너리·`cacheKey` 해시, 무패딩 AES, 배치 비정렬 AES-CTR(8/16바이트 IV, 임의 `skipBytes >= 0`, `cacheKey` → `outputCacheKey`), 2 MiB 출력 상한을 둔 gzip/zlib |
| `host.cookies` | `get(url)`, `set(url, cookieHeader)`, `clear(url?)` | 도메인 범위 세션 쿠키 관리(`Set-Cookie` 속성 및 `k=v; ...` 문자열 지원, 플러그인 쿠키 저장소와 동기화). 기본 샌드박스에서는 출처 검증과 방어 쿠키 차단을 유지 |
| `host.runtime` | 읽기 전용 동결 객체: `platform`, `apiVersion: '0.1'`, `unrestricted`, `userAgent` | 현재 호스트 플랫폼, API 버전, 비샌드박스 완화 모드 활성화 여부, 기본 UA를 동기 반환 |
| `host.sleep` | `sleep(ms)` | `0..10000` ms 범위로 클램핑되는 취소 가능 대기(취소 시 `CANCELLED` 오류) |

바로 실행할 수 있는 [custom-protocol](../templates/custom-protocol/index.js) 템플릿은 위 7개 그룹과 루프백 `proxy()` 훅을 모두 조합한 중립 예제(암호화 핸드셰이크 + 302 수동 처리 + `host.storage` 토큰/경로 TTL 캐시 + `hmacSha512` 요청 서명 + `gzipDecompress` 응답 해제 + `responseCacheKey` / `host.cache` / `sm3({cacheKey})` / `aesCtrDecryptBatch(skipBytes)` + `proxy()` 임의 Range 탐색 + 403 시 `verifyUrl`이 포함된 `ACCESS_DENIED` 반환)를 제공합니다.

```sh
# 1. 커스텀 프로토콜 커넥터 스캐폴드 생성
npm run create -- --template custom-protocol \
  --id org.example.myproto --name "내 프로토콜 소스" \
  --origin https://api.example.com --out plugins/my-proto

# 2. 로컬 개발 서버를 대상으로 비샌드박스 4단계 스모크 테스트 실행
npm run smoke -- plugins/my-proto --query="sea" --unrestricted \
  --settings='{"baseUrl":"http://127.0.0.1:8080"}'
```

```js
// 6개 host.* 기본 API 조합 예시(중립 예제 도메인, Node/브라우저 전역 미사용)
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

### 이번 릴리스 신규 프로토콜 요약: 라이브 상호작용, 중첩 답글, 만화 타일 복원, 대규모 필터

| 기능 영역 | 추가된 타입 / 메서드 / 필드 | 용도 |
| --- | --- | --- |
| 라이브 상호작용 | `sendDanmaku`, `liveEmotes`, `PluginLiveEmote`, `PluginLiveEmoteGroup`, 확장 `DanmakuComment`(`sender` / `badge` / `emoteUrl` / `emoteText` / `emoteWidth` / `emoteHeight`), `liveDanmaku.emotes` | 라이브 방송 탄막·스티커 전송, 그룹별 이모티콘 패널 로드, 발신자·배지·이미지 이모티콘 실시간 렌더링 |
| 리뷰 중첩 답글 | `postReview({itemId, parentId, replyToId, replyToAuthor, content})`, `Review`(`parentId` / `replyToAuthor` / `replies`) | 특정 리뷰·대댓글에 직접 답글을 작성하고 리뷰 목록에서 중첩 답글 트리를 인라인 반환 |
| 만화 타일 재배열 | `Resource.imageTransform`(`horizontalReverse` / `verticalReverse` / `grid` / `slices` + `remainder: 'even' \| 'last' \| 'first'`) 및 `imageTransform` / `decodeImage` 훅 | 분할된 만화 띠·그리드 이미지를 선언적으로 복원. 크기 의존 규칙은 `imageTransform({url, width, height})` 또는 `decodeImage`로 동적 계산 |
| 탐색 대규모 필터 | `FilterGroup.optionGroups` 및 `{keep: true}` | 수백~수천 개 필터 항목을 그룹으로 묶어 표시하고, 변경되지 않은 차원에는 `{keep: true}`를 반환해 호스트 캐시 재사용 |

```js
// 1) 라이브 이모티콘·리치 탄막  2) 중첩 답글  3) 만화 타일 복원  4) 그룹 필터·캐시 유지
export const snippets = {
  liveEmotes: async () => ({
    groups: [{
      id: 'basic', title: '기본',
      emotes: [{id: 'wave', text: '[인사]', url: 'https://live.example.com/e/wave.png', width: 48, height: 48}],
    }],
  }),
  sendDanmaku: async ({itemId, text, color = '#FFFFFF', emoteId}) => ({ok: true, message: `${itemId}:${emoteId || text}:${color}`}),
  nestedReview: {
    id: 'r1', author: '독자 A', content: '전개가 탄탄합니다',
    replies: [{id: 'r1-1', parentId: 'r1', author: '독자 B', replyToAuthor: '독자 A', content: '공감해요'}],
  },
  mangaPage: {
    url: 'https://img.example.com/ch1/01.jpg',
    imageTransform: {type: 'verticalReverse', count: 10, remainder: 'last'},
  },
  filters: async ({filter = {}}) => ({
    items: {
      catalog: filter.catalog?.length ? {keep: true} : {
        title: '목록',
        optionGroups: [{title: '문학', options: {classic: '고전', essay: '수필'}}],
      },
    },
  }),
};
```

### 16 MiB 휘발성 메모리 캐시, 암호화 보강 및 범용 루프백 스트림 프록시(`host.cache` / `proxy()`)

동적 M3U8 재생목록 재작성, 단기 서명 URL의 Range 갱신, 자체 호스팅 사설 암호화 스트림의 임의 탐색(Random Seek) 등 범용 스트리밍 프로토콜 시나리오를 위해 Orbis 0.1은 제로카피 메모리 바이트 핸들과 루프백 스트림 프록시 계약을 제공합니다.

| 기능 영역 | 핵심 API / 필드 | 동작 및 제약 |
| --- | --- | --- |
| HTTP 메모리 캐시 직기록 | `host.http.request({ responseCacheKey, responseCacheTtlMs? })` | TTL `1000..3600000` ms(기본 `600000`). 원본 응답 바이트를 `host.cache`에 직접 쓰고 `body: ''`, `bodyCacheKey`, `byteLength`/`bodyLength` 및 `content-range`·`content-length`·`accept-ranges`·`content-type` 등 전체 메타데이터를 보존 |
| 16 MiB 휘발성 바이트 캐시 | `host.cache.{get, readSlice, set, copySlice, writeSlice, compose, concat, has, size, remove, keys, clear}` | 플러그인당 **16 MiB 순수 메모리 LRU 캐시(디스크 미기록)**. `readSlice` 기본값은 `'base64'`이며 `writeSlice` / `compose` / `concat`은 `{ cacheKey, offset?, length? }`와 `{ data, encoding? }`를 함께 조합 가능 |
| 암호화 보강 | `host.crypto.sm3`, 확장 `md5`/`sha1`/`sha256`/`sha512`, `aesEncrypt`/`aesDecrypt(padding)`, `aesCtrEncryptBatch`/`aesCtrDecryptBatch` | `sm3` 기본 64자리 소문자 hex. 5종 해시 모두 바이너리 `inputEncoding`과 `{ cacheKey, offset?, length? }` 지원(`sha256`/`sha512`의 기존 문자열 2번째 인자 호환 유지). AES는 `padding: 'pkcs7' \| 'none'`(무패딩은 16바이트 양의 배수) 지원, 배치 AES-CTR는 8/16바이트 IV·임의 비16바이트 정렬 `skipBytes >= 0`·`outputCacheKey` 제로카피 출력 지원 |
| 범용 루프백 스트림 프록시 | `VideoSource.proxy: { path?, params? }` + 내보낸 `proxy(input, host)` | `proxy` 선언 시 `url` 생략 가능하며 동일 `resolve()` 내 여러 회선이 각기 다른 `params`를 가질 수 있음. `VideoGateway`가 `HEAD`와 원본 `Range`를 원형 전달하며 `body` / `bodyBase64` / `bodyCacheKey`(`releaseAfterSend: true`는 전송 중 LRU 축출을 잠그고 전송 완료·연결 해제 시 자동 해제) 또는 `upstream` 반환을 지원(요청당 30초 타임아웃, 플레이어 탐색 연결 해제 시 진행 요청 취소) |

```js
// 자체 호스팅 사설 암호화 스트림의 임의 Range 탐색 예제(중립 example.com, JS 힙 Base64 왕복 제로)
export const streamProxyExample = {
  resolve: async ({chapterId}) => ({
    kind: 'video',
    sources: [{
      id: 'private-mp4', label: '1080P 루프백 프록시', mimeType: 'video/mp4', expiresAt: null,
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

### 범용 계정 컬렉션·동기화·항목 액션, 다중 서브소스 격리 및 소스 전환 메타데이터(Orbis `v0.1.3+`)

원격 컬렉션 관리, 계정 상태 동기화, 항목별 컨텍스트 액션, 다중 서브소스 통합을 구현하는 커넥터를 위해 SDK `v1.3.0`(Orbis `v0.1.3+` 대응)은 하위 호환 프로토콜 세트를 제공합니다.

| 기능 영역 | 핵심 API / 필드 | 한도 및 호스트 동작 |
| --- | --- | --- |
| 원격 컬렉션 | `features: ["accountCollections"]` + `accountCollections` / `mutateCollection` | 고유 컬렉션 최대 128개(불투명 `id` 1–128자 제어문자 금지, `title` ≤ 80, `subtitle` ≤ 160, `kind`: `favorite\|playlist\|watchlist\|shelf\|custom`, 루트 `canCreate`). `mutateCollection`은 `action: 'add' \| 'remove' \| 'create'` 지원(`create` 시 `title` 필수) |
| 범위 지정 상태 동기화 | `features: ["accountSync"]` 또는 `["accountSync:<scope>"]` + `syncAccountState` | 광범위 `accountSync`는 `favorite`과 `progress`를 동기화하며 세분화 범위는 `/^accountSync:[a-z][a-zA-Z0-9_-]{0,27}$/`(`favorite`/`progress`/`history`/`bookshelf`/`watchLater` 등)를 따름. 프라이빗 모드·공간 전환 시 외부 요청 없이 자동 건너뜀 |
| 항목 컨텍스트 액션 | `features: ["itemActions"]` + `itemActions` / `runItemAction` | `contextMenu`/`detail`/`player` 위치별 최대 16개 액션(`id` 1–128, `label` 1–64, `subtitle` ≤ 140, `confirmText`/`confirm` ≤ 240, 허용 아이콘 15종, 최대 64개 옵션 `picker`). `runItemAction`은 `{ ok, active?, message? }`(`message` ≤ 240) 반환 |
| 다중 서브소스 및 전환 | `subSources`, `loginUi`(`scopeKey`/`origin`), `subSourceId`, 전환 메타데이터, `settings()` `role: 'line'`, 다차원 `search()` | `manifest.json` / `loginUi()`에 `subSources`를 선언해 서브소스별 자격 증명을 격리(`subSourceId` 누락 시 실패 닫힘). 항목에 `subSourceId`와 `sourceName`/`subSource`/`siteName`/`latestChapter`/`chapterCount`/`isComplete`를 포함하고, `settings()` `role: 'line'`으로 탐색 회선 전환, `search()`에서 `filter`/`field`/`authorId`/`tagId`를 처리 |

```js
// 다중 서브소스 격리, 계정 컬렉션/동기화/항목 액션 및 탐색 회선 연동 예제(중립 example.com)
export const accountAndSubSourceExample = {
  settings: async () => ({
    items: [{key: 'line', title: '탐색 회선', type: 'radio', role: 'line', defaultValue: 'alpha', options: {alpha: '카탈로그 갑', beta: '카탈로그 을'}}],
  }),
  loginUi: async () => ({
    scopeKey: 'site', defaultSubSource: 'alpha',
    subSources: [
      {id: 'alpha', label: '카탈로그 갑', origin: 'https://alpha.example.com', fields: [{key: 'token', label: '토큰', type: 'password', secret: true}]},
      {id: 'beta', label: '카탈로그 을', origin: 'https://beta.example.com', fields: [{key: 'token', label: '토큰', type: 'password', secret: true}]},
    ],
  }),
  search: async ({query, filter, field, authorId, tagId}) => ({
    items: [{
      id: 'alpha:b1', title: `별바다의 편지 (${query || field || 'all'})`, url: 'https://alpha.example.com/b/1',
      subSourceId: 'alpha', sourceName: '카탈로그 갑', latestChapter: '88화 귀항', chapterCount: 88, isComplete: false,
      metadata: {subSourceId: 'alpha', latestChapter: '88화 귀항', chapterCount: 88, filter, authorId, tagId},
    }],
    nextPage: null,
  }),
  accountCollections: async ({subSourceId}) => ({
    canCreate: true,
    collections: [{id: `${subSourceId}:fav`, title: '즐겨찾기', kind: 'favorite', count: 6, writable: true, containsItem: false}],
  }),
  mutateCollection: async ({action, collectionId, title, subSourceId}) => ({
    ok: true, collectionId: collectionId || `${subSourceId}:col-1`, message: `${action}:${title || collectionId}`,
  }),
  syncAccountState: async ({event, itemId, active, progress, subSourceId}) => ({
    ok: true, synced: true, message: `${subSourceId}:${event}:${itemId}:${active ?? progress ?? ''}`,
  }),
  itemActions: async ({placement}) => ({
    actions: [{
      id: 'move-folder', label: '폴더로 이동', subtitle: placement, icon: 'folder', confirmText: '폴더를 변경할까요?',
      picker: {title: '대상 폴더 선택', multiSelect: true, options: [{id: 'g1', label: '추천', selected: true}, {id: 'g2', label: '읽을 목록'}]},
    }],
  }),
  runItemAction: async ({actionId, selectedOptionIds = []}) => ({ok: true, active: true, message: `${actionId}:${selectedOptionIds.join(',')}`}),
};
```

### 기존 스크립트 및 커스텀 스트림 프로토콜 → Orbis `host.*` 빠른 매핑표

기존 Python/JS 카탈로그 스크립트, 커스텀 HTTP 클라이언트 또는 로컬 스트림 어댑터를 Android/iOS 공용 Orbis 0.1 플러그인으로 이식할 때는 Node/브라우저 전역 API 대신 아래 네이티브 런타임 기능에 직접 대응시키세요:

| 기존 스크립트 / 프로토콜 패턴 | Orbis 0.1 네이티브 대응 기능 | 이식 시 유의사항 및 제약 |
| --- | --- | --- |
| HTTP 클라이언트(`requests` / `fetch` / `axios`) | `host.http.request(...)` | 바이너리 `Range` 스트림은 `responseCacheKey`로 직기록. 커스텀 메서드/헤더, `followRedirects: false`, `cookieMode: 'manual'`, LAN/평문 HTTP가 필요하면 `manifest.description`에 확장 상세에서 **단일 플러그인 신뢰 / 완화 네트워크 모드**를 켜도록 안내(Orbis `v0.1.2+`) |
| 로컬 HTTP 스트림 프록시 / `Range` 재작성기 / 바이트 오프셋 어댑터 | `VideoSource.proxy: { path, params }` + `async proxy(input, host)` 내보내기 | JS에서 로컬 TCP 소켓이나 HTTP 서버를 열려고 하지 마세요. `host.cache.{readSlice,writeSlice,copySlice,compose}`(16 MiB 휘발성 RAM LRU 캐시)를 활용해 제로카피 `bodyCacheKey` + `releaseAfterSend: true` 반환 |
| 암호화 / 압축 / 분할 스트림 변환 | `host.crypto.*`(`md5`, `sha1`, `sha256`, `sha512`, `sm3`, `hmac*`, `padding: 'none'` 지원 `aesEncrypt`/`aesDecrypt`, `aesGcm*`, `aesCtr*`, `aesCtrDecryptBatch`, `gzip*`, `zlib*`) | `aesCtrDecryptBatch`는 8/16바이트 IV와 임의의 비16바이트 정렬 `skipBytes`를 `host.cache` 위에서 직접 처리. 네이티브 미지원 프리미티브(타원 곡선 / P-256 등)만 순수 JS로 구현 |
| 영속 상태 및 세션 | `host.storage.{get,set,remove}` 및 `host.cookies.{get,set,clear}` | `host.storage`는 `ttlMs` 만료 지원(128키 / 256 KiB), `host.cookies`는 도메인 범위 세션 쿠키 동기화 |
| HTML / XPath / 레거시 문자셋 | `host.html.{select,first,xpath,blocks}` 및 `host.charset.{encodeComponent,encodeForm}` | 정적 스냅샷(`node.attrs.*`) 및 UTF-8 / GBK / GB18030 / Latin-1 인코딩 |
| 모바일 동시성 및 속도 제어 | `host.sleep(ms)` + 상한 있는 `Promise.all` | 데스크톱 스레드 풀 대신 모바일 친화적인 소규모 동시성(예: 4–6개) 유지 |

<a id="ratings"></a>

## 12. 범용 멀티 플랫폼 평점·리뷰 플러그인(`features: ["ratings"]`)

Orbis는 하나의 범용 평점·리뷰 계약(`features: ["ratings"]` + `lookupRating(input)`)을 제공합니다. 개발자는 동일한 인터페이스로 영화·드라마·애니메이션·도서·만화·음악을 다루는 임의의 외부 평점 플랫폼을 연결할 수 있으며, 사용자는 앱에 여러 독립 평점 플러그인을 동시에 설치할 수 있습니다. 작품 상세 화면을 열면 호스트가 각 평점 플러그인을 병렬 호출해 점수 카드, 별점 분포, 순위, 한줄평을 자동으로 집계합니다.

### `lookupRating(input)` 규격과 다중 만점 척도 대응

순수 평점 플러그인은 `manifest.json`에 `"features": ["ratings"]`를 선언하고 `lookupRating(input)`과 선택적 `settings()`만 내보내면 검증을 통과합니다(임시 `search`/`detail`/`chapters`/`resolve` 불필요). 기존 카탈로그 커넥터에 `"ratings"`를 추가해 혼합형으로 구성할 수도 있습니다. 점수는 임의 양수 `scale`(기본 `10`, 5점·10점·100점제 모두 지원)을 허용하며 일치 항목이 없을 때는 `null`을 반환합니다.

| 구분 및 필드 | 타입과 설명 |
| --- | --- |
| 입력 `title` / `originalTitle` | 필수 제목과 선택적 원제(정확 일치 및 별칭 매칭용) |
| 입력 `year` / `season` / `author` | 선택적 공개 연도, 시즌 번호, 저자/감독/출연진(동명 작품 구분용) |
| 입력 `mediaType` / `mediaKind` / `externalIds` | 미디어 유형(`video` / `novel` / `manga` / `audio`), 세부 분류, 표준 외부 ID 맵(`catalogId`, `isbn`, `isrc` 등) |
| 입력 `maxReviews` / `settings` | 요청 리뷰 최대 건수와 선택적 API 키·선호 언어 등 플러그인 설정값 |
| 출력 `score` / `scale` / `votes` / `rank` | 점수(`0 <= score <= scale`), 양수 만점 척도(기본 `10`, 예: `5` / `10` / `100`), 참여 인원, 양의 정수 순위 |
| 출력 `distribution` / `summary` / `tags` | 선택적 5구간 또는 10구간 별점 분포 배열(음이 아닌 건수 또는 비율), 요약, 태그 목록 |
| 출력 `provider` / `providerWorkId` / `url` / `reviews` | 제공처 이름, 외부 작품 ID, 허용 출처 내 상세 URL, 중첩 `replies`를 지원하는 `Review[]` |

### `rating-provider` 템플릿으로 시작하고 `smoke --rating-title`로 점검하기

바로 사용할 수 있는 [rating-provider](../templates/rating-provider/index.js) 템플릿은 선택적 `settings()`(API 키·선호 언어·만점 척도 변환), `externalIds` 우선 매칭, 제목+연도+저자+미디어 유형 가중치 매칭, `host.storage` TTL 캐싱, 다중 척도 변환, `verifyUrl` 기반 수동 보안 검증 흐름을 보여 줍니다([템플릿 안내](../templates/rating-provider/README.md) 참고):

```sh
# 1. 범용 평점 플러그인 스캐폴드 생성
npm run create -- --template rating-provider \
  --id org.example.myratings --name "샘플 평점 라이브러리" \
  --origin https://ratings.example.com --out plugins/my-ratings

# 2. --rating-title / --rating-year / --rating-media로 평점 조회 점검
npm run smoke -- plugins/my-ratings \
  --rating-title="별바다의 편지" --rating-year=2026 --rating-media=video

# 3. JSON 보고서 출력 또는 로컬 테스트 서버 연결(--unrestricted)
npm run smoke -- plugins/my-ratings \
  --rating-title="별바다의 편지" --rating-year=2026 --rating-media=video \
  --unrestricted --settings='{"baseUrl":"http://127.0.0.1:8080"}' --json
```

```js
// 최소 평점 플러그인 예제(중립 도메인, 5/10/100점제 및 host.storage 캐시 지원)
export default function createPlugin(host) {
  const origin = 'https://ratings.example.com';
  return {
    async settings() {
      return {items: [{key: 'apiKey', title: 'API 키(선택)', type: 'secret', secret: true}]};
    },
    async lookupRating({title, year, mediaType, externalIds, maxReviews = 5, settings = {}}) {
      if (!title?.trim()) throw host.error('BAD_INPUT', '작품 제목이 필요합니다');
      const key = 'rating:' + (await host.crypto.sha256(`${title}|${year || ''}|${mediaType || ''}`, 'hex')).slice(0, 24);
      const cached = await host.storage.get(key);
      if (cached) return JSON.parse(cached);
      const query = `q=${encodeURIComponent(title.trim())}${year ? '&year=' + encodeURIComponent(year) : ''}` +
        `${settings.apiKey ? '&api_key=' + encodeURIComponent(settings.apiKey) : ''}`;
      const res = await host.request({url: `${origin}/v1/search?${query}`, headers: {Accept: 'application/json'}});
      if (res.status === 403) throw host.error('ACCESS_DENIED', '보안 확인을 완료해 주세요', {verifyUrl: origin + '/verify'});
      if (res.status === 404) return null;
      if (res.status !== 200) throw host.error('HTTP_ERROR', 'HTTP ' + res.status);
      const hit = JSON.parse(res.body).items?.[0];
      if (!hit) return null;
      const result = {
        provider: '샘플 평점 라이브러리', providerWorkId: String(hit.id), url: `${origin}/works/${encodeURIComponent(hit.id)}`,
        score: hit.score, scale: hit.scale ?? 10, votes: hit.votes, rank: hit.rank,
        distribution: hit.distribution, tags: hit.tags,
        reviews: (hit.reviews ?? []).slice(0, maxReviews), // 중첩 replies 지원
      };
      await host.storage.set(key, JSON.stringify(result), {ttlMs: 1800_000});
      return result;
    },
  };
}
```

이 저장소는 Orbis 0.1 커넥터 규격, 8종 기본 템플릿, 오프라인 테스트 도구, Agent Skill 및 퍼블릭 도메인 참고 예제를 제공합니다.

**이용 안내 및 면책 고지**

- 본 가이드와 예제의 모든 주소 및 데이터는 `example.com` 자리표시자 예제 또는 합성 테스트 데이터이며, 제3자의 저작권 보호 콘텐츠나 상업 사이트용 커넥터를 제공, 호스팅 또는 내장하지 않습니다.
- 개발자와 사용자는 적법하게 공개된 소스, 퍼블릭 도메인 또는 권한을 부여받은 데이터 소스에만 연결하고 관련 법령, 대상 서비스 약관, 지식재산권 및 접근 제한을 준수해야 합니다.
- 제3자가 직접 작성, 설치 또는 배포하는 확장 기능은 해당 작성자와 사용자의 책임이며, 이 오픈소스 프로젝트와의 제휴나 보증을 의미하지 않습니다.
