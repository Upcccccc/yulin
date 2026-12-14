const $ = (q) => document.querySelector(q);

const icons = {
  plus: 'M12 5v14M5 12h14',
  x: 'M6 6l12 12M18 6 6 18',
  out: 'M6 18 18 6M7 6h11v11',
  down: 'm6 9 6 6 6-6',
  left: 'm14 5-7 7 7 7',
  right: 'm10 5 7 7-7 7',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5 5',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  status: 'M21 12a9 9 0 1 1-9-9M12 7v6l3 2M16 3.8l.5.2M19.6 7l.3.5',
  sliders: 'M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zM13 15h4v4h-4z',
  chip: 'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
  talk: 'M21 11c0 4.4-4 8-9 8a11 11 0 0 1-4-.7L3 20l1.3-4.4A7.5 7.5 0 0 1 3 11c0-4.4 4-8 9-8s9 3.6 9 8Z',
  doc: 'M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h5',
  tick: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM8 12l3 3 5-6',
};
function icon(id) {
  return '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="' + icons[id] + '"/></svg>';
}
document.querySelectorAll('[data-icon]').forEach((el) => (el.outerHTML = icon(el.dataset.icon)));
function esc(s) {
  return String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}
const dialog = $('#dialog'),
  panel = $('#panel');
const groups = [...document.querySelectorAll('.theme')];
for (const group of groups)
  $('#area').add(
    new Option(group.querySelector('h2').textContent, group.querySelector('h2').textContent),
  );
const bar = $('#projects');
const shade = () => bar.classList.toggle('stuck', bar.getBoundingClientRect().top < 1);
window.addEventListener('scroll', shade, { passive: true });
shade();

