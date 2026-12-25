const $ = selector => document.querySelector(selector);
const root = document.documentElement, notebook = $('#notebook');
const pages = JSON.parse($('#translations').textContent);
pages[root.lang] = {title:document.title, page:notebook.innerHTML};
const saved = key => { try { return localStorage.getItem(key); } catch {} };
function remember(key, value) { try { localStorage.setItem(key,value); } catch {} }

function preferredLanguage() {
  const query = new URLSearchParams(location.search).get('lang');
  if (Object.hasOwn(pages,query)) {
    remember('orbis-lang',query);
    return query;
  }
  const stored = saved('orbis-lang');
  if (Object.hasOwn(pages,stored)) return stored;
  const languages = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const tag of languages) {
    if (/^zh-(TW|HK|Hant)(-|$)/i.test(tag)) return 'zh-TW';
    if (/^zh/i.test(tag)) return 'zh-CN';
    if (/^ja/i.test(tag)) return 'ja';
    if (/^ko/i.test(tag)) return 'ko';
    if (/^en/i.test(tag)) return 'en';
  }
  return 'en';
}

const systemTheme = matchMedia('(prefers-color-scheme:dark)');
const compact = matchMedia('(max-width:470px)');
const followSystem = () => root.dataset.theme = systemTheme.matches ? 'dark' : 'light';
const theme = saved('orbis-theme');
if (theme) root.dataset.theme = theme;
else {
  followSystem();
  systemTheme.onchange = followSystem;
}

let nav, menu, input, results, sections, current, timer;
function showMenu(open) {
  nav.classList.toggle('open',open);
  menu.setAttribute('aria-expanded',String(open));
  if (open) current?.link.scrollIntoView({block:'nearest'});
}

function search() {
  const query = input.value.trim().normalize().toLowerCase();
  results.hidden = !query;
  results.replaceChildren();
  if (!query) return;
  showMenu(false);
  const matches = sections.filter(section => section.text.includes(query));
  matches.sort((a,b) => Number(b.title.includes(query)) - Number(a.title.includes(query)));
  for (const {link} of matches) {
    const match = link.cloneNode(true);
    match.removeAttribute('aria-current');
    results.append(match);
  }
  if (!results.childElementCount) results.textContent = results.dataset.empty;
}

async function copy(node) {
  const toast = $('[role=status]');
  const copiedMessage = () => node.id === 'prompt'
    ? toast.dataset.ready
    : node.id === 'skill-md'
      ? (toast.dataset.skillCopied || toast.dataset.copied)
      : node.id === 'quickstart-url'
        ? (toast.dataset.quickstartUrlCopied || toast.dataset.copied)
        : node.id === 'quickstart-wish'
          ? (toast.dataset.quickstartWishCopied || toast.dataset.copied)
          : toast.dataset.copied;
  try {
    await navigator.clipboard.writeText(node.textContent);
    toast.textContent = copiedMessage();
  } catch {
    if (!node.isConnected) return;
    if (node.hidden) {
      const area = document.createElement('textarea');
      area.value = node.textContent;
      area.style.cssText = 'position:fixed;opacity:0';
      document.body.append(area);
      area.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch {}
      area.remove();
      toast.textContent = ok ? copiedMessage() : toast.dataset.manual;
    } else {
      node.closest('.snippet,.quickstart-card')?.scrollIntoView();
      const range = document.createRange();
      range.selectNodeContents(node);
      getSelection().removeAllRanges();
      getSelection().addRange(range);
      toast.textContent = toast.dataset.manual;
    }
  }
  if (!toast.isConnected) return;
  toast.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => toast.hidden = true, 2800);
}

function highlight() {
  const edge = $('header').offsetHeight + 32;
  const active = sections.findLast(({node}) => node.getBoundingClientRect().top <= edge) || sections[0];
  if (current === active) return;
  current?.link.removeAttribute('aria-current');
  current = active;
  current.link.setAttribute('aria-current','location');
  const y = current.link.offsetTop - nav.scrollTop;
  if (y < 0 || y > nav.clientHeight - 50) nav.scrollTop = current.link.offsetTop - nav.clientHeight/3;
}

function mount(lang) {
  if (root.lang !== lang) {
    root.lang = lang;
    document.title = pages[lang].title;
    notebook.innerHTML = pages[lang].page;
  }
  nav = $('#toc');
  menu = $('#menu');
  input = $('input');
  results = $('#results');
  compact.onchange = () => input.placeholder = compact.matches ? input.dataset.short : input.getAttribute('aria-label');
  compact.onchange();
  sections = [...nav.querySelectorAll('a')].map(link => {
    const node = document.getElementById(link.hash.slice(1));
    const title = (link.textContent + ' ' + node.textContent).normalize().toLowerCase();
    let text = title;
    for (let el = node.nextElementSibling; el && !/^H\d$/.test(el.tagName); el = el.nextElementSibling)
      text += ' ' + el.textContent;
    return {link,node,title,text:text.normalize().toLowerCase()};
  });
  $('#lang').value = lang;
  $('#lang').onchange = e => {
    const next = e.target.value;
    remember('orbis-lang',next);
    const url = new URL(location.href);
    url.searchParams.set('lang',next);
    // A named deep link survives reflow. Without one, follow the section reached by scrolling.
    highlight();
    const target = document.getElementById(url.hash.slice(1));
    const anchor = target?.closest('main') ? target.id : current.node.id;
    if (url.hash || anchor !== 'overview') url.hash = anchor;
    try { history.replaceState(history.state,'',url); }
    catch { location.replace(url); return; }
    mount(next);
    if (url.hash) document.getElementById(anchor)?.scrollIntoView();
    $('#lang').focus({preventScroll:true});
    highlight();
  };
  menu.onclick = () => showMenu(!nav.classList.contains('open'));
  input.oninput = input.onfocus = search;
  $('#theme').onclick = () => {
    systemTheme.onchange = null;
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    remember('orbis-theme',root.dataset.theme);
  };
  $('#copy').onclick = () => copy($('#prompt'));
  for (const button of document.querySelectorAll('[data-copy]'))
    button.onclick = () => copy(button.closest('.snippet').querySelector('code'));
  for (const button of document.querySelectorAll('[data-copy-id]'))
    button.onclick = () => {
      const target = document.getElementById(button.dataset.copyId);
      if (target) copy(target);
    };
  highlight();
}

document.addEventListener('click', e => {
  if (!e.target.closest('.search') || e.target.closest('a')) results.hidden = true;
  if (!e.target.closest('#menu,nav') || e.target.closest('a')) showMenu(false);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { results.hidden = true; showMenu(false); input.blur(); }
  if (e.key === 'Enter' && e.target === input && !results.hidden) results.querySelector('a')?.click();
});
addEventListener('scroll',highlight,{passive:true});
addEventListener('popstate',() => {
  const lang = preferredLanguage();
  if (lang !== root.lang) mount(lang);
});
// Preserve the original public publishing link for visitors in any language.
if (location.hash === '#' + encodeURIComponent('发布订阅')) location.replace('#publish');
mount(preferredLanguage());
