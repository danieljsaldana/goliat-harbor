// A single play/pause setting for the preview and the detailed diagram.
(() => {
  'use strict';
  const ns = 'http://www.w3.org/2000/svg';
  const controls = document.querySelectorAll('[data-motion]');
  if (!globalThis.IntersectionObserver || !document.createElementNS(ns, 'path').getTotalLength) {
    const noop = () => noop;
    globalThis.harbor.createFlow = noop;
    controls.forEach(button => { button.hidden = true; });
    return;
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const key = 'goliat-harbor.motion';
  const players = [];
  let paused = reduced.matches;
  try { paused ||= localStorage.getItem(key) === 'paused'; } catch { /* Local file. */ }

  function sync() {
    const en = document.documentElement.lang === 'en';
    const label = paused ? (en ? 'Animate connections' : 'Animar conexiones')
      : (en ? 'Pause animations' : 'Pausar animaciones');
    for (const button of controls) {
      button.title = label;
      button.setAttribute('aria-label', label);
      button.querySelector('use').setAttribute('href', paused ? '#resume' : '#pause');
    }
    players.forEach(update => update());
  }

  for (const button of controls) button.addEventListener('click', () => {
    paused = !paused;
    try {
      if (paused) localStorage.setItem(key, 'paused');
      else localStorage.removeItem(key);
    } catch { /* In-memory controls still work. */ }
    sync();
  });
  reduced.addEventListener('change', () => {
    if (reduced.matches) paused = true;
    sync();
  });
  document.addEventListener('harbor:language', sync);
  document.addEventListener('visibilitychange', sync);
  sync();

  // Each step runs in parallel in Dev and Prod. Collapse missing steps when
  // a node is highlighted so the user never has to wait for unrelated routes.
  function schedule(tracks) {
    const steps = [...new Set(tracks.map(track => track.step))].sort((a, b) => a - b);
    let elapsed = 0;
    for (const step of steps) {
      const group = tracks.filter(track => track.step === step);
      const longest = Math.max(...group.map(track => track.length));
      const duration = Math.min(1950, 620 + longest * 4.4);
      for (const track of group) {
        track.start = elapsed;
        track.duration = Math.max(520, duration * track.length / longest);
      }
      elapsed += duration + 80;
    }
    return elapsed + 340;
  }

  // A single short dash with a round cap travels down the original path.
  // The head and halo inherit their position from the group.
  function pulse(layer, { d, color }, dark) {
    const group = document.createElementNS(ns, 'g');
    layer.append(group);
    function stroke(ink, width, opacity) {
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', d);
      path.setAttribute('stroke', ink);
      path.setAttribute('stroke-width', width);
      path.setAttribute('stroke-opacity', opacity);
      path.setAttribute('stroke-dasharray', '.01 9999');
      group.append(path);
      return path;
    }
    const tail = stroke(color, 3.2, .74);
    const length = tail.getTotalLength();
    group.style.display = 'none';
    const dash = Math.min(23, length * .22);
    tail.setAttribute('stroke-dasharray', dash + ' 9999');
    stroke(color, 15, dark ? .26 : .16);
    stroke(dark ? color : '#fff', 9, 1);
    stroke(dark ? '#fff' : color, 6, 1);
    return {
      length,
      draw(progress) {
        if (!(progress > 0 && progress < 1)) {
          if (!group.style.display) group.style.display = 'none';
          return;
        }
        const offset = -length * progress;
        if (group.style.display) group.style.display = '';
        group.style.opacity = Math.min(1, progress * 8, (1 - progress) * 7);
        group.setAttribute('stroke-dashoffset', offset);
        tail.setAttribute('stroke-dashoffset', offset + dash);
      }
    };
  }

  globalThis.harbor.createFlow = (container, dark = false) => {
    let visible = false, svg, layer, frame, previous, cycle, elapsed = 0;
    let tracks = [], active = [], point;
    function tick(now) {
      elapsed = (elapsed + now - (previous ?? now)) % cycle;
      previous = now;
      for (const track of active) track.draw((elapsed - track.start) / track.duration);
      frame = requestAnimationFrame(tick);
    }
    function highlight(id) {
      point = id;
      if (!layer) return;
      for (const track of active) track.draw(0);
      active = tracks.filter(track => !id || track.from === id || track.to === id);
      cycle = schedule(active);
      elapsed = 0;
      previous = undefined;
    }
    function update() {
      const play = visible && !document.hidden && !paused;
      if (!play || !svg) {
        cancelAnimationFrame(frame);
        frame = undefined;
        previous = undefined;
        if (layer) layer.style.display = 'none';
        return;
      }
      // Build once per diagram and reuse the same paths across pointer and
      // keyboard changes. Static or offscreen diagrams need no animation work.
      if (!layer) {
        layer = document.createElementNS(ns, 'g');
        layer.setAttribute('data-flow-layer', '');
        layer.setAttribute('aria-hidden', 'true');
        layer.setAttribute('pointer-events', 'none');
        layer.setAttribute('fill', 'none');
        layer.setAttribute('stroke-linecap', 'round');
        layer.setAttribute('stroke-linejoin', 'round');
        svg.insertBefore(layer, svg.querySelector('[data-point]'));
        tracks = tracks.map(route => ({ ...route, ...pulse(layer, route, dark) }));
        highlight(point);
      }
      layer.style.display = '';
      frame ??= requestAnimationFrame(tick);
    }
    players.push(update);
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    }).observe(container);

    return (target, routes) => {
      layer?.remove();
      layer = undefined;
      point = undefined;
      active = [];
      svg = target;
      tracks = routes;
      update();
      return highlight;
    };
  };
})();
