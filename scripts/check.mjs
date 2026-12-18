import {templates, loadFixture, query, ratingQuery} from '../test/fixtures.mjs';
for (const kind of templates) {
  const fixture = await loadFixture(kind);
  const features = fixture.manifest.features ?? [];
  const steps = ['manifest'];
  if (typeof fixture.plugin.settings === 'function') {
    await fixture.invoke('settings', {});
    steps.push('settings');
  }
  if (features.includes('filters')) {
    await fixture.invoke('filters', {});
    steps.push('filters');
  }
  if (features.includes('browse')) {
    await fixture.invoke('latest', {page: 1});
    steps.push('latest');
  }
  if (typeof fixture.plugin.search === 'function') {
    const {items: [item]} = await fixture.invoke('search', {query, page: 1});
    const itemId = item.id;
    await fixture.invoke('detail', {itemId});
    const {items: [chapter]} = await fixture.invoke('chapters', {itemId, page: 1});
    await fixture.invoke((fixture.manifest.mediaType === 'video' || fixture.manifest.mediaType === 'audio') ? 'resolve' : 'read', {itemId, chapterId: chapter.id});
    steps.push('search', 'detail', 'chapters', 'content');
  }
  if (features.includes('ratings')) {
    await fixture.invoke('lookupRating', ratingQuery);
    steps.push('lookupRating');
  }
  if (typeof fixture.plugin.proxy === 'function') {
    await fixture.invoke('proxy', {
      method: 'HEAD', path: '/stream.mp4', subPath: 'stream.mp4', headers: {}, query: {}, params: {},
    });
    await fixture.invoke('proxy', {
      method: 'GET', path: '/stream.mp4', subPath: 'stream.mp4',
      range: 'bytes=23-63', headers: {range: 'bytes=23-63'}, query: {}, params: {},
    });
    steps.push('proxy');
  }
  console.log(kind + ': ' + steps.join(' + ') + ' OK (offline fixtures)');
}
