const search = document.querySelector('#project-search');
const sections = document.querySelectorAll('.theme');
const count = document.querySelector('#match-count');
const reset = document.querySelector('.filter-summary button');

function normalize(value) {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').trim().toLowerCase();
}

const methods = ['Architecture', 'Mechanistic interpretability', 'Agentic Eval'];
const statuses = ['Ongoing', 'Published', 'Shelved'];
function setupRowScroll(list, theme) {
  function addButton(className, label, forward) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'row-scroll ' + className;
    button.hidden = true;
    button.setAttribute('aria-label', label + ' ' + theme + ' projects');
    button.addEventListener('click', event => scrollPage(forward, event.detail === 0));
    list.before(button);
    return button;
  }

  const previous = addButton('row-previous', 'Show previous', false);
  const next = addButton('row-next', 'Show more', true);

  function updateVisibility() {
    previous.hidden = list.scrollLeft <= 1;
    next.hidden = list.scrollLeft + list.clientWidth >= list.scrollWidth - 1;
  }

  function updateLayout() {
    const cover = list.querySelector('li:not([hidden]) .cover');
    if (cover) {
      const top = (cover.offsetTop + cover.offsetHeight / 2) + 'px';
      previous.style.top = next.style.top = top;
    }
    updateVisibility();
  }

  function scrollPage(forward, focusCard) {
    const bounds = list.getBoundingClientRect();
    const cards = Array.from(list.querySelectorAll('li:not([hidden]) .listing'));
    const target = forward
      ? cards.find(card => card.getBoundingClientRect().right > bounds.right + 1)
      : cards.reverse().find(card => card.getBoundingClientRect().left < bounds.left - 1);
    if (focusCard && target) target.focus({preventScroll: true});

    let left = forward ? list.scrollWidth : 0;
    if (target) {
      const card = target.getBoundingClientRect();
      left = list.scrollLeft + (forward ? card.left - bounds.left : card.right - bounds.right);
    }
    list.scrollTo({
      left,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    });
  }
  list.addEventListener('scroll', updateVisibility, {passive: true});
  new ResizeObserver(updateLayout).observe(list);
  return updateLayout;
}

const entries = Array.from(sections, section => {
  const theme = section.querySelector('h2').textContent;
  const list = section.querySelector('.listings');
  const newestFirst = Array.from(list.children).sort((a, b) =>
    (b.dataset.created || '').localeCompare(a.dataset.created || '')
  );
  list.append(...newestFirst);
  const cards = newestFirst.map(element => {
    const tags = element.dataset.methods.split(', ');
    const status = element.querySelector('.listing-status').textContent;
    return {
      element,
      methods: [theme, ...tags].map(normalize),
      status: normalize(status),
      authors: element.dataset.authors.split(', ').map(normalize)
    };
  });
  return {section, cards, updateLayout: setupRowScroll(list, theme)};
});

function setupCombobox(input, choices) {
  const list = document.getElementById(input.getAttribute('aria-controls'));
  let active = null;

  function close() {
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    active = null;
  }

  function open(filter = '') {
    const words = normalize(filter).split(/\s+/);
    const options = [];
    active = null;
    input.removeAttribute('aria-activedescendant');
    for (const [i, value] of choices.entries()) {
      if (!words.every(word => normalize(value).includes(word))) continue;
      const option = document.createElement('li');
      option.id = list.id + '-' + i;
      option.setAttribute('role', 'option');
      option.setAttribute('aria-selected', String(normalize(input.value) === normalize(value)));
      option.dataset.value = value;
      option.textContent = value || 'Any ' + input.name;
      options.push(option);
    }
    list.replaceChildren(...options);
    list.hidden = !options.length;
    input.setAttribute('aria-expanded', String(!list.hidden));
  }

  function select(option) {
    input.value = option.dataset.value;
    close();
    if (sections.length) applyFilters();
  }

  const toggle = input.parentElement.querySelector('.menu-toggle');
  toggle.addEventListener('mousedown', event => event.preventDefault());
  toggle.addEventListener('click', () => {
    const wasOpen = !list.hidden;
    input.focus();
    if (wasOpen) close();
    else open();
  });

  input.addEventListener('focus', () => open());
  input.addEventListener('click', () => open());
  input.addEventListener('input', () => open(input.value));
  input.addEventListener('blur', close);
  input.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (list.hidden) open();
      const next = event.key === 'ArrowDown';
      active?.classList.remove('active');
      active = next ? active?.nextElementSibling || list.firstElementChild
                    : active?.previousElementSibling || list.lastElementChild;
      active.classList.add('active');
      input.setAttribute('aria-activedescendant', active.id);
      active.scrollIntoView({block: 'nearest'});
    } else if (event.key === 'Enter' && active) {
      event.preventDefault();
      select(active);
    } else if (event.key === 'Escape' || event.key === 'Enter') {
      close();
    }
  });
  list.addEventListener('mousedown', event => event.preventDefault());
  list.addEventListener('click', event => {
    const option = event.target.closest('[role="option"]');
    if (option) select(option);
  });
}

