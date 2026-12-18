// Progressive enhancement. The select remains the source of truth for forms,
// native input/change events and programmatic selection.
(() => {
  const regions = {
    fra1: ['Fráncfort', 'Frankfurt'],
    ams3: ['Ámsterdam', 'Amsterdam'],
    nyc1: ['Nueva York', 'New York'],
    sfo3: ['San Francisco', 'San Francisco'],
    sgp1: ['Singapur', 'Singapore']
  };
  const symbols = {
    pin: 'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
    overview: 'm2 7 10-5 10 5-10 5L2 7Zm0 5 10 5 10-5M2 17l10 5 10-5',
    network: 'M9 2h6v6H9zM2 16h6v6H2zM16 16h6v6h-6zM12 8v4M5 16v-4h14v4',
    app: 'M3 4h18v16H3zM3 9h18M7 6.5h.2M10 6.5h.2M9 12l-3 2.5L9 17m6-5 3 2.5-3 2.5',
    release: 'M12 16V3m-6 6 6-6 6 6M4 15v5h16v-5',
    down: 'm6 9 6 6 6-6',
    check: 'm5 12 4 4L19 6'
  };

  function icon(key) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    const path = document.createElementNS(ns, 'path');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    path.setAttribute('d', symbols[key] || symbols.overview);
    svg.append(path);
    return svg;
  }

  const searchKey = text => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

  function enhance(select) {
    const region = select.id === 'region';
    const wrapper = document.createElement('span');
    wrapper.className = 'harbor-picker';
    const trigger = document.createElement('span');
    const list = document.createElement('div');
    list.className = 'picker-list';
    list.id = select.id + '-list';
    list.hidden = true;
    list.setAttribute('role', 'listbox');
    trigger.dataset.pickerFor = select.id;
    trigger.setAttribute('role', 'combobox');
    trigger.setAttribute('aria-controls', list.id);
    trigger.setAttribute('aria-expanded', 'false');
    if (select.hasAttribute('aria-describedby')) {
      trigger.setAttribute('aria-describedby', select.getAttribute('aria-describedby'));
    }
    const label = select.labels?.[0]?.querySelector('span');
    const options = [...select.options];
    let active = select.selectedIndex;
    let query = '';
    let typedAt = 0;

    function syncValidity() {
      trigger.tabIndex = select.disabled ? -1 : 0;
      trigger.setAttribute('aria-disabled', String(select.disabled));
      trigger.setAttribute('aria-invalid', select.getAttribute('aria-invalid') || 'false');
    }

    function sync() {
      const language = document.documentElement.lang === 'en' ? 1 : 0;
      const name = select.getAttribute('aria-label') || label?.textContent || select.id;
      trigger.setAttribute('aria-label', name);
      list.setAttribute('aria-label', name);
      syncValidity();
      const value = document.createElement('span');
      value.textContent = options[select.selectedIndex]?.label ?? '—';
      trigger.replaceChildren(icon(region ? 'pin' : select.value), value, icon('down'));
      list.replaceChildren(...options.map((option, i) => {
        const row = document.createElement('div');
        row.id = list.id + '-' + i;
        row.dataset.value = option.value;
        row.setAttribute('role', 'option');
        row.setAttribute('aria-selected', String(option.selected));
        const text = document.createElement('span');
        text.textContent = region ? regions[option.value]?.[language] ?? option.label : option.label;
        row.append(icon(region ? 'pin' : option.value), text);
        if (region) {
          const code = document.createElement('code');
          code.textContent = option.label;
          row.append(code);
        }
        row.append(icon('check'));
        return row;
      }));
      if (!list.hidden) {
        position();
        highlight(select.selectedIndex);
      }
    }

    // Render outside the field so a narrow grid cell can't clip a city name.
    function position() {
      if (list.hidden) return;
      const box = trigger.getBoundingClientRect();
      const viewport = window.visualViewport;
      const top = viewport?.offsetTop || 0;
      const left = viewport?.offsetLeft || 0;
      const w = viewport?.width ?? innerWidth;
      const h = viewport?.height ?? innerHeight;
      if (box.bottom < top || box.top > top + h) return close();
      const width = Math.min(w - 20, Math.max(box.width, region ? 258 : 230));
      const above = box.top - top - 16;
      const below = top + h - box.bottom - 16;
      const up = below < list.scrollHeight + 2 && above > below;
      list.style.width = width + 'px';
      list.style.maxHeight = Math.max(0, up ? above : below) + 'px';
      list.style.left = Math.max(left + 10, Math.min(box.left, left + w - width - 10)) + 'px';
      list.style.top = (up ? box.top - list.offsetHeight - 6 : box.bottom + 6) + 'px';
    }

    function highlight(index) {
      active = Math.min(options.length - 1, Math.max(0, index));
      const row = list.children[active];
      list.querySelector('.current')?.classList.remove('current');
      row.classList.add('current');
      trigger.setAttribute('aria-activedescendant', row.id);
      row.scrollIntoView({ block: 'nearest' });
    }

    function open() {
      if (select.disabled || !list.hidden) return;
      list.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
      position();
      highlight(select.selectedIndex);
    }

    function close() {
      list.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
      trigger.removeAttribute('aria-activedescendant');
      query = '';
    }

    function commit(index) {
      close();
      if (select.disabled || select.selectedIndex === index) return;
      select.selectedIndex = index;
      for (const type of ['input', 'change']) {
        select.dispatchEvent(new Event(type, { bubbles: true }));
      }
    }

    trigger.addEventListener('click', event => {
      event.preventDefault(); // Avoid opening the label's native control too.
      trigger.focus({ preventScroll: true });
      if (list.hidden) open();
      else close();
    });
    trigger.addEventListener('keydown', event => {
      if (select.disabled || event.ctrlKey || event.metaKey) return;
      const key = event.key;
      if (key === 'Tab') {
        if (!list.hidden) commit(active);
        return;
      }
      if (key === 'Escape' && list.hidden) return;
      if (!['Enter', ' ', 'ArrowDown', 'ArrowUp', 'Home', 'End', 'Escape'].includes(key) && key.length !== 1) return;
      event.preventDefault();
      if (key === 'Escape') {
        event.stopPropagation();
        close();
      } else if (key === ' ' || key === 'Enter') {
        if (list.hidden) open();
        else commit(active);
      } else {
        open();
        if (key === 'Home') highlight(0);
        else if (key === 'End') highlight(options.length - 1);
        else if (key === 'ArrowDown') highlight(active + 1);
        else if (key === 'ArrowUp') highlight(active - 1);
        else {
          const now = performance.now();
          query = (now - typedAt < 700 ? query : '') + searchKey(key);
          typedAt = now;
          const i = options.findIndex((option, index) =>
            [option.value, list.children[index].querySelector('span').textContent]
              .some(text => searchKey(text).startsWith(query)));
          if (i !== -1) highlight(i);
        }
      }
    });
    list.addEventListener('mousedown', event => event.preventDefault());
    list.addEventListener('click', event => {
      const row = event.target.closest('[role=option]');
      if (row) commit(options.findIndex(option => option.value === row.dataset.value));
    });
    document.addEventListener('pointerdown', event => {
      if (!list.hidden && !list.contains(event.target) && !wrapper.contains(event.target)) close();
    });
    trigger.addEventListener('blur', close);
    select.addEventListener('focus', () => trigger.focus({ preventScroll: true }));
    select.addEventListener('click', event => event.preventDefault());
    for (const type of ['input', 'change', 'harbor:sync']) select.addEventListener(type, sync);
    document.addEventListener('harbor:language', sync);
    new MutationObserver(syncValidity).observe(select, { attributes: true, attributeFilter: ['aria-invalid', 'disabled'] });
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    window.visualViewport?.addEventListener('resize', position);
    window.visualViewport?.addEventListener('scroll', position);

    select.before(wrapper);
    wrapper.append(select, trigger);
    (select.closest('section, main') || document.body).append(list);
    select.tabIndex = -1;
    select.setAttribute('aria-hidden', 'true');
    sync();
  }

  for (const select of document.querySelectorAll('select[data-picker]')) enhance(select);
})();
