// Simple line icons. Each value is the inside of an <svg>.


// Everything below runs once the button list has been loaded from the server
(async () => {
const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));

// Ask the server for the buttons. It needs the PIN, so ask for it if we don't have one.
async function loadConfig() {
  for (;;) {
    const pin = localStorage.getItem('pin') || prompt('Enter PIN');
    if (!pin) throw new Error('A PIN is needed. Reload the page to try again.');
    const res = await fetch('/config', { headers:{ 'x-deck-pin':pin }, cache:'no-store' });
    if (res.status === 401) { localStorage.removeItem('pin'); continue; }
    if (res.status === 429) throw new Error('Too many wrong PINs. Wait 10 minutes.');
    if (!res.ok) throw new Error('Server error: ' + res.status);
    localStorage.setItem('pin', pin);
    return res.json();
  }
}
let cfg;
try { cfg = await loadConfig(); }
catch (error) { document.body.textContent = error.message; return; }
// An icon can be a built-in name ("chart"), an image ("my-icons/logo.png" or a link), or an emoji ("🔥")
const svg = (name, color) => {
  const style = color ? ` style="color:${esc(color)}"` : '';
  if (name && icons[name]) return `<svg viewBox="0 0 24 24"${style}>${icons[name]}</svg>`;
  if (name && /^https?:\/\/|\.(png|jpe?g|svg|webp|gif)$/i.test(name)) return `<img class="icon-img" src="${esc(name)}" alt="">`;
  if (name) return `<span class="icon-emoji">${esc(name)}</span>`;
  return `<svg viewBox="0 0 24 24"${style}>${icons.link}</svg>`;
};
const groups = cfg.sections || [];

if (cfg.title) { $('#appTitle').textContent = cfg.title; document.title = cfg.title; }
if (cfg.subtitle) $('#appSub').textContent = cfg.subtitle;
$('#heroName').textContent = cfg.name || '';
$('#heroTag').textContent = cfg.tagline || '';
if (cfg.quickAction) $('#quickBtn').dataset.run = cfg.quickAction;
else $('#quickBtn').classList.add('hidden');

const button = (b, cls) => {
  const ask = b.confirm || (b.danger ? b.label + '?' : '');
  return `<button class="${cls} ${b.danger ? 'danger' : ''}" data-run="${esc(b.id)}" ${ask ? `data-confirm="${esc(ask)}"` : ''}>
    ${svg(b.icon, b.color)}<span>${esc(b.label)}</span></button>`;
};
$('#sections').innerHTML = groups.map(g => g.layout === 'power'
  ? `<section class="power" data-group="${esc(g.group || g.id)}">
      <h3>${svg(g.icon, g.color)}${esc(g.title)}</h3>${(g.buttons || []).map(b => button(b, '')).join('')}</section>`
  : `<section data-group="${esc(g.id)}">
      <div class="head">
        <h3>${svg(g.icon, g.color)}${esc(g.title)}</h3>
        ${g.workspace ? `<button data-run="${esc(g.workspace.id)}">Open Workspace ↗</button>` : ''}
      </div>
      <div class="grid">${(g.buttons || []).map(b => button(b, 'tile')).join('')}</div>
    </section>`).join('');

$$('[data-icon]').forEach(el => el.outerHTML = svg(el.dataset.icon));

