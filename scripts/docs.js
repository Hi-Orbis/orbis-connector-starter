const $ = selector => document.querySelector(selector);
const nav = $('nav'), menu = $('#menu'), input = $('input'), results = $('#results');
const sections = [...nav.querySelectorAll('a')].map(link => {
  const node = document.getElementById(link.hash.slice(1));
  let text = node.textContent;
  for (let el = node.nextElementSibling; el && !/^H\d$/.test(el.tagName); el = el.nextElementSibling)
    text += ' ' + el.textContent;
  return {link,node,text:text.toLowerCase()};
});
function showMenu(open) {
  nav.classList.toggle('open',open);
  menu.setAttribute('aria-expanded',String(open));
}
menu.onclick = () => showMenu(!nav.classList.contains('open'));
function search() {
  const query = input.value.trim().toLowerCase();
  results.hidden = !query;
  results.replaceChildren();
  if (!query) return;
  showMenu(false);
  for (const {link,text} of sections) {
    if (text.includes(query)) results.append(link.cloneNode(true));
  }
  if (!results.childElementCount) results.textContent = '没有匹配的章节';
}
input.oninput = input.onfocus = search;
document.addEventListener('click', e => {
  if (!e.target.closest('.search') || e.target.closest('a')) results.hidden = true;
  if (!e.target.closest('#menu,nav') || e.target.closest('a')) showMenu(false);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { results.hidden = true; showMenu(false); input.blur(); }
  if (e.key === 'Enter' && e.target === input && !results.hidden) results.querySelector('a')?.click();
});
const root = document.documentElement;
try { root.dataset.theme = localStorage.getItem('orbis-theme') || ''; } catch {}
const systemTheme = matchMedia('(prefers-color-scheme:dark)');
if (!root.dataset.theme) {
  const followSystem = () => root.dataset.theme = systemTheme.matches ? 'dark' : 'light';
  followSystem();
  systemTheme.onchange = followSystem;
}
$('#theme').onclick = () => {
  systemTheme.onchange = null;
  root.dataset.theme = getComputedStyle(root).colorScheme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('orbis-theme',root.dataset.theme); } catch {}
};
const toast = $('[role=status]');
let timer;
async function copy(node) {
  try {
    await navigator.clipboard.writeText(node.textContent);
    toast.textContent = node.id === 'prompt' ? '已复制！可直接粘贴给 AI' : '已复制';
  } catch {
    node.closest('.snippet').scrollIntoView();
    const range = document.createRange();
    range.selectNodeContents(node);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    toast.textContent = '已选中，请手动复制';
  }
  toast.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => toast.hidden = true, 2800);
}
$('#copy').onclick = () => copy($('#prompt'));
for (const button of document.querySelectorAll('[data-copy]'))
  button.onclick = () => copy(button.closest('.snippet').querySelector('code'));
let current;
function highlight() {
  const active = sections.findLast(({node}) => node.getBoundingClientRect().top <= 145) || sections[0];
  if (current === active) return;
  current?.link.removeAttribute('aria-current');
  current = active;
  current.link.setAttribute('aria-current','location');
  const y = current.link.offsetTop - nav.scrollTop;
  if (y < 0 || y > nav.clientHeight - 50) nav.scrollTop = current.link.offsetTop - nav.clientHeight/3;
}
addEventListener('scroll',highlight,{passive:true});
highlight();
