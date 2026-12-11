/* Studio — renders the work from projects.js and runs the player,
   the photo viewer, the local nav and the reels rail.
   Entrances, parallax and the nav hairline live in assets/fx.js,
   which loads after this file so it sees the cards drawn here. */
(() => {
  'use strict';
  const data = window.PORTFOLIO || { films: [], motion: [], reels: [], explainers: [], photos: [] };
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const esc = (s = '') =>
    String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (n) => String(n).padStart(2, '0');
  const bn = (s) => (/[ঀ-৿]/.test(s) ? ' lang="bn"' : '');
  const reduceMq = window.matchMedia('(prefers-reduced-motion: reduce)');
  const smooth = () => (reduceMq.matches ? 'auto' : 'smooth');

  /* Scroll lock that also holds on iOS Safari (overflow:hidden alone doesn't) */
  let lockCount = 0, lockY = 0;
  const lockScroll = () => {
    if (lockCount++ > 0) return;
    lockY = window.scrollY;
    document.body.style.top = `-${lockY}px`;
    document.body.classList.add('is-locked');
  };
  const unlockScroll = () => {
    if (lockCount === 0 || --lockCount > 0) return;
    document.body.classList.remove('is-locked');
    document.body.style.top = '';
    const html = document.documentElement;
    const prev = html.style.scrollBehavior;
    html.style.scrollBehavior = 'auto';
    window.scrollTo(0, lockY);
    html.style.scrollBehavior = prev;
  };

  /* ---------- Cards ---------- */
  const card = (p, kind, index, { cls = '', cat, eager = false, d = 0, tag = 'article', reveal = true } = {}) => `
    <${tag} class="card ${cls}"${reveal ? ' data-reveal' : ''}${d ? ` data-d="${d}"` : ''}>
      <div class="card-media">
        <img src="${esc(p.image)}" alt="" loading="${eager ? 'eager' : 'lazy'}" decoding="async">
        ${p.preview ? `<video class="preview" muted loop playsinline webkit-playsinline disablepictureinpicture disableremoteplayback x-webkit-airplay="deny" preload="none" tabindex="-1" data-src="${esc(p.preview)}" aria-hidden="true"></video>` : ''}
        <span class="play" aria-hidden="true"></span>
      </div>
      <div class="card-body">
        <p class="card-cat">${esc(cat !== undefined ? cat : p.category || '')}</p>
        <h3 class="card-title"><button type="button" class="card-hit" data-kind="${kind}" data-index="${index}"><span class="sr-only">Play: </span><span${bn(p.title)}>${esc(p.title)}</span></button></h3>
        ${p.description ? `<p class="card-desc">${esc(p.description)}</p>` : ''}
      </div>
    </${tag}>`;

  const films = document.getElementById('films');
  if (films) {
    films.innerHTML = (data.films || [])
      .map((f, i) => card(f, 'film', i, { cls: i === 0 ? 'card-feature' : '', eager: i === 0, d: i === 0 ? 0 : ((i - 1) % 2) + 1 }))
      .join('');
  }
  const motion = document.getElementById('motion-grid');
  if (motion) {
    motion.innerHTML = (data.motion || []).map((f, i) => card(f, 'motion', i, { d: (i % 2) + 1 })).join('');
  }

  const explainers = document.getElementById('explainer-grid');
  if (explainers) {
    const all = (data.explainers || []).map((r, i) => ({ r, i }));
    const wide = all.filter((x) => x.r.wide);
    const tall = all.filter((x) => !x.r.wide);
    explainers.innerHTML =
      wide.map(({ r, i }) => card(r, 'explainer', i, { cls: 'card-feature', cat: `Long-form${r.category ? ` · ${r.category}` : ''}` })).join('') +
      `<div class="explainer-row">${tall.map(({ r, i }, k) => card(r, 'explainer', i, { cls: 'card-tall', d: k + 1 })).join('')}</div>`;
  }

  const track = document.getElementById('reels-track');
  if (track) {
    track.innerHTML = (data.reels || [])
      .map((r, i) => card(r, 'reel', i, { cls: 'card-tall', cat: r.client || '', tag: 'li', reveal: false }))
      .join('');
  }

  /* ---------- Muted previews: play while a card is on screen ---------- */
  const saveData = navigator.connection && navigator.connection.saveData;
  const previews = $$('video.preview');
  const touch = window.matchMedia('(hover: none)').matches;
  const stopPreview = (v) => {
    v.pause();
    v.classList.remove('is-playing');
  };
  const startPreview = (v) => {
    v.muted = true; v.defaultMuted = true; v.playsInline = true;
    v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', '');
    if (touch) previews.forEach((o) => { if (o !== v && !o.paused) stopPreview(o); });
    if (!v.getAttribute('src')) v.src = v.dataset.src;
    const p = v.play();
    if (p) p.then(() => v.classList.add('is-playing')).catch(() => {});
  };
  if (!reduceMq.matches && !saveData && 'IntersectionObserver' in window) {
    /* Wait until a card has stayed on screen briefly before loading its
       video, so fast scrolling never stalls on video work. */
    const timers = new WeakMap();
    const pio = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          const v = e.target;
          clearTimeout(timers.get(v));
          if (e.isIntersecting && !document.body.classList.contains('is-locked')) timers.set(v, setTimeout(() => startPreview(v), touch ? 350 : 150));
          else stopPreview(v);
        }),
      { threshold: 0.6 }
    );
    previews.forEach((v) => pio.observe(v));
  }

  /* ---------- Player ---------- */
  let hls = null;
  const HLS_SRC = 'vendor/hls.min.js';
  const player = document.getElementById('player');
  const pv = document.getElementById('playerVideo');
  const stage = document.getElementById('playerStage');
  const loadScript = (src) =>
    new Promise((res, rej) => {
      if (window.Hls) return res();
      const s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
  const loadSource = (src) => {
    if (hls) { hls.destroy(); hls = null; }
    const isHls = /\.m3u8($|\?)/.test(src);
    if (!isHls || pv.canPlayType('application/vnd.apple.mpegurl')) {
      pv.src = src;
      const p = pv.play(); if (p) p.catch(() => {});
      return;
    }
    loadScript(HLS_SRC)
      .then(() => {
        if (!window.Hls || !window.Hls.isSupported()) { stage.classList.add('is-error'); return; }
        hls = new window.Hls({
          startLevel: -1,
          capLevelToPlayerSize: false,
          abrEwmaDefaultEstimate: 4000000,
          abrBandWidthUpFactor: 0.8,
          maxBufferLength: 30
        });
        hls.loadSource(src);
        hls.attachMedia(pv);
        hls.on(window.Hls.Events.MANIFEST_PARSED, () => { const p = pv.play(); if (p) p.catch(() => {}); });
        hls.on(window.Hls.Events.ERROR, (_, d) => { if (d.fatal) stage.classList.add('is-error'); });
      })
      .catch(() => stage.classList.add('is-error'));
  };
  let lastFocus = null;
  const openPlayer = (kind, index) => {
    const list = { film: data.films, motion: data.motion, reel: data.reels, explainer: data.explainers }[kind] || [];
    const item = list[index];
    if (!item || !player || !pv) return;
    lastFocus = document.activeElement;
    const title = document.getElementById('playerTitle');
    title.textContent = item.title;
    if (bn(item.title)) title.setAttribute('lang', 'bn'); else title.removeAttribute('lang');
    document.getElementById('playerCat').textContent = item.category || item.client || '';
    const link = document.getElementById('playerLink');
    link.href = item.url || '#';
    link.hidden = !item.url;
    stage.classList.toggle('is-vertical', kind === 'reel' || (kind === 'explainer' && !item.wide));
    stage.classList.remove('is-error');
    pv.poster = item.image;
    previews.forEach(stopPreview);
    player.hidden = false;
    lockScroll();
    loadSource(item.video);
    requestAnimationFrame(() => player.classList.add('is-open'));
    player.querySelector('.player-actions .round-btn').focus({ preventScroll: true });
  };
  const closePlayer = () => {
    if (!player || player.hidden) return;
    pv.pause();
    if (hls) { hls.destroy(); hls = null; }
    pv.removeAttribute('src');
    pv.load();
    player.classList.remove('is-open');
    player.hidden = true;
    unlockScroll();
    if (lastFocus) lastFocus.focus({ preventScroll: true });
  };
  document.addEventListener('click', (e) => {
    const hit = e.target.closest('[data-kind]');
    if (hit) return openPlayer(hit.dataset.kind, Number(hit.dataset.index));
    if (e.target.closest('[data-close]')) closePlayer();
  });
  if (pv) {
    /* If a video file ever fails, offer the original post */
    pv.addEventListener('error', () => {
      const link = document.getElementById('playerLink');
      if (!player.hidden && link && !link.hidden) stage.classList.add('is-error');
    });
    pv.addEventListener('loadeddata', () => stage.classList.remove('is-error'));
  }

  /* Keep keyboard focus inside an open dialog */
  const trap = (box, e) => {
    const f = $$('a[href]:not([hidden]), button:not([disabled]), video[controls]', box).filter((el) => el.offsetParent !== null || el === document.activeElement);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };

  /* ---------- Photography ---------- */
  const photos = data.photos || [];
  const pgrid = document.getElementById('photo-grid');
  if (pgrid) {
    pgrid.innerHTML = photos
      .map(
        (p, i) => `
      <button type="button" class="photo" data-reveal="fade" data-photo="${i}" aria-label="View photo: ${esc(p.alt)}">
        <img src="${esc(p.src)}-800.webp" srcset="${esc(p.src)}-800.webp 800w, ${esc(p.src)}-1600.webp 1600w"
          sizes="(max-width: 720px) 50vw, (max-width: 1100px) 33vw, 290px"
          width="${p.w}" height="${p.h}" alt="${esc(p.alt)}" loading="lazy" decoding="async">
      </button>`
      )
      .join('');
  }
  const viewer = document.getElementById('viewer');
  const vImg = document.getElementById('viewerImg');
  const vCount = document.getElementById('viewerCount');
  let vIndex = 0, vLast = null;
  const showPhoto = (i) => {
    if (!photos.length) return;
    vIndex = (i + photos.length) % photos.length;
    const p = photos[vIndex];
    vImg.src = p.src + '-1600.webp';
    vImg.alt = p.alt;
    vCount.textContent = `${pad(vIndex + 1)} / ${pad(photos.length)}`;
    [vIndex + 1, vIndex - 1].forEach((j) => { const q = photos[(j + photos.length) % photos.length]; if (q) new Image().src = q.src + '-1600.webp'; });
  };
  const openViewer = (i) => {
    if (!viewer) return;
    vLast = document.activeElement;
    showPhoto(i);
    viewer.hidden = false;
    lockScroll();
    previews.forEach(stopPreview);
    requestAnimationFrame(() => viewer.classList.add('is-open'));
    viewer.querySelector('.viewer-close').focus({ preventScroll: true });
  };
  const closeViewer = () => {
    if (!viewer || viewer.hidden) return;
    viewer.classList.remove('is-open');
    viewer.hidden = true;
    unlockScroll();
    if (vLast) vLast.focus({ preventScroll: true });
  };
  if (viewer) {
    document.addEventListener('click', (e) => {
      const ph = e.target.closest('[data-photo]');
      if (ph) return openViewer(Number(ph.dataset.photo));
      const st = e.target.closest('[data-vstep]');
      if (st) return showPhoto(vIndex + Number(st.dataset.vstep));
      if (e.target.closest('[data-vclose]') || e.target === viewer) closeViewer();
    });
    let tx = null;
    viewer.addEventListener('touchstart', (e) => { tx = e.touches[0].clientX; }, { passive: true });
    viewer.addEventListener('touchend', (e) => {
      if (tx === null) return;
      const dx = e.changedTouches[0].clientX - tx;
      if (Math.abs(dx) > 40) showPhoto(vIndex + (dx < 0 ? 1 : -1));
      tx = null;
    });
  }

  document.addEventListener('keydown', (e) => {
    if (viewer && !viewer.hidden) {
      if (e.key === 'Escape') closeViewer();
      else if (e.key === 'ArrowRight') showPhoto(vIndex + 1);
      else if (e.key === 'ArrowLeft') showPhoto(vIndex - 1);
      else if (e.key === 'Tab') trap(viewer, e);
      return;
    }
    if (player && !player.hidden) {
      if (e.key === 'Escape') closePlayer();
      else if (e.key === 'Tab') trap(player, e);
    }
  });

  /* ---------- Year ---------- */
  const year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());

  /* ---------- Back to top ---------- */
  $$('[data-to-top]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: smooth() });
    if (history.replaceState) history.replaceState(null, '', location.pathname + location.search);
  }));

  /* ---------- Local nav: hairline once it sticks, and the sections panel on small screens ---------- */
  const lnav = document.getElementById('lnav');
  const toggle = document.getElementById('navToggle');
  const menu = document.getElementById('navMenu');
  if (lnav) {
    let stuck = null;
    const onScroll = () => {
      if (document.body.classList.contains('is-locked')) return;
      const s = lnav.getBoundingClientRect().top <= 0 && window.scrollY > 0;
      if (s !== stuck) { stuck = s; lnav.classList.toggle('is-stuck', s); }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }
  const setMenu = (open) => {
    if (!lnav || !toggle) return;
    lnav.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close sections menu' : 'Open sections menu');
  };
  if (lnav && toggle && menu) {
    let openY = 0;
    toggle.addEventListener('click', () => {
      openY = window.scrollY;
      setMenu(!lnav.classList.contains('is-open'));
    });
    menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
    document.addEventListener('click', (e) => {
      if (lnav.classList.contains('is-open') && !lnav.contains(e.target)) setMenu(false);
    });
    window.addEventListener('scroll', () => {
      if (lnav.classList.contains('is-open') && Math.abs(window.scrollY - openY) > 80) setMenu(false);
    }, { passive: true });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && lnav.classList.contains('is-open')) { setMenu(false); toggle.focus(); }
    });
    window.matchMedia('(min-width: 901px)').addEventListener('change', (e) => { if (e.matches) setMenu(false); });
  }

  /* ---------- Active section in the local nav ---------- */
  const navLinks = $$('.lnav-menu a[href^="#"]');
  const sections = navLinks.map((a) => document.querySelector(a.getAttribute('href'))).filter(Boolean);
  if ('IntersectionObserver' in window && sections.length) {
    const spy = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const link = navLinks.find((a) => a.getAttribute('href') === '#' + entry.target.id);
        if (!link) return;
        if (entry.isIntersecting) {
          navLinks.forEach((a) => {
            a.classList.toggle('is-active', a === link);
            if (a === link) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
          });
        } else if (link.classList.contains('is-active') && entry.boundingClientRect.top > 0 && entry.target === sections[0]) {
          link.classList.remove('is-active'); link.removeAttribute('aria-current');
        }
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    sections.forEach((s) => spy.observe(s));
  }

  /* ---------- Rails: paddle buttons with a disabled state at each end ---------- */
  $$('[data-rail]').forEach((rail) => {
    const controls = document.querySelector(`[data-rail-controls="${rail.dataset.rail}"]`);
    if (!controls) return;
    const [prev, next] = controls.querySelectorAll('button');
    const update = () => {
      const max = rail.scrollWidth - rail.clientWidth - 2;
      prev.disabled = rail.scrollLeft <= 2;
      next.disabled = rail.scrollLeft >= max;
      controls.hidden = max <= 0;
    };
    const step = () => {
      const item = rail.querySelector(':scope > li');
      const gap = parseFloat(getComputedStyle(rail).columnGap) || 0;
      return item ? item.getBoundingClientRect().width + gap : rail.clientWidth * 0.8;
    };
    [prev, next].forEach((b) => b.addEventListener('click', () => {
      rail.scrollBy({ left: Number(b.dataset.dir) * step(), behavior: smooth() });
    }));
    rail.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    window.addEventListener('load', update);
    update();
  });
})();