// Tabs
const tabs = [['home','Home','home'], ...groups.filter(g => g.layout !== 'power').map(g => [g.id, g.tab || g.title, g.icon])];
$('#tabs').innerHTML = tabs.map(([id, label, icon]) => `<button data-tab="${esc(id)}">${svg(icon)}${esc(label)}</button>`).join('');
function show(tab) {
  $$('[data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  $$('[data-group]').forEach(s => s.classList.toggle('hidden', tab !== 'home' && s.dataset.group !== tab));
}
$$('[data-tab]').forEach(b => b.onclick = () => show(b.dataset.tab));
$('#showAll').onclick = () => show('home');
show('home');

// Search
$('#findBtn').onclick = () => {
  const box = $('#search');
  box.style.display = box.style.display === 'block' ? 'none' : 'block';
  box.value = '';
  box.oninput();
  box.focus();
};
$('#search').oninput = () => {
  const q = $('#search').value.toLowerCase();
  if (q) show('home');
  $$('.tile').forEach(t => t.classList.toggle('hidden', !t.textContent.toLowerCase().includes(q)));
};

// Messages
let timer;
function toast(text) {
  $('#toast').textContent = text;
  $('#toast').classList.add('show');
  clearTimeout(timer);
  timer = setTimeout(() => $('#toast').classList.remove('show'), 2200);
}

// Talk to the server
async function run(name) {
  const pin = localStorage.getItem('pin') || prompt('Enter PIN');
  if (!pin) return;
  try {
    const res = await fetch('/run/' + name, { method:'POST', headers:{ 'x-deck-pin':pin } });
    if (res.status === 401) { localStorage.removeItem('pin'); return toast('Wrong PIN'); }
    localStorage.setItem('pin', pin);
    if (res.status === 404) return toast(`"${name}" is not set up yet`);
    toast(res.ok ? 'Done: ' + name : 'Failed: ' + res.status);
  } catch {
    toast('Cannot reach the laptop');
  }
}
// Popup menus: a button with a "menu" list opens a chooser instead of running directly
const menus = {};
groups.forEach(g => (g.buttons || []).forEach(b => {
  if (b.menu && b.menu.length) menus[b.id] = [b.menuTitle || 'Choose one', b.menu.map(m => [m.id, m.label])];
}));
function openMenu(key) {
  const [title, items] = menus[key];
  $('#menuTitle').textContent = title;
  $('#portList').innerHTML = '';
  items.forEach(([action, label]) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = () => { $('#ports').close(); run(action); };
    $('#portList').appendChild(b);
  });
  $('#ports').showModal();
}
$('#closePorts').onclick = () => $('#ports').close();

$$('[data-run]').forEach(b => b.onclick = () => {
  if (menus[b.dataset.run]) return openMenu(b.dataset.run);
  if (b.dataset.confirm && !confirm(b.dataset.confirm)) return;
  run(b.dataset.run);
});

