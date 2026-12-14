const timeline = document.querySelector('.research-thread');
const steps = [...timeline.querySelectorAll(':scope > ol > li > details')];
const expand = timeline.querySelector('[data-expand-all]');
const allOpen = () => steps.every((step) => step.open);
function label() {
  expand.textContent = allOpen() ? 'Collapse all' : 'Expand all';
}
if (steps.length && expand) {
  expand.hidden = false;
  expand.addEventListener('click', () => {
    const open = !allOpen();
    for (const step of steps) step.open = open;
    label();
  });
  for (const step of steps) step.addEventListener('toggle', label);
  label();
}

// Keep links into a specific experiment useful when its details start closed.
for (const [index, step] of steps.entries()) {
  if (!step.parentElement.id) step.parentElement.id = 'step-' + (index + 1);
}
function revealStep() {
  const target = document.getElementById(location.hash.slice(1));
  const step = steps.find((item) => item.parentElement === target || item.contains(target));
  if (!step) return;
  step.open = true;
  requestAnimationFrame(() => step.parentElement.scrollIntoView({ behavior: 'instant' }));
}
window.addEventListener('hashchange', revealStep);

const heading = document.querySelector('.project-heading');
const back = heading.querySelector('.back-to-projects');
const source = document.referrer && new URL(document.referrer);
const directory = new URL('../', location.href);
if (
  source &&
  source.origin === directory.origin &&
  [directory.pathname, directory.pathname + 'index.html'].includes(source.pathname)
) {
  const url = new URL(back.href);
  url.search = source.search;
  back.href = url.href;
}
const byline = document.createElement('a');
byline.className = 'project-byline';
byline.href = '#authors';
byline.textContent = Array.from(document.querySelectorAll('.authors li'), (li) =>
  li.textContent.trim(),
).join(', ');
heading.append(byline);
const meta = heading.querySelector('.project-meta');
const resources = document.querySelectorAll('.paper-links a.resource');
for (const link of resources) {
  if (![...meta.querySelectorAll('a')].some((a) => a.href === link.href))
    meta.append(link.cloneNode(true));
}
const layout = document.querySelector('.project-layout');
const actions = layout.querySelector('.project-actions');
const needs = document.querySelector('.collaboration-needs');
if (actions) {
  const side = document.createElement('div');
  side.className = 'participate';
  actions.before(side);
  if (needs) side.append(needs);
  side.append(actions);
}

const nav = document.createElement('nav');
nav.className = 'reading-nav';
nav.setAttribute('aria-label', 'Project sections');
document.querySelector('.highlights').id = 'highlights';
nav.innerHTML =
  '<a href="#highlights">Highlights</a><a href="#timeline">Research steps</a><a href="#authors">Authors</a>' +
  '<button type="button" aria-label="Copy project link"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 15 6-6m-4-2 3-3a5 5 0 0 1 7 7l-3 3m-5 3-3 3a5 5 0 0 1-7-7l3-3"/></svg><span aria-live="polite">Copy link</span></button>';
heading.after(nav);
const anchors = [...nav.querySelectorAll('a')];
function highlight() {
  const bottom = window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
  const current = bottom
    ? anchors.at(-1)
    : anchors.findLast((a) => document.querySelector(a.hash).getBoundingClientRect().top <= 100) ||
      anchors[0];
  for (const a of anchors) {
    if (a === current) a.setAttribute('aria-current', 'location');
    else a.removeAttribute('aria-current');
  }
}
window.addEventListener('scroll', highlight, { passive: true });
new ResizeObserver(highlight).observe(layout);
revealStep();
const copyLink = nav.querySelector('button');
let resetCopy;
copyLink.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(location.origin + location.pathname + location.hash);
    copyLink.lastElementChild.textContent = 'Copied';
    copyLink.classList.add('copied');
    clearTimeout(resetCopy);
    resetCopy = setTimeout(() => {
      copyLink.lastElementChild.textContent = 'Copy link';
      copyLink.classList.remove('copied');
    }, 1800);
  } catch {
    window.prompt('Copy the project link', location.href);
  }
});

const figures = [...timeline.querySelectorAll('figure img')];
if (figures.length) {
  const viewer = document.createElement('dialog');
  viewer.className = 'figure-viewer';
  viewer.setAttribute('aria-label', 'Research figure');
  viewer.innerHTML =
    '<div class="figure-toolbar"><button aria-label="Previous figure">←</button><span aria-live="polite"></span>' +
    '<button aria-label="Next figure">→</button><button aria-label="Zoom in">+</button><button aria-label="Close figure">×</button></div>' +
    '<div class="canvas" tabindex="0"><img alt=""></div><p></p>';
  document.body.append(viewer);
  const [previous, next, zoom, close] = viewer.querySelectorAll('button');
  const canvas = viewer.querySelector('.canvas');
  const image = canvas.querySelector('img');
  let selected;
  function scale(large) {
    canvas.classList.toggle('large', large);
    zoom.textContent = large ? '−' : '+';
    zoom.setAttribute('aria-label', large ? 'Zoom out' : 'Zoom in');
    canvas.scrollLeft = large ? (canvas.scrollWidth - canvas.clientWidth) / 2 : 0;
    canvas.scrollTop = large ? (canvas.scrollHeight - canvas.clientHeight) / 2 : 0;
  }
  function display(i) {
    selected = (i + figures.length) % figures.length;
    const original = figures[selected];
    image.src = original.src;
    image.alt = original.alt;
    viewer.querySelector('p').textContent =
      original.closest('figure').querySelector('figcaption')?.textContent || original.alt;
    viewer.querySelector('span').textContent = selected + 1 + ' / ' + figures.length;
    scale(false);
  }
  previous.hidden = next.hidden = figures.length === 1;
  previous.onclick = () => display(selected - 1);
  next.onclick = () => display(selected + 1);
  zoom.onclick = image.onclick = () => scale(!canvas.classList.contains('large'));
  close.onclick = () => viewer.close();
  viewer.onkeydown = (event) => {
    if (canvas.classList.contains('large')) return;
    if (event.key === 'ArrowLeft') previous.click();
    if (event.key === 'ArrowRight') next.click();
  };
  viewer.onclick = (event) => {
    if (event.target === viewer) viewer.close();
  };
  for (const [i, img] of figures.entries()) {
    if (img.closest('a,button')) continue;
    const button = document.createElement('button');
    button.className = 'zoom-figure';
    button.setAttribute('aria-label', 'Enlarge figure ' + (i + 1) + '. ' + img.alt);
    button.setAttribute('aria-haspopup', 'dialog');
    img.before(button);
    button.append(img);
    button.onclick = () => {
      display(i);
      viewer.showModal();
      close.focus();
    };
  }
}
