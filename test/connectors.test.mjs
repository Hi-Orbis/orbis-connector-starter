import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createTestHost} from '../sdk/host-helpers.mjs';
import {validateManifest, validateMethods, validateResult} from '../sdk/validate.mjs';

async function fixture(name, route, {origins, noRandom} = {}) {
  const dir = new URL('../plugins/' + name + '/', import.meta.url);
  const manifest = JSON.parse(await readFile(new URL('manifest.json', dir), 'utf8'));
  if (origins) manifest.permissions.network.origins = origins;
  const host = createTestHost({manifest: validateManifest(manifest), async request({url}) {
    const result = await route(new URL(url));
    return result?.status ? result : {status: 200, body: JSON.stringify(result)};
  }});
  if (noRandom) delete host.random;
  const {default: createPlugin} = await import(new URL('index.js', dir));
  const plugin = validateMethods(createPlugin(host), manifest);
  return async (method, input = {}) => validateResult(method, await plugin[method](input), manifest, input);
}

const credentials = {username: 'listener & friend', password: 'test-only'};
const track = {id: 'track/1', title: 'Morning', artist: 'Example', album: 'First', coverArt: 'cov', suffix: 'flac', duration: 91.5};
const album = {id: 'a1', name: 'First', artist: 'Example', songCount: 1, song: [track]};
const playlist = {id: 'p1', name: 'Morning Mix', songCount: 1, entry: [track]};
const songCall = {itemId: 'song:' + track.id, chapterId: track.id, settings: credentials};
const subReply = data => ({'subsonic-response': {status: 'ok', ...data}});
function authOk(url) {
  const q = url.searchParams;
  assert.equal(q.get('u'), credentials.username);
  assert.match(q.get('s'), /^[a-f0-9]{16}$/);
  assert.equal(q.get('t'), createHash('md5').update(credentials.password + q.get('s')).digest('hex'));
  assert.equal(q.get('v'), '1.16.1');
  assert.equal(q.get('c'), 'Orbis');
  assert.equal(q.get('f'), 'json');
  assert.equal(q.has('p'), false);
}
test('Subsonic browse/filter search, resolve every item type, and stream at raw or limited bitrate', async () => {
  const invoke = await fixture('subsonic', url => {
    authOk(url);
    const method = url.pathname.split('/').at(-1);
    assert.equal(url.host, 'demo.navidrome.org');
    if (method === 'getAlbumList2.view') {
      const type = url.searchParams.get('type');
      assert.ok(['newest', 'starred'].includes(type));
      if (type === 'starred') assert.equal(url.searchParams.get('offset'), '30');
      return subReply({albumList2: {album: [album]}});
    }
    if (method === 'getPlaylists.view') return subReply({playlists: {playlist: [playlist]}});
    if (method === 'search3.view') {
      assert.equal(url.searchParams.get('query'), 'Morning');
      return subReply({searchResult3: {album: [album], song: [track], playlist: [playlist]}});
    }
    if (method === 'getAlbum.view') return subReply({album});
    if (method === 'getPlaylist.view') return subReply({playlist});
    if (method === 'getSong.view') {
      assert.equal(url.searchParams.get('id'), track.id);
      return subReply({song: track});
    }
    assert.fail('Unexpected request: ' + method);
  });
  assert.deepEqual((await invoke('settings')).items.map(row => row.key), ['serverUrl', 'username', 'password', 'maxBitRate']);
  assert.ok((await invoke('filters')).items.type.options.frequent);
  await assert.rejects(invoke('latest', {settings: {username: 'listener'}}), {code: 'AUTH_REQUIRED'});
  assert.deepEqual((await invoke('latest', {settings: credentials})).items.map(i => i.id), ['album:a1', 'playlist:p1']);
  assert.equal((await invoke('search', {query: '', page: 2, filter: {type: ['starred']}, settings: credentials})).items[0].id, 'album:a1');
  const result = await invoke('search', {query: 'Morning', settings: credentials});
  assert.deepEqual(result.items.map(row => row.id), ['album:a1', 'song:track/1', 'playlist:p1']);
  for (const {id} of result.items) {
    assert.equal((await invoke('detail', {itemId: id, settings: credentials})).id, id);
    const [{id: songId, cover, durationMs, artist, album: albumName}] =
      (await invoke('chapters', {itemId: id, settings: credentials})).items;
    assert.equal(songId, track.id);
    assert.equal(durationMs, 91500);
    assert.equal(artist, 'Example');
    assert.equal(albumName, 'First');
    assert.match(cover.url, /getCoverArt\.view/);
    authOk(new URL(cover.url));
  }
  for (const [rate, format, mime] of [['0', 'raw', 'audio/flac'], ['320', 'mp3', 'audio/mpeg'], ['192', 'mp3', 'audio/mpeg']]) {
    const [source] = (await invoke('resolve', {...songCall, settings: {...credentials, maxBitRate: rate}})).sources;
    assert.equal(source.mimeType, mime);
    const url = new URL(source.url);
    authOk(url);
    assert.equal(url.pathname, '/rest/stream.view');
    assert.equal(url.searchParams.get('format'), format);
    assert.equal(url.searchParams.get('maxBitRate'), rate);
    assert.equal(url.searchParams.get('estimateContentLength'), 'true');
  }
});