$('#full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();

// Clock and greeting
function tick() {
  const now = new Date(), h = now.getHours();
  $('#date').textContent = now.toLocaleDateString('en-IN', { weekday:'short', day:'2-digit', month:'short' });
  $('#time').textContent = now.toLocaleTimeString('en-US', { hour:'2-digit', minute:'2-digit' });
  $('#greet').textContent = h < 12 ? 'Good Morning,' : h < 17 ? 'Good Afternoon,' : 'Good Evening,';
}
// Green dot = server reachable
async function ping() {
  try { await fetch('/', { method:'HEAD', cache:'no-store' }); $('#dot').classList.add('on'); }
  catch { $('#dot').classList.remove('on'); }
}
// Media controls: ask the laptop what is playing
async function checkMedia() {
  const pin = localStorage.getItem('pin');
  if (!pin) return;
  try {
    const res = await fetch('/media', { headers:{ 'x-deck-pin':pin }, cache:'no-store' });
    if (res.status === 401 || res.status === 429) { // PIN changed on the laptop: stop asking
      clearInterval(mediaTimer);
      localStorage.removeItem('pin');
      return toast('PIN changed. Reload the page.');
    }
    const m = res.ok ? await res.json() : {};
    $('.hero').classList.toggle('playing', !!m.status);
    $('#mediaTitle').textContent = m.title || 'Media';
    $('#playBtn').textContent = m.status === 'Playing' ? '⏸' : '▶';
  } catch {
    $('.hero').classList.remove('playing');
  }
}
$$('[data-media]').forEach(b => b.onclick = async () => {
  try {
    const res = await fetch('/media/' + b.dataset.media, { method:'POST', headers:{ 'x-deck-pin':localStorage.getItem('pin') || '' } });
    if (!res.ok) toast('Media control failed');
  } catch { toast('Cannot reach the laptop'); }
  setTimeout(checkMedia, 300);
});
checkMedia();
const mediaTimer = setInterval(checkMedia, 2000);

// Press and hold a tile to see its open windows
let holdTimer, held = false, startX, startY, current;
const pinHeader = () => ({ 'x-deck-pin':localStorage.getItem('pin') || '' });
const cancelHold = () => clearTimeout(holdTimer);

async function showWindows(name, label) {
  try {
    const res = await fetch('/windows/' + name, { headers:pinHeader(), cache:'no-store' });
    if (res.status === 401) return toast('Tap a button first to enter your PIN');
    if (!res.ok) return toast('No window list for ' + label);
    const list = await res.json();
    current = name;
    $('#winTitle').textContent = `${label}: ${list.length} open`;
    $('#winList').innerHTML = '';
    list.forEach(w => {
      const b = document.createElement('button');
      b.textContent = w.title || label;
      b.onclick = () => { $('#wins').close(); windowAction(`/windows/${name}/focus/${w.id}`); };
      const x = document.createElement('button');
      x.textContent = '✕';
      x.setAttribute('aria-label', 'Close this one');
      x.onclick = () => { $('#wins').close(); windowAction(`/windows/${name}/close/${w.id}`); };
      const row = document.createElement('div');
      row.className = 'row';
      row.append(b, x);
      $('#winList').appendChild(row);
    });
    $('#closeAllWins').classList.toggle('hidden', !list.length);
    $('#wins').showModal();
  } catch { toast('Cannot reach the laptop'); }
}
// Checklist for the "Close All" tile: everything starts ticked
async function showChecklist() {
  try {
    const res = await fetch('/allwindows', { headers:pinHeader(), cache:'no-store' });
    if (res.status === 401) return toast('Tap a button first to enter your PIN');
    if (!res.ok) return toast('Could not get the list');
    const list = await res.json();
    if (!list.length) return toast('Nothing to close');
    $('#checkList').innerHTML = '';
    list.forEach(w => {
      const label = document.createElement('label');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = true;
      box.value = w.id;
      const text = document.createElement('span');
      text.textContent = w.title || w.id;
      label.append(box, text);
      $('#checkList').appendChild(label);
    });
    $('#pick').showModal();
  } catch { toast('Cannot reach the laptop'); }
}
$('#cancelPick').onclick = () => $('#pick').close();
$('#closePicked').onclick = async () => {
  const ids = [...$$('#checkList input:checked')].map(box => box.value);
  $('#pick').close();
  if (!ids.length) return toast('Nothing selected');
  try {
    const res = await fetch('/allwindows/close', {
      method:'POST',
      headers:{ ...pinHeader(), 'Content-Type':'application/json' },
      body:JSON.stringify({ ids })
    });
    toast(res.ok ? 'Closed ' + ids.length : 'Failed: ' + res.status);
  } catch { toast('Cannot reach the laptop'); }
};

async function windowAction(url) {
  try {
    const res = await fetch(url, { method:'POST', headers:pinHeader() });
    toast(res.ok ? 'Done' : 'Failed: ' + res.status);
  } catch { toast('Cannot reach the laptop'); }
}
$$('.tile').forEach(t => {
  t.addEventListener('pointerdown', e => {
    held = false; startX = e.clientX; startY = e.clientY;
    holdTimer = setTimeout(() => { held = true;
      if (t.dataset.run === 'close-all') showChecklist();
      else showWindows(t.dataset.run, t.textContent.trim()); }, 600);
  });
  t.addEventListener('pointermove', e => { if (Math.hypot(e.clientX - startX, e.clientY - startY) > 10) cancelHold(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(type => t.addEventListener(type, cancelHold));
  t.addEventListener('contextmenu', e => e.preventDefault());
});
// Stop a long press from also counting as a normal tap
document.addEventListener('pointerdown', () => held = false, true);
document.addEventListener('click', e => {
  if (held) { held = false; e.stopPropagation(); e.preventDefault(); }
}, true);
$('#cancelWins').onclick = () => $('#wins').close();
$('#closeAllWins').onclick = () => {
  if (!confirm('Close every item in this list?')) return;
  $('#wins').close();
  windowAction(`/windows/${current}/close`);
};

tick(); ping();
setInterval(tick, 1000);
setInterval(ping, 10000);
})();
