# 첫 Orbis 커넥터 만들기

이용 권한이 있는 작품 하나를 고릅니다. 검색하고 상세 정보를 연 다음 한 장을 읽거나 한 곡을 재생해 보세요. 순위, 필터, 가사, 로그인은 이 과정이 제대로 작동한 뒤에 추가합니다.

1. [템플릿 6종으로 10분 안에 시작하기](#start)
2. [선택 기능 목록: manifest.features](#features)
3. [HTML 선택자, 내장 JSON, SSR과 GBK](#data)
4. [재생 경로, 미러와 탐색 화면의 도메인 전환](#lines)
5. [계정 로그인과 사용자 인증](#login)
6. [암호화 도구와 동기화 가사](#lyrics)
7. [테스트, 실제 네트워크 점검과 문제 해결](#test)
8. [무료 구독 목록 게시하기](#publish)
9. [단일 파일 JavaScript 확장 호환성](#compat)

<a id="start"></a>

## 1. 템플릿 6종으로 10분 안에 시작하기

AI에 초안을 맡기려면 개발자 노트에서 ‘AI 프롬프트 복사’를 누르고 목록, 상세 정보, 목차, 본문 또는 재생 응답에서 민감 정보를 제거한 뒤 첨부하세요. 필드가 빠졌다면 예제부터 보충하고 7장에 따라 검증합니다.

Node.js 20 이상으로 저장소 루트에서 실행합니다.

```sh
npm run create -- --template novel --id org.example.books \
  --name "내 서재" --origin https://books.example.com --out plugins/my-books
```

여기서는 7장의 오프라인 테스트와 맞는 `novel`을 선택합니다. 예제 도메인에는 실제 API가 없으므로 연결 전에 HTTPS 도메인, 작성자, 라이선스를 바꾸세요. 역순 도메인 형식의 ID와 `apiVersion: "0.1"`, `entry: "index.js"`는 유지합니다. API, 표지, 자막, 미디어 CDN 출처를 `https://img.example.com`처럼 선언합니다. 꼭 필요할 때만 `https://*.img.example.com`을 사용하세요. 하위 도메인에만 적용되며 상위 도메인과 기본 포트가 아닌 주소는 포함하지 않습니다. 앱은 공개적으로 접근 가능한 HTTPS 도메인만 허용합니다.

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
| [video](../templates/video/index.js) | 시즌, 회차, 재생 경로를 구분. `resolve`에 MP4, HLS 또는 DASH를 넣고 자막은 별도 배열로, 없으면 `[]` | 한 회차에서 재생 경로 전환 |
| [audio](../templates/audio/index.js) | 앨범, 재생 목록, 곡을 구분. `resolve`에 허가된 음원을 지정하고 `durationMs`는 밀리초 사용 | 한 곡 전체를 재생하거나 미리 듣기를 `trial:true`로 표시 |

공통 진입점은 `search({query,page,filter})`, `detail({itemId})`, `chapters({itemId,page})`입니다. 목록과 목차는 `{items,nextPage}`를 반환합니다. 1페이지부터 시작하고 마지막은 `nextPage: null`로 지정합니다. 작품, 장, 회차, 곡에는 원본 서비스의 고정 ID를 쓰고 제목, 배열 인덱스, 임시 URL은 쓰지 않습니다. 목차는 페이지당 최대 1,000개, 전체 고유 ID는 최대 10,000개입니다. `browse`, `filters`, `lyrics` 등을 선언하면 해당 메서드도 구현합니다. 상세 정보 ID는 입력과 같아야 합니다. [타입 정의](../sdk/fanfan.d.ts)를 참고하세요.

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
| `account` | 기본 인증 양식이나 5장의 `loginUi`, `login`, `profile` / `account`를 사용합니다. |
| `accountProfile` | `accountProfile()`은 `signedIn`, `displayName`, `handle`, `avatarUrl`, `tierLabel`, `vipActive`, `vipExpiresAt`, `quotaSummary`를 읽기 전용으로 제공합니다. |
| `library` | `library({page})`로 원격 즐겨찾기를 읽습니다. 로그인하지 않았다면 `AUTH_REQUIRED`를 던집니다. |
| `bookshelf` | `addToLibrary({itemId})`로 원격 서재에 추가합니다. |
| `removeFromLibrary` | `removeFromLibrary({itemId})`로 원격 서재에서 삭제합니다. 읽기, 추가, 삭제는 따로 선언합니다. |
| `related` | `related({itemId,relation,page})`로 관련 작품을 페이지별로 읽습니다. 쓰기는 하지 않습니다. |
| `recommend` | `recommend({itemId})`로 추천 한 건을 보냅니다. 관련 작품 조회용이 아닙니다. |
| `reviews` | `reviews({itemId,page})`로 서평을 읽고 답글이 있으면 `threadId`를 반환해 같은 메서드에 다시 넘깁니다. |
| `chapterReviews` | `reviews`에 `chapterId`를 추가해 장별 리뷰를 읽습니다. |
| `reviewSort` | `reviews`의 `sort`는 기본순이면 생략하고 최신순은 `newest`, 인기순은 `popular`를 사용합니다. |
| `postReview` | `postReview({itemId,content,title,chapterId,threadId,spoiler})`로 글이나 답글을 작성합니다. 필요 없는 선택 필드는 생략합니다. |
| `spoiler` | 불리언 `spoiler`로 스포일러 여부를 읽고 씁니다. |
| `likeReview` | `likeReview({itemId,reviewId,liked})`로 원하는 상태를 지정합니다. 필요한 경우 `chapterId`, `threadId`를 포함합니다. |
| `checkIn` | `checkIn()`은 사용자가 요청할 때만 호출하며 프로필 조회 시 실행하지 않습니다. |
| `lyrics` | `lyrics({itemId,chapterId})`가 가사와 형식을 반환합니다. |
| `comments` | `comments({itemId,chapterId,page})`가 곡, 영상, 장의 짧은 댓글을 `{items,nextPage}`로 반환합니다. |
| `danmaku` | `searchDanmaku({query,episode})`는 항목마다 `animeId,animeTitle,episodes`가 있는 `{animes}`를 반환합니다. `getDanmaku({episodeId})`의 예는 `{comments:[{timeMs:1200,text:'바닷바람'}]}`입니다. |

서평 페이지는 `{items,nextPage}`입니다. 항목마다 `id,author,content`가 필요하며 `liked,likeCount,spoiler,sort`는 선택 사항입니다. 쓰기는 서버 확인 후에만 `{ok:true}`를 반환합니다. 다음 연동 필터를 팩토리가 반환하는 객체에 추가하세요. 서버에는 표시명 대신 옵션 키를 보내고 유형을 바꾸면 더 이상 유효하지 않은 선택은 무시합니다.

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

`resolve`는 `chapterId`로 스트림을 선택합니다. MP4는 `video/mp4`, HLS는 `application/vnd.apple.mpegurl`, DASH는 `application/dash+xml`입니다. 만료 시각은 Unix 밀리초, 모르면 `null`입니다. 자막이 없으면 빈 배열을 반환합니다. `resolveShareUrl`은 허가된 공유 링크만 처리하고 같은 영상 형식을 반환합니다.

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

WebView는 승인된 HTTPS 범위 안에서 지정한 쿠키를 가져옵니다. 모든 로그인 및 확인 주소를 매니페스트에 포함하세요. 기본적으로 모든 쿠키가 필요하며 서비스가 어느 하나만 있어도 된다고 명시한 경우에만 `requireAnyCookie: true`를 설정합니다. 쿠키를 받은 후에도 `profile()`로 확인합니다. WebView가 닫히거나 쿠키가 생겼다고 해서 로그인이 완료된 것은 아닙니다. 다른 도메인이나 게이트웨이 인증용 쿠키, 사용자의 기본 계정 비밀번호를 수집하지 마세요.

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

호스트가 QR 코드를 표시하고 상태를 확인하므로 JS 타이머는 필요 없습니다. `expiresIn`은 초 단위로 최대 900이며 0 이하는 만료입니다. `scanned`는 스캔만 했다는 뜻입니다. 승인을 기다리고 만료되면 다시 시작합니다. 호출 간 상태는 전역 변수 대신 `context`로 전달합니다.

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

서버가 사람의 확인을 명시적으로 요구하면 다음 오류를 던져 사용자가 화면에 보이는 WebView에서 처리하게 합니다. 임의의 리디렉션 매개변수가 아닌 승인된 동일 출처 주소만 씁니다. 권한 부족은 `ACCESS_DENIED`로 처리하고 정상 인증 페이지가 없으면 `verifyUrl`을 생략합니다. 인증을 자동화하거나 반복 시도하지 마세요.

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
| `npm run check` | 오프라인 예제로 공식 템플릿 6종의 매니페스트와 메서드 규격 검증 | SDK나 템플릿 수정 후 |
| `npm test` | 민감 정보를 제거한 반복 가능한 오프라인 단위 테스트 | 커밋 전 |
| `npm run smoke -- <dir> [--query=검색어] [--settings='{...}']` | 실제 연결 4단계: 매니페스트·구문·VM 검사 → `latest` / `search` → `detail`, 표지 HTTP 검사, `chapters` → `read` / `resolve` 및 전자책, 첫 이미지 또는 스트림 확인 | 구현이나 수정 후, 설치 전 |
| `npm run pack -- <dir> [출력.zip]` | 매니페스트와 구문을 확인한 뒤 루트의 `manifest.json`과 `index.js`를 실행하지 않고 패키징 | 테스트 후 휴대폰으로 가져오기 전 |

`smoke`는 `fetch`, `URL`, `Buffer`, `process`가 없는 Node VM에서 실행되며 Orbis의 요청 헤더 및 도메인 제한을 적용합니다. 사용자 지정 헤더에는 `manifest.features`의 `account`가 필요합니다. `--item=<id>`, `--chapter=<id>`, `--timeout=15000`, `--skip-media`, `--json`도 사용할 수 있습니다. 어떤 호스트에서도 검토하지 않은 스크립트는 실행하지 마세요.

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
| `ACCESS_DENIED` | 계정 권한을 확인하고 서비스가 허용할 때만 인증 페이지를 엽니다. |
| `CAPTCHA_REQUIRED` | 사용자가 원본 사이트에서 인증을 완료한 후 직접 재시도합니다. |
| `RATE_LIMITED` | 대기 시간을 지키고 초를 `retryAfterMs`로 변환합니다. 동시에 재시도하지 않습니다. |
| `NETWORK_ERROR` / `TIMEOUT` | 네트워크, HTTPS 인증서, 서비스 접근 가능 여부를 확인합니다. |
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

Orbis는 기본 `.zip` 패키지 외에도 아래 헤더가 있는 스크립트와 정적 JSON 배열 색인을 지원합니다. `fikushon`은 소설, `manga`는 만화, `bangumi`는 영상입니다. HTTPS 도메인 승인과 샌드박스 제한은 동일합니다. `@mirrors`는 쉼표 또는 공백으로 구분합니다. 전환 시 `this.webSite`는 기본 사이트 경로를 유지합니다.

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

이 저장소는 상호 운용 규격과 퍼블릭 도메인 예제를 제공합니다. 허가받지 않은 제3자 콘텐츠 저장소를 호스팅하거나 미러링하거나 추천하지 않습니다.
