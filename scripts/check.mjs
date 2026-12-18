import {templates, loadFixture, query} from '../test/fixtures.mjs';
for (const kind of templates) {
  const fixture = await loadFixture(kind);
  if (fixture.manifest.features?.includes('filters')) await fixture.invoke('filters', {});
  if (fixture.manifest.features?.includes('browse')) await fixture.invoke('latest', {page: 1});
  const {items: [item]} = await fixture.invoke('search', {query, page: 1});
  const itemId = item.id;
  await fixture.invoke('detail', {itemId});
  const {items: [chapter]} = await fixture.invoke('chapters', {itemId, page: 1});
  await fixture.invoke((kind === 'video' || kind === 'audio') ? 'resolve' : 'read', {itemId, chapterId: chapter.id});
  const extras = (fixture.manifest.features?.includes('filters') ? ' + filters' : '') +
    (fixture.manifest.features?.includes('browse') ? ' + latest' : '');
  console.log(kind + ': manifest' + extras + ' + search + detail + chapters + content OK (offline fixtures)');
}