test('Subsonic resolves an approved NAS URL, supports synced/untimed lyrics, and only falls back when appropriate', async () => {
  const base = 'https://nas.example.com:8443';
  let mode = 'synced';
  const invoke = await fixture('subsonic', url => {
    authOk(url);
    assert.equal(url.origin, base);
    assert.match(url.pathname, /^\/music\/rest\//);
    if (url.pathname.endsWith('getLyricsBySongId.view')) {
      if (mode === 'auth') return {'subsonic-response': {status: 'failed', error: {code: 40}}};
      if (mode === 'legacy') return {status: 501};
      return subReply({lyricsList: {structuredLyrics: [{
        synced: mode === 'synced', offset: -250, line: [{start: 1250, value: 'Morning'}, {start: 62555, value: 'Breeze'}],
      }] }});
    }
    assert.equal(mode, 'legacy');
    if (url.pathname.endsWith('getSong.view')) return subReply({song: track});
    assert.equal(url.pathname, '/music/rest/getLyrics.view');
    assert.equal(url.searchParams.get('artist'), track.artist);
    return subReply({lyrics: {value: 'Legacy lyrics'}});
  }, {origins: [base], noRandom: true});
  const input = {...songCall, settings: {...credentials, serverUrl: base + '/music/'}};
  assert.deepEqual(await invoke('lyrics', input), {format: 'lrc', text: '[00:01.00]Morning\n[01:02.30]Breeze', instrumental: false});
  mode = 'untimed';
  assert.equal((await invoke('lyrics', input)).plainText, 'Morning\nBreeze');
  mode = 'legacy';
  assert.equal((await invoke('lyrics', input)).text, 'Legacy lyrics');
  mode = 'auth';
  await assert.rejects(invoke('lyrics', input), {code: 'AUTH_REQUIRED'});
  await assert.rejects(invoke('lyrics', {...input, settings: {...credentials, serverUrl: 'https://example.invalid'}}), {code: 'PERMISSION_DENIED'});
  await assert.rejects(invoke('lyrics', {...input, settings: {...credentials, serverUrl: 'https://user@example.com'}}), {code: 'BAD_INPUT'});
});

const publicAudio = {identifier: 'example_public', collection: ['musopen'], mediatype: 'audio',
  title: 'Piano Concert', creator: 'Example', licenseurl: 'http://creativecommons.org/publicdomain/mark/1.0/'};
const audiobook = {...publicAudio, identifier: 'reader_public', collection: 'librivoxaudio', licenseurl: undefined};
const restrictedAudio = {...publicAudio, identifier: 'restricted', licenseurl: 'https://creativecommons.org/licenses/by/4.0/'};
test('Archive requires a public-domain collection and de-duplicates audio derivatives before playback', async () => {
  const invoke = await fixture('archive-audio', url => {
    if (url.pathname === '/advancedsearch.php') {
      const params = url.searchParams;
      assert.match(params.get('q'), /mediatype:audio AND /);
      if (params.get('page') === '2') {
        assert.match(params.get('q'), /collection:musopen AND licenseurl:\*publicdomain\*/);
        assert.match(params.get('q'), /creator:"Mozart"/);
        assert.ok(params.get('q').includes('title:"Concerto \\"A\\""'));
        assert.equal(params.get('sort[]'), 'downloads desc');
      }
      return {response: {numFound: 54, docs: [publicAudio, restrictedAudio, audiobook,
        {...publicAudio, identifier: 'restricted-flag', 'access-restricted-item': 'true'},
        {...publicAudio, identifier: 'outside', collection: 'other'},
      ]}};
    }
    if (url.pathname.endsWith('/restricted')) return {metadata: restrictedAudio, files: []};
    assert.equal(url.pathname, '/metadata/example_public');
    return {metadata: publicAudio, files: [
      {name: 'Disc 1/Track #1.flac', source: 'original', length: '01:02:03.5', track: '1', title: 'Allegro'},
      {name: 'Disc 1/Track #1_64kb.mp3', original: 'Disc 1/Track #1.flac', bitrate: 64, title: 'Allegro', track: '1'},
      {name: 'Disc 1/Track #1.mp3', original: 'Disc 1/Track #1.flac', bitrate: 192, title: 'Allegro', length: '01:02:03.5', track: '1'},
      {name: 'Disc 1/Track #1.m4a', title: 'Allegro', track: '1'},
      {name: '02 Adagio.m4a', title: 'Adagio', track: '2'},
      {name: '03 Private.mp3', private: 'true'},
      {name: '../Hidden.flac'}, {name: '04 Cover.jpg'},
    ]};
  });
  const loaded = await invoke('latest', {page: 1});
  assert.deepEqual(loaded.items.map(i => i.id), ['example_public', 'reader_public']);
  assert.equal(loaded.nextPage, 2);
  assert.ok((await invoke('filters')).items.composer.options.Bach);
  assert.equal((await invoke('search', {query: 'Concerto "A"', page: 2,
    filter: {collection: ['musopen'], composer: ['Mozart'], sort: ['popular']}})).nextPage, 3);
  const itemId = publicAudio.identifier;
  assert.equal((await invoke('detail', {itemId})).trackCount, 2);
  const {items: tracks} = await invoke('chapters', {itemId, page: 1});
  assert.deepEqual(tracks.map(i => i.title), ['Allegro', 'Adagio']);
  assert.equal(tracks[0].durationMs, 3723500);
  const {sources} = await invoke('resolve', {itemId, chapterId: tracks[0].id});
  assert.deepEqual(sources.map(row => row.mimeType), ['audio/mpeg', 'audio/mp4', 'audio/flac']);
  assert.equal(sources[0].url, 'https://archive.org/download/example_public/Disc%201/Track%20%231.mp3');
  await assert.rejects(invoke('resolve', {itemId, chapterId: '../Hidden'}), {code: 'NOT_FOUND'});
  await assert.rejects(invoke('detail', {itemId: 'restricted'}), {code: 'ACCESS_DENIED'});
});

const gutenberg = 'https://www.gutenberg.org';
const book = {id: 1, title: 'First Example', copyright: false, media_type: 'Text',
  authors: [{name: 'Person, Example'}], subjects: ['Fiction'], summaries: ['A brief book.'],
  formats: {'text/plain; charset=utf-8': gutenberg + '/pg1.txt', 'text/html': gutenberg + '/pg1.html'}};
const htmlBook = {...book, id: 2, title: 'Other Example', formats: {'text/html': gutenberg + '/pg2.html'}};
const noChapters = {...book, id: 3, title: 'Long unheaded book', formats: {'text/plain; charset=utf-8': gutenberg + '/pg3.txt'}};
const restrictedBook = {...book, id: 4, title: 'Copyrighted', copyright: true};
const plain = 'Header here\r\n*** START OF THE PROJECT GUTENBERG EBOOK ONE ***\r\n' +
  'CONTENTS\r\n\r\nCHAPTER I.\r\nCHAPTER II.\r\n\r\nCHAPTER I.\r\n\r\nA wave\r\nrolled in.\r\n\r\n' +
  'CHAPTER II.\r\n\r\nThe tide went out.\r\n\r\n第三章 回港\r\n\r\n归航。\r\n*** END OF THE PROJECT GUTENBERG EBOOK ONE ***\r\nFooter here';
test('Gutendex filters US-public-domain editions, derives recommendations, and reads stable plain-text chapters', async () => {
  const invoke = await fixture('gutendex', url => {
    if (url.pathname === '/books') {
      const q = url.searchParams;
      assert.equal(q.get('copyright'), 'false');
      if (q.get('page') === '2') {
        assert.equal(q.get('languages'), 'en,zh');
        assert.equal(q.get('topic'), 'science fiction');
        assert.equal(q.get('sort'), 'descending');
        assert.equal(q.get('search'), '星海');
      }
      return {next: q.get('page') === '1' ? 'https://invalid.example/ignored' : null,
        results: [book, htmlBook, restrictedBook, {...book, id: 5, copyright: null}]};
    }
    if (url.pathname.startsWith('/books/')) return [book, htmlBook, noChapters, restrictedBook].find(row => row.id === Number(url.pathname.split('/').at(-1)));
    assert.equal(url.pathname, '/pg1.txt');
    return {status: 200, body: plain};
  });
  const {items: books, nextPage} = await invoke('latest', {page: 1});
  assert.deepEqual(books.map(row => row.id), ['1', '2']);
  assert.deepEqual(books[0].tags, ['Fiction']);
  assert.equal(nextPage, 2);
  assert.equal((await invoke('search', {page: 2, query: '星海', filter: {language: ['en', 'zh'],
    sort: ['descending'], topic: ['science fiction']}})).nextPage, null);
  assert.equal((await invoke('detail', {itemId: '1'})).description, 'A brief book.');
  assert.match((await invoke('recommend', {itemId: '1'})).message, /Other Example/);
  assert.ok(!(await invoke('recommend', {itemId: '1'})).message.includes('Copyrighted'));
  await assert.rejects(invoke('detail', {itemId: '4'}), {code: 'ACCESS_DENIED'});
  const {items} = await invoke('chapters', {itemId: '1', page: 1});
  assert.deepEqual(items.map(row => row.title), ['CHAPTER I.', 'CHAPTER II.', '第三章 回港']);
  assert.deepEqual((await invoke('read', {itemId: '1', chapterId: items[0].id})).blocks, [{type: 'paragraph', text: 'A wave rolled in.'}]);
  assert.deepEqual((await invoke('read', {itemId: '1', chapterId: items[2].id})).blocks, [{type: 'paragraph', text: '归航。'}]);
  await assert.rejects(invoke('read', {itemId: '1', chapterId: 'no-such-chapter'}), {code: 'NOT_FOUND'});
});

test('Gutendex opens EPUB-only books, rechecks rights and never fetches the archive in JS', async () => {
  const url = 'https://files.gutenberg.org/1.epub';
  let row = {...book, formats: {'application/epub+zip; version=3': url}};
  const invoke = await fixture('gutendex', request => {
    assert.equal(request.pathname, '/books/1');
    return row;
  });
  const input = {itemId: '1', chapterId: 'epub'};
  const page = await invoke('chapters', {...input, page: 1});
  assert.deepEqual(page.items.map(c => c.id), ['epub']);
  assert.equal(page.nextPage, null);
  assert.deepEqual(await invoke('read', input), {kind: 'ebook', format: 'epub', resource: {url}, filename: 'pg1.epub'});
  row = {...row, copyright: true};
  await assert.rejects(invoke('read', input), {code: 'ACCESS_DENIED'});
  row = {...book, formats: {'application/epub+zip': 'https://www.gutenberg.org.other.example/1.epub'}};
  await assert.rejects(invoke('read', input), {code: 'NOT_FOUND'});
  await assert.rejects(invoke('chapters', input), {code: 'NOT_FOUND'});
});

test('Gutendex prepends one EPUB without changing split chapter IDs or losing a page boundary', async () => {
  const formats = {...book.formats};
  const body = Array.from({length: 101}, (_, i) => 'Chapter ' + (i + 1) + '\n\nParagraph ' + i).join('\n\n');
  const invoke = await fixture('gutendex', url => {
    if (url.pathname === '/books/1') return {...book, formats};
    assert.equal(url.pathname, '/pg1.txt');
    return {status: 200, body};
  });
  const page = number => invoke('chapters', {itemId: '1', page: number});
  const previous = [...(await page(1)).items, ...(await page(2)).items];
  formats['application/epub+zip'] = gutenberg + '/pg1.epub';
  const first = await page(1), next = await page(first.nextPage);
  assert.equal(next.nextPage, null);
  assert.equal(first.items[0].id, 'epub');
  assert.deepEqual([...first.items.slice(1), ...next.items], previous);
  assert.equal((await invoke('read', {itemId: '1', chapterId: previous[0].id})).blocks[0].text, 'Paragraph 0');
});

test('Gutendex extracts HTML and splits long unheaded text without dropping prose or splitting Unicode', async () => {
  const long = '读'.repeat(9999) + '🎶' + '书'.repeat(11100);
  const invoke = await fixture('gutendex', url => {
    if (url.pathname === '/books/2') return htmlBook;
    if (url.pathname === '/books/3') return noChapters;
    if (url.pathname === '/pg3.txt') return {status: 200, body: long};
    assert.equal(url.pathname, '/pg2.html');
    return {status: 200, body: '<html><body><div id="pg-header">License</div>' +
      '<nav>Navigation</nav><h2>BOOK I</h2><p>One &amp; two.</p><script>Not prose</script>' +
      '<h2>ACT II</h2><p>End.</p><div id="pg-footer">License</div></body></html>'};
  });
  const {items} = await invoke('chapters', {itemId: '2'});
  assert.deepEqual(items.map(row => row.title), ['BOOK I', 'ACT II']);
  const result = await invoke('read', {itemId: '2', chapterId: items[0].id});
  assert.equal(result.blocks.map(b => b.text).join(), 'One & two.');
  const fallback = await invoke('chapters', {itemId: '3'});
  assert.equal(fallback.items.length, 3);
  const content = (await Promise.all(fallback.items.map(row => invoke('read', {itemId: '3', chapterId: row.id}))))
    .flatMap(chapter => chapter.blocks.map(block => block.text));
  assert.equal(content.join(''), long);
  assert.ok(content.every(chunk => chunk.length <= 10000 && !/[\ud800-\udbff]$/.test(chunk)));
});