// Preserve a single filter state for search, keyboard, clear and pointer input.
let opened;
function dismiss(restore = false) {
  if (!opened) return;
  const { button, list } = opened;
  opened = null;
  button.setAttribute('aria-expanded', 'false');
  list.inert = true;
  if (restore) button.focus({ preventScroll: true });
}
for (const select of document.querySelectorAll('#filters select')) {
  const label = select.parentElement,
    group = document.createElement('div');
  group.className = 'facet';
  const button = document.createElement('button'),
    list = document.createElement('div');
  button.className = 'trigger';
  button.setAttribute('aria-haspopup', 'listbox');
  button.setAttribute('aria-expanded', 'false');
  list.id = select.id + 'Options';
  list.inert = true;
  list.className = 'choices';
  button.setAttribute('aria-controls', list.id);
  list.setAttribute('role', 'listbox');
  const name = select.getAttribute('aria-label');
  list.setAttribute('aria-label', name);
  select.hidden = true;
  group.append(select);
  button.append(...label.childNodes);
  label.replaceWith(group);
  group.append(button, list);
  const items = Array.from(select.options, (o, i) => {
    const option = document.createElement('button');
    option.setAttribute('role', 'option');
    option.tabIndex = -1;
    option.textContent = o.text;
    option.insertAdjacentHTML('beforeend', icon('tick'));
    option.onclick = () => {
      select.selectedIndex = i;
      dismiss(true);
      select.dispatchEvent(new Event('change', { bubbles: true }));
    };
    list.append(option);
    return option;
  });
  select.sync = () => {
    const text = select.selectedOptions[0].text;
    button.classList.toggle('active', !!select.value);
    button.setAttribute('aria-label', name === text ? name : name + ', ' + text);
    button.title = text;
    items.forEach((o, i) => o.setAttribute('aria-selected', i === select.selectedIndex));
  };
  select.sync();
  function openFilter(keys) {
    dismiss();
    opened = { button, list, group, scrollY: window.scrollY };
    list.inert = false;
    button.setAttribute('aria-expanded', 'true');
    const rect = group.getBoundingClientRect();
    const x = Math.max(10, Math.min(rect.right - list.offsetWidth, innerWidth - 10 - list.offsetWidth));
    list.style.left = x - rect.left + 'px';
    const below = innerHeight - rect.bottom - 24;
    const above = rect.top - 24;
    const flip = below < Math.min(list.scrollHeight, 210) && above > below;
    list.classList.toggle('above', flip);
    list.style.maxHeight = Math.max(50, flip ? above : below) + 'px';
    if (keys) items[select.selectedIndex].focus({ preventScroll: true });
  }
  button.onclick = (e) => (opened?.group === group ? dismiss() : openFilter(e.detail === 0));
  group.onkeydown = (e) => {
    if (e.key === 'Escape' && opened) {
      e.preventDefault();
      dismiss(true);
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    if (opened?.group !== group) openFilter(false);
    const i = items.indexOf(document.activeElement);
    const dest =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? items.length - 1
          : i < 0
            ? select.selectedIndex
            : (i + (e.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length;
    items[dest].focus({ preventScroll: true });
    items[dest].scrollIntoView({ block: 'nearest' });
  };
}
function outside(e) {
  if (opened && !opened.group.contains(e.target)) dismiss();
}
document.addEventListener('pointerdown', outside);
document.addEventListener('focusin', outside);
window.addEventListener('resize', () => dismiss());
window.addEventListener(
  'scroll',
  () => {
    // A queued scroll from the previous filter can arrive after this one opens.
    if (opened && window.scrollY !== opened.scrollY && !opened.list.contains(document.activeElement)) dismiss();
  },
  { passive: true },
);

// Inset scroll indicator keeps the rounded edge of the project preview intact.
const rail = $('#rail'),
  handle = rail.firstElementChild;
let fade, drag;
function updateRail() {
  const range = panel.scrollHeight - panel.clientHeight;
  rail.hidden = range <= 1;
  if (rail.hidden) return;
  const length = Math.max(26, (rail.clientHeight * panel.clientHeight) / panel.scrollHeight);
  handle.style.height = length + 'px';
  handle.style.transform =
    'translateY(' + ((rail.clientHeight - length) * panel.scrollTop) / range + 'px)';
  rail.classList.add('moving');
  clearTimeout(fade);
  fade = setTimeout(() => rail.classList.remove('moving'), 850);
}
panel.addEventListener('scroll', updateRail, { passive: true });
panel.addEventListener('toggle', updateRail, true);
new ResizeObserver(updateRail).observe(panel);
handle.onpointerdown = (e) => {
  handle.setPointerCapture(e.pointerId);
  drag = { start: e.clientY, offset: panel.scrollTop };
};
handle.onpointermove = (e) => {
  if (drag && handle.hasPointerCapture(e.pointerId)) {
    panel.scrollTop =
      drag.offset +
      ((e.clientY - drag.start) * (panel.scrollHeight - panel.clientHeight)) /
        (rail.clientHeight - handle.offsetHeight);
  }
};
handle.onlostpointercapture = () => (drag = null);

const normalize = (value) => value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim();
const tint = ['#edf4ee', '#eaf3f6', '#f7f2e5', '#eff3f1', '#f0f1f7', '#fbf1ed'];
const cards = [];
const parameters = new URLSearchParams(location.search);
const inputs = ['q', 'area', 'status', 'needs'].map((id) => $('#' + id));
for (const field of inputs) {
  const value = parameters.get(field.id);
  if (value && (field.type === 'search' || Array.from(field.options).some((o) => o.value === value)))
    field.value = value;
  field.addEventListener(field.id === 'q' ? 'input' : 'change', () => filter(true));
}
if (!$('#q').value)
  $('#q').value = ['method', 'author']
    .map((key) => parameters.get(key))
    .filter(Boolean)
    .join(' ');

for (const group of groups) {
  const h = group.querySelector('h2'),
    list = group.querySelector('ul'),
    field = h.textContent;
  group.classList.add('group');
  list.classList.add('row');
  const head = document.createElement('div');
  head.className = 'sectionHead';
  h.before(head);
  head.append(h);
  head.insertAdjacentHTML(
    'beforeend',
    '<span class="qty"></span><div class="arrowset"><button aria-label="Previous projects">' +
      icon('left') +
      '</button><button aria-label="Next projects">' +
      icon('right') +
      '</button></div>',
  );
  const arrows = head.querySelector('.arrowset'),
    [prev, next] = arrows.children;
  function refresh() {
    arrows.hidden = list.scrollWidth - list.clientWidth <= 2;
    prev.disabled = list.scrollLeft <= 1;
    next.disabled = list.scrollLeft + list.clientWidth >= list.scrollWidth - 1;
  }
  function move(dir) {
    const first = list.querySelector('li:not([hidden])');
    if (first)
      list.scrollBy({
        left: dir * (first.offsetWidth + parseFloat(getComputedStyle(list).columnGap)),
        behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth',
      });
  }
  prev.onclick = () => move(-1);
  next.onclick = () => move(1);
  list.addEventListener('scroll', refresh, { passive: true });
  new ResizeObserver(refresh).observe(list);
  group.refresh = refresh;
  for (const li of [...list.children].sort((a, b) =>
    b.dataset.created.localeCompare(a.dataset.created),
  )) {
    list.append(li);
    const link = li.querySelector('.listing'),
      cover = li.querySelector('.cover'),
      badge = li.querySelector('.listing-status');
    const id = link.pathname
      .split('/')
      .pop()
      .replace(/\.html$/, '');
    const title = li.querySelector('.listing-name').textContent;
    const ask = li.querySelector('.ask');
    const card = {
      id,
      li,
      link,
      title,
      field,
      cover,
      status: badge.textContent,
      need: ask?.dataset.need,
      apply: false,
      keywords: normalize(
        [
          title,
          field,
          li.dataset.authors,
          li.dataset.methods,
          li.querySelector('.summary').textContent,
          ask?.dataset.need,
        ].join(' '),
      ),
    };
    cover.style.setProperty('--tint', tint[cards.length % tint.length]);
    // A submitted slug must never become an arbitrary global CSS class.
    if (id === 'looping' || id === 'single-head') cover.classList.add(id);
    badge.classList.add('pill');
    badge.classList.toggle('live', card.status === 'Ongoing');
    cover.append(badge);
    cards.push(card);
    for (const resource of li.querySelectorAll('.resource,.ask')) {
      if (resource !== ask) resource.classList.add('action');
      resource.insertAdjacentHTML('afterbegin', icon(resource === ask ? 'chip' : 'doc'));
    }
    if (ask) ask.onclick = () => show(card);
  }
}

function filter(changed = false) {
  const [q, area, status, needs] = inputs.map((input) => input.value);
  const words = normalize(q).split(/\s+/);
  let total = 0;
  for (const c of cards) {
    const visible =
      (!area || c.field === area) &&
      (!status || c.status === status) &&
      (!needs || (needs === 'join' ? c.apply : !!c.li.querySelector('[data-compute]'))) &&
      words.every((w) => c.keywords.includes(w));
    c.li.hidden = !visible;
    if (visible) total++;
  }
  for (const group of groups) {
    const n = group.querySelectorAll('li:not([hidden])').length;
    group.hidden = !n;
    group.querySelector('.qty').textContent = n;
    if (changed) group.querySelector('ul').scrollLeft = 0;
    group.refresh();
  }
  const search = new URLSearchParams();
  for (const s of inputs) {
    if (s.value) search.set(s.id, s.value);
    if (!s.sync) continue;
    s.sync();
    const text = s.selectedOptions[0].textContent,
      caption = $('#' + s.id + 'Label');
    caption.textContent = text;
    caption.dataset.short =
      {
        'Mechanistic interpretability': 'Mech. interp.',
        'Project needs': 'Needs',
        'Any status': 'Status',
        'Needs compute': 'Compute',
        'Open to join': 'Joinable',
        Architecture: 'Arch.',
      }[text] || text;
  }
  $('#found').hidden = !search.size;
  $('#count').textContent = total ? total + ' of ' + cards.length + ' projects' : 'No matching projects';
  if (changed) {
    history.replaceState(null, '', location.pathname + (search.size ? '?' + search : ''));
    if (bar.getBoundingClientRect().top <= 0) window.scrollTo(0, bar.offsetTop);
  }
}
$('.clear').onclick = () => {
  inputs.forEach((s) => (s.value = ''));
  filter(true);
  $('#q').focus({ preventScroll: true });
};
filter();
window.addEventListener('pageshow', () => filter());

async function discussions() {
  const response = await fetch('./discord-projects.json');
  if (!response.ok) return;
  const { guild_id, projects, application_base_url } = await response.json();
  for (const card of cards) {
    const project = projects.find((p) => p.id === card.id);
    if (!project?.thread_id) continue;
    const link = document.createElement('a');
    link.className = 'action';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.href = 'https://discord.com/channels/' + guild_id + '/' + project.thread_id;
    link.innerHTML = icon('talk') + 'Discuss';
    const actions = card.li.querySelector('.actions');
    const links = document.createElement('span');
    links.className = 'card-links';
    links.append(...actions.querySelectorAll('.resource'), link);
    actions.prepend(links);
    card.discussion = link.href;
    if (card.status !== 'Ongoing') continue;
    card.apply = !!project.applications_open;
    if (!card.apply && project.team_requested) {
      fetch(application_base_url + '/availability/' + encodeURIComponent(card.id), {
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((status) => {
          card.apply = status?.discussion === project.thread_id;
          filter();
        })
        .catch(() => {});
    }
  }
  filter();
}
discussions().catch(() => {}); // Detail links remain usable if the catalog is offline.

$('.close').onclick = () => dialog.close();
dialog.onclick = (e) => {
  const r = dialog.getBoundingClientRect();
  if (
    e.target === dialog &&
    (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
  )
    dialog.close();
};
async function show(card) {
  const { li, title, need, field, link, cover, discussion } = card;
  panel.innerHTML =
    '<div class="dhead">' +
    cover.querySelector('.pill').outerHTML +
    esc(field) +
    '</div><h2 id="dtitle">' +
    esc(title) +
    '</h2><p class="credits">' +
    esc(li.dataset.authors) +
    '</p><p>' +
    esc(li.querySelector('.summary').textContent) +
    '</p>' +
    (need ? '<div class="callout"><h3>Project needs</h3><p>' + esc(need) + '</p></div>' : '') +
    '<div class="dactions"><a class="primary" href="' +
    esc(link.href) +
    '">' +
    icon('out') +
    'View project</a>' +
    (discussion
      ? '<a class="secondary" target="_blank" rel="noopener noreferrer" href="' +
        esc(discussion) +
        '">' +
        icon('talk') +
        'Join discussion</a>'
      : '') +
    '</div>';
  const image = cover.cloneNode(true);
  image.querySelector('.pill').remove();
  panel.append(image);
  dialog.showModal();
  panel.scrollTop = 0;
  updateRail();
  try {
    const response = await fetch(link.href);
    if (!response.ok || !image.isConnected) return;
    const template = document.createElement('template');
    template.innerHTML = await response.text();
    if (!image.isConnected) return;
    const steps = template.content.querySelectorAll('.research-thread > ol > li > details');
    if (steps.length) panel.insertAdjacentHTML('beforeend', '<h3>Research steps</h3>');
    for (const [i, step] of steps.entries()) {
      const summary = step.querySelector('.step-title')?.textContent;
      const text = step.querySelector('.step-body p')?.textContent;
      if (summary && text)
        panel.insertAdjacentHTML(
          'beforeend',
          '<details ' +
            (i ? '' : 'open') +
            '><summary>' +
            esc(summary) +
            '</summary><p>' +
            esc(text) +
            '</p></details>',
        );
    }
    updateRail();
  } catch {} // The preview never blocks navigation.
}
