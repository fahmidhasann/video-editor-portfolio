/* Shared motion for the Hub, the Lab and the Studio.
   COPY of fahmidhasann.github.io/assets/fx.js: keep the two identical apart from this header.
   - [data-reveal] elements ease in once when they enter the viewport.
   - [data-parallax="k"] drifts by k × its distance from the viewport centre.
   - [data-zoom] scales from .9 to 1 as it rises into view.
   - .gnav gets .is-scrolled once the page leaves the top.
   One requestAnimationFrame loop that only runs while something on screen
   needs it, and only ever writes transform. Reduced motion: nothing moves,
   everything is shown as is. */
(() => {
  'use strict';
  const root = document.documentElement;
  root.classList.add('js');
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  const calm = mq.matches;
  if (!calm) root.classList.add('m-on');

  /* Global nav hairline */
  const gnav = document.querySelector('.gnav');
  let navOn = null;
  const navState = () => {
    const on = window.scrollY > 4;
    if (on !== navOn && gnav) { navOn = on; gnav.classList.toggle('is-scrolled', on); }
  };
  navState();
  window.addEventListener('scroll', navState, { passive: true });

  /* Split [data-lines] headings into masked lines, keeping their meaning for screen readers */
  document.querySelectorAll('[data-reveal="lines"]').forEach((h) => {
    if (h.querySelector('.line-mask')) return;
    const parts = h.innerHTML.split(/<br\s*\/?>/i);
    const tmp = document.createElement('span');
    const label = parts.map((p) => { tmp.innerHTML = p; return tmp.textContent.trim(); }).join(' ').replace(/\s+/g, ' ');
    h.setAttribute('aria-label', label);
    h.textContent = '';
    parts.forEach((p, i) => {
      const mask = document.createElement('span');
      mask.className = 'line-mask';
      mask.setAttribute('aria-hidden', 'true');
      mask.style.setProperty('--l', i);
      const inner = document.createElement('span');
      inner.innerHTML = p.trim();
      mask.appendChild(inner);
      h.appendChild(mask);
    });
  });

  const reveals = Array.from(document.querySelectorAll('[data-reveal]'));
  if (calm || !('IntersectionObserver' in window)) {
    reveals.forEach((el) => el.classList.add('is-in'));
  } else {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add('is-in');
        io.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
    reveals.forEach((el) => io.observe(el));
    /* Safety net: whatever is on screen once the page has loaded is shown */
    const sweep = () => reveals.forEach((el) => {
      if (!el.classList.contains('is-in') && el.getBoundingClientRect().top < window.innerHeight) el.classList.add('is-in');
    });
    window.addEventListener('load', () => setTimeout(sweep, 400));
  }

  if (calm) return;

  /* ---------- Scroll-linked transforms ---------- */
  const movers = [];
  document.querySelectorAll('[data-parallax]').forEach((el) => movers.push({ el, kind: 'p', k: parseFloat(el.dataset.parallax) || 0.08, on: false }));
  document.querySelectorAll('[data-zoom]').forEach((el) => movers.push({ el, kind: 'z', on: false }));
  if (!movers.length) return;

  /* Only animate what is on (or near) screen */
  const vis = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      const m = movers.find((x) => x.el === e.target);
      if (m) m.on = e.isIntersecting;
    });
    kick();
  }, { rootMargin: '20% 0px 20% 0px' });
  movers.forEach((m) => vis.observe(m.el));

  const small = window.matchMedia('(max-width: 720px)');
  let vh = window.innerHeight;
  let running = false;
  const last = new WeakMap();

  const frame = () => {
    running = false;
    for (const m of movers) {
      if (!m.on) continue;
      const r = m.el.getBoundingClientRect();
      let t;
      if (m.kind === 'p') {
        /* -1 when the element's centre sits at the bottom of the viewport, +1 at the top */
        const c = (r.top + r.height / 2 - vh / 2) / (vh / 2 + r.height / 2);
        const k = small.matches ? m.k * 0.6 : m.k;
        t = `translate3d(0, ${(c * k * 100).toFixed(2)}%, 0) scale(${(1 + k * 2.2).toFixed(3)})`;
      } else {
        /* 0 when its top is at the viewport bottom, 1 once its top reaches 40% of the viewport */
        const p = Math.min(1, Math.max(0, (vh - r.top) / (vh * 0.6)));
        const e = 1 - Math.pow(1 - p, 3);
        t = `scale(${(0.9 + e * 0.1).toFixed(4)})`;
      }
      if (last.get(m.el) !== t) { m.el.style.transform = t; last.set(m.el, t); }
    }
  };
  function kick() {
    if (running) return;
    running = true;
    requestAnimationFrame(frame);
  }
  window.addEventListener('scroll', kick, { passive: true });
  window.addEventListener('resize', () => { vh = window.innerHeight; kick(); }, { passive: true });
  kick();
})();