setupCombobox(search.elements.method, methods);
setupCombobox(search.elements.status, ['', ...statuses]);

function setupStickySearch() {
  const header = search.closest('.catalog-header');
  const button = document.createElement('button');
  const label = document.createElement('span');
  button.type = 'button';
  button.className = 'compact-search';
  button.setAttribute('aria-controls', search.id);
  button.append(label, search.querySelector('.search-button img').cloneNode());
  header.querySelector('nav').before(button);

  function measureHeader() {
    const height = header.offsetHeight + 'px';
    document.documentElement.style.setProperty('--catalog-header-height', height);
    if (!header.classList.contains('is-compact')) {
      header.style.setProperty('--expanded-header-height', height);
    }
  }

  function setCompact(compact) {
    if (header.classList.contains('is-compact') === compact) return;
    if (compact) {
      const values = Array.from(new FormData(search).values(), value => value.trim()).filter(Boolean);
      label.textContent = values.join(' · ') || 'Search projects';
      button.setAttribute('aria-label', values.length ? 'Edit search: ' + label.textContent : 'Search projects');
    }
    header.classList.toggle('is-compact', compact);
    measureHeader();
  }

  function updateOnScroll() {
    if (window.scrollY <= 8) setCompact(false);
    else if (window.scrollY >= 100 && !search.contains(document.activeElement)) setCompact(true);
  }

  button.addEventListener('click', () => {
    setCompact(false);
    search.elements.method.focus({preventScroll: true});
  });
  search.addEventListener('focusout', () => requestAnimationFrame(updateOnScroll));
  window.addEventListener('scroll', updateOnScroll, {passive: true});
  window.addEventListener('pageshow', updateOnScroll);
  new ResizeObserver(measureHeader).observe(header);
  measureHeader();
  updateOnScroll();
}
setupStickySearch();

function applyFilters() {
  const methodWords = normalize(search.elements.method.value).split(/\s+/);
  const status = normalize(search.elements.status.value);
  const authorWords = normalize(search.elements.author.value).split(/\s+/);
  let total = 0;
  for (const {section, cards, updateLayout} of entries) {
    let visible = 0;
    for (const card of cards) {
      const matches = card.methods.some(tag => methodWords.every(word => tag.includes(word)))
        && card.status.includes(status)
        && card.authors.some(name => authorWords.every(word => name.includes(word)));
      card.element.hidden = !matches;
      if (matches) visible++;
    }
    section.hidden = visible === 0;
    updateLayout();
    total += visible;
  }
  const active = Array.from(new FormData(search).values()).some(value => value.trim());
  reset.hidden = !active;
  count.textContent = active ? (total ? total + (total === 1 ? ' project' : ' projects') : 'No matching projects') : '';
}

if (sections.length) {
  const params = new URLSearchParams(location.search);
  for (const key of ['method', 'status', 'author']) {
    if (params.has(key)) search.elements[key].value = params.get(key);
  }
  search.addEventListener('input', applyFilters);
  search.addEventListener('submit', event => {
    event.preventDefault();
    applyFilters();
  });
  search.addEventListener('reset', () => {
    requestAnimationFrame(applyFilters);
    search.elements.method.focus();
  });
  window.addEventListener('pageshow', applyFilters);
}
