/* ==========================================================================
   main.js — core behaviour (works with or without GSAP / Lenis)
   ========================================================================== */
(function () {
  'use strict';

  const html = document.documentElement;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const mq = q => window.matchMedia(q).matches;
  const reduce = html.classList.contains('reduce-motion');
  const finePointer = mq('(hover: hover) and (pointer: fine)');
  const CFG = window.PP_CONFIG || { profile: {}, projects: [] };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let lenis = null;

  /* ------------------------------------------------------------------
     Smooth scrolling (Lenis) — synced with ScrollTrigger when present
     ------------------------------------------------------------------ */
  function initSmoothScroll() {
    if (reduce || !window.Lenis) return;
    try {
      lenis = new window.Lenis({ lerp: 0.14, smoothWheel: true, wheelMultiplier: 1 });
      // Lenis re-writes several classes on <html> every time scrolling starts or
      // stops, which forces a style recalculation of the whole page. Keep only
      // the two classes the CSS uses, and touch them only when they change.
      lenis.updateClassName = function () {
        const c = this.rootElement.classList;
        c.add('lenis');
        c.toggle('lenis-stopped', !!this.isStopped);
      };
      lenis.updateClassName();
      if (window.gsap && window.ScrollTrigger) {
        lenis.on('scroll', window.ScrollTrigger.update);
        window.gsap.ticker.add(t => lenis.raf(t * 1000));
        window.gsap.ticker.lagSmoothing(0);
      } else {
        const raf = t => { lenis.raf(t); requestAnimationFrame(raf); };
        requestAnimationFrame(raf);
      }
    } catch (e) { lenis = null; }
  }

  function scrollToTarget(target) {
    // Lenis already honours html { scroll-padding-top }, so no extra offset is needed
    if (lenis) lenis.scrollTo(target.id === 'home' ? 0 : target, { duration: 1.3 });
    else if (target.id === 'home') window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    else target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    // move keyboard focus to the section for screen reader & keyboard users
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  }

  function initAnchors() {
    document.addEventListener('click', e => {
      const a = e.target.closest('a[href^="#"]');
      if (!a) return;
      const id = a.getAttribute('href').slice(1);
      const target = id ? document.getElementById(id) : null;
      if (!target) return;
      e.preventDefault();
      closeMenu(false);
      scrollToTarget(target);
      if (history.replaceState) history.replaceState(null, '', '#' + id);
    });
  }

  /* ------------------------------------------------------------------
     Navigation: scrolled state, active section, indicator
     ------------------------------------------------------------------ */
  function initNav() {
    const nav = $('[data-nav]');
    const links = $$('[data-nav-link]');
    const indicator = $('.nav__indicator');
    const sectionToLink = { home: 'home', about: 'about', experience: 'experience', expertise: 'expertise', projects: 'projects', playground: 'projects' };

    const onScroll = () => nav.classList.toggle('is-scrolled', window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });

    const moveIndicator = link => {
      if (!indicator) return;
      if (!link) { indicator.classList.remove('is-ready'); return; }
      indicator.style.width = link.offsetWidth + 'px';
      indicator.style.transform = `translateX(${link.offsetLeft}px)`;
      indicator.classList.add('is-ready');
    };
    const setActive = id => {
      const key = sectionToLink[id];
      links.forEach(l => {
        const on = l.dataset.navLink === key;
        l.classList.toggle('is-active', on);
        if (on) l.setAttribute('aria-current', 'true'); else l.removeAttribute('aria-current');
      });
      moveIndicator(links.find(l => l.dataset.navLink === key));
    };
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => { if (e.isIntersecting) setActive(e.target.id); });
    }, { rootMargin: '-45% 0px -50% 0px' });
    $$('[data-section]').forEach(s => io.observe(s));
    setActive('home');
    window.addEventListener('resize', () => moveIndicator($('.nav__links a.is-active')));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => moveIndicator($('.nav__links a.is-active')));
  }

  /* ------------------------------------------------------------------
     Mobile menu (focus trap, Esc, staggered CSS transitions)
     ------------------------------------------------------------------ */
  const menu = $('[data-menu]');
  const toggle = $('[data-menu-toggle]');
  let menuOpen = false, menuTimer = 0;

  function openMenu() {
    if (menuOpen) return;
    menuOpen = true;
    clearTimeout(menuTimer);
    menu.hidden = false;
    void menu.offsetWidth; // flush so the transition runs
    menu.classList.add('is-open');
    toggle.setAttribute('aria-expanded', 'true');
    toggle.querySelector('.sr-only').textContent = 'Close menu';
    if (lenis) lenis.stop();
    document.body.style.overflow = 'hidden';
    setTimeout(() => { const f = $('a', menu); if (f) f.focus(); }, 300);
  }
  function closeMenu(returnFocus = true) {
    if (!menuOpen) return;
    menuOpen = false;
    menu.classList.remove('is-open');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.querySelector('.sr-only').textContent = 'Open menu';
    if (lenis) lenis.start();
    document.body.style.overflow = '';
    menuTimer = setTimeout(() => { menu.hidden = true; }, reduce ? 0 : 750);
    if (returnFocus) toggle.focus();
  }
  function initMenu() {
    if (!menu || !toggle) return;
    toggle.addEventListener('click', () => (menuOpen ? closeMenu() : openMenu()));
    document.addEventListener('keydown', e => {
      if (!menuOpen) return;
      if (e.key === 'Escape') { e.preventDefault(); closeMenu(); return; }
      if (e.key === 'Tab') {
        const items = [toggle, ...$$('a', menu)];
        const i = items.indexOf(document.activeElement);
        if (e.shiftKey && (i <= 0)) { e.preventDefault(); items[items.length - 1].focus(); }
        else if (!e.shiftKey && i === items.length - 1) { e.preventDefault(); items[0].focus(); }
      }
    });
    window.addEventListener('resize', () => { if (menuOpen && window.innerWidth > 960) closeMenu(false); });
  }

  /* ------------------------------------------------------------------
     Custom cursor + magnetic buttons + hover lighting
     ------------------------------------------------------------------ */
  function initCursor() {
    if (!finePointer || reduce) return;
    const cursor = $('.cursor');
    if (!cursor) return;
    html.classList.add('has-cursor');
    const ring = $('.cursor__ring', cursor), dot = $('.cursor__dot', cursor);
    const label = $('.cursor__label', cursor);
    let x = innerWidth / 2, y = innerHeight / 2, rx = x, ry = y, seen = false;
    cursor.classList.add('is-hidden');
    window.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      x = e.clientX; y = e.clientY;
      if (!seen) { seen = true; rx = x; ry = y; cursor.classList.remove('is-hidden'); }
    }, { passive: true });
    document.addEventListener('pointerleave', () => cursor.classList.add('is-hidden'));
    document.addEventListener('pointerenter', () => { if (seen) cursor.classList.remove('is-hidden'); });
    document.addEventListener('pointerover', e => {
      const t = e.target;
      const view = t.closest('[data-cursor="view"]');
      const hover = t.closest('a, button, [role="button"], input, label, select, [data-card]');
      cursor.classList.toggle('is-view', !!view);
      cursor.classList.toggle('is-hover', !view && !!hover);
      if (view) label.textContent = view.dataset.cursorLabel || 'View';
    });
    let px = -1, py = -1;
    (function frame() {
      requestAnimationFrame(frame);
      if (Math.abs(x - rx) < .1 && Math.abs(y - ry) < .1 && x === px && y === py) return; // idle: no work
      rx += (x - rx) * 0.22; ry += (y - ry) * 0.22;
      px = x; py = y;
      dot.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      ring.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
    })();
  }

  function initMagnetic() {
    if (!finePointer || reduce) return;
    $$('[data-magnetic]').forEach(el => {
      const strength = el.classList.contains('btn--lg') ? 0.22 : 0.3;
      el.style.transition = 'transform .5s cubic-bezier(.16,1,.3,1), background-color .4s, border-color .4s, color .4s';
      el.addEventListener('pointermove', e => {
        const r = el.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
        el.style.transform = `translate(${dx * strength}px, ${dy * strength}px)`;
      });
      el.addEventListener('pointerleave', () => { el.style.transform = ''; });
    });
  }

  function initHeroLight() {
    const light = $('[data-hero-light]');
    const hero = $('.hero');
    if (!light || !hero || !finePointer || reduce) return;
    let tx = innerWidth * .72, ty = innerHeight * .42, cx = tx, cy = ty, raf = 0, inHero = true;
    new IntersectionObserver(([e]) => { inHero = e.isIntersecting; }).observe(hero);
    const step = () => {
      cx += (tx - cx) * .12; cy += (ty - cy) * .12;
      light.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0)`;
      raf = (Math.abs(tx - cx) > .5 || Math.abs(ty - cy) > .5) ? requestAnimationFrame(step) : 0;
    };
    window.addEventListener('pointermove', e => {
      if (!inHero) return;
      tx = e.clientX; ty = e.clientY + window.scrollY;
      if (!raf) raf = requestAnimationFrame(step);
    }, { passive: true });
  }

  function initLighting() {
    if (!finePointer) return;
    document.addEventListener('pointermove', e => {
      const b = e.target.closest && e.target.closest('.btn');
      if (b) { const r = b.getBoundingClientRect(); b.style.setProperty('--mx', (e.clientX - r.left) + 'px'); b.style.setProperty('--my', (e.clientY - r.top) + 'px'); }
      const c = e.target.closest && e.target.closest('[data-card]');
      if (c) { const r = c.getBoundingClientRect(); c.style.setProperty('--x', (e.clientX - r.left) + 'px'); c.style.setProperty('--y', (e.clientY - r.top) + 'px'); }
    }, { passive: true });
  }

  /* ------------------------------------------------------------------
     Marquee: duplicate the group for a seamless -50% loop
     ------------------------------------------------------------------ */
  function initMarquee() {
    const track = $('.marquee__track');
    const group = $('.marquee__group', track);
    if (!track || !group) return;
    const clone = group.cloneNode(true);
    clone.setAttribute('aria-hidden', 'true');
    track.appendChild(clone);
  }

  /* ------------------------------------------------------------------
     About flow & experience: non-GSAP behaviour
     ------------------------------------------------------------------ */
  function initFlowFallback() {
    if (window.PPAnim && window.PPAnim.ok() && !reduce) return;
    const flow = $('[data-flow]');
    if (!flow) return;
    flow.style.setProperty('--p', 1);
    $$('[data-flow-step]', flow).forEach(s => s.classList.add('is-on'));
  }

  function initExperience() {
    const entries = $$('.tl-entry');
    const index = $$('[data-exp-index]');
    const set = i => {
      entries.forEach((e, k) => e.classList.toggle('is-active', k === i));
      index.forEach((e, k) => e.classList.toggle('is-active', k === i));
    };
    set(0);
    const io = new IntersectionObserver(list => {
      list.forEach(en => { if (en.isIntersecting) set(entries.indexOf(en.target)); });
    }, { rootMargin: '-38% 0px -48% 0px' });
    entries.forEach(e => io.observe(e));

    // 35% performance visual: bars grow and the number counts up
    const perf = $('[data-perf]');
    if (perf) {
      const num = $('[data-count]', perf);
      const pio = new IntersectionObserver(([en]) => {
        if (!en.isIntersecting) return;
        pio.disconnect();
        perf.classList.add('is-in');
        if (reduce || !num) return;
        const to = +num.dataset.count, t0 = performance.now();
        const step = now => {
          const k = Math.min(1, (now - t0) / 1400), e = 1 - Math.pow(1 - k, 4);
          num.textContent = Math.round(to * e);
          if (k < 1) requestAnimationFrame(step);
        };
        num.textContent = '0';
        requestAnimationFrame(step);
      }, { threshold: 0.45 });
      pio.observe(perf);
    }
  }

  /* Optional real portrait (set PROFILE.portrait in config.js) */
  function initPortrait() {
    const src = CFG.profile.portrait;
    const body = $('.about__body');
    if (!src || !body) return;
    const fig = document.createElement('figure');
    fig.className = 'about__portrait';
    fig.innerHTML = `<img src="${esc(src)}" alt="Portrait of ${esc(CFG.profile.name || '')}" loading="lazy" decoding="async" width="480" height="600">`;
    body.prepend(fig);
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { fig.classList.add('is-in'); io.disconnect(); } }, { threshold: .2 });
    io.observe(fig);
  }

  /* ------------------------------------------------------------------
     Projects (rendered from js/config.js) + accessible modal
     ------------------------------------------------------------------ */
  const arrow = (id = 'i-arrow') => `<span class="btn__arrow" aria-hidden="true"><svg><use href="#${id}"/></svg><svg><use href="#${id}"/></svg></span>`;

  function renderProjects() {
    const list = $('[data-projects]');
    if (!list || !CFG.projects.length) return;
    list.innerHTML = CFG.projects.map((p, i) => {
      const num = String(i + 1).padStart(2, '0');
      const interactive = p.visual === 'videostream';
      return `
      <article class="project" data-project="${esc(p.id)}" aria-labelledby="project-${esc(p.id)}">
        <div class="project__info">
          <span class="project__num" aria-hidden="true">${num}</span>
          <p class="project__kicker">Project ${num} — ${esc(p.kicker)}</p>
          <h3 class="project__title" id="project-${esc(p.id)}">${esc(p.name)}</h3>
          <p class="project__desc">${esc(p.description)}</p>
          <ul class="tags" aria-label="Technologies">${p.tech.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
          <div class="project__actions">
            <button class="btn btn--primary" type="button" data-open-project="${esc(p.id)}" data-magnetic>
              <span class="btn__label">View Project Details</span>${arrow()}
            </button>
            <a class="btn btn--ghost" href="${esc(p.repo)}" target="_blank" rel="noopener" data-magnetic>
              <span class="btn__label">View GitHub</span>
              <span class="btn__icon" aria-hidden="true"><svg><use href="#b-github"/></svg></span>
            </a>
          </div>
        </div>
        <div class="project__visual">
          <div class="project__frame"${interactive ? '' : ` data-cursor="view" data-cursor-label="Details" data-open-project="${esc(p.id)}"`}>
            <div class="project__frame-bar" aria-hidden="true"><span class="dots"><i></i><i></i><i></i></span><span>${esc(p.frameLabel || '')}</span><span>${esc(p.frameMeta || '')}</span></div>
            <div class="project__frame-inner" data-project-visual="${esc(p.id)}"></div>
          </div>
        </div>
      </article>`;
    }).join('');
    CFG.projects.forEach(p => {
      const host = $(`[data-project-visual="${p.id}"]`, list);
      if (host && window.PPArch) {
        try { window.PPArch.projectVisual(host, p); } catch (e) { console.error('[portfolio] project visual failed', e); }
      }
    });
  }

  function initModal() {
    const dialog = $('[data-modal]');
    const content = $('[data-modal-content]');
    if (!dialog) return;
    let opener = null;

    const open = (id, from) => {
      const p = CFG.projects.find(x => x.id === id);
      if (!p) return;
      const d = p.details || {};
      opener = from;
      content.innerHTML = `
        <p class="modal__kicker">${esc(p.kicker)}</p>
        <h2 class="modal__title" id="modal-title">${esc(p.name)}</h2>
        <p class="modal__desc">${esc(d.overview || p.description)}</p>
        <div class="modal__grid">
          <div>
            <h3>What it does</h3>
            <ul class="modal__list">${(d.highlights || []).map(h => `<li>${esc(h)}</li>`).join('')}</ul>
          </div>
          <div>
            ${d.flow ? `<h3>Request flow</h3><ol class="modal__flow mono">${d.flow.map((f, i) => `<li><span>${String(i + 1).padStart(2, '0')}</span>${esc(f)}</li>`).join('')}</ol>` : ''}
            ${d.exchange ? `<h3>Example exchange</h3><pre class="modal__code mono">${esc(d.exchange)}</pre>` : ''}
            <h3 style="margin-top:28px">Stack</h3>
            <ul class="tags">${p.tech.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
          </div>
        </div>
        <div class="modal__actions">
          <a class="btn btn--primary" href="${esc(p.repo)}" target="_blank" rel="noopener"><span class="btn__label">View on GitHub</span>${arrow('i-arrow-ur')}</a>
          <button class="btn btn--ghost" type="button" data-modal-close><span class="btn__label">Close</span></button>
        </div>
        ${d.note ? `<p class="modal__note">${esc(d.note)}</p>` : ''}`;
      if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
      if (lenis) lenis.stop();
      document.body.style.overflow = 'hidden';
      content.scrollTop = 0;
      $('.modal__close', dialog).focus();
    };
    const close = () => { if (dialog.open) dialog.close(); };

    dialog.addEventListener('close', () => {
      if (lenis) lenis.start();
      document.body.style.overflow = '';
      if (opener && document.contains(opener)) opener.focus();
    });
    dialog.addEventListener('click', e => {
      if (e.target === dialog || e.target.closest('[data-modal-close]')) close();
    });
    document.addEventListener('click', e => {
      const t = e.target.closest('[data-open-project]');
      if (!t || dialog.contains(t)) return;
      const btn = t.matches('button') ? t : t.closest('.project').querySelector('button[data-open-project]');
      open(t.dataset.openProject, btn);
    });
  }

  /* ------------------------------------------------------------------
     Contact: copy email (Clipboard API → execCommand → manual)
     ------------------------------------------------------------------ */
  let toastTimer = 0;
  function toast(msg) {
    const t = $('[data-toast]');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('is-visible'), 2400);
  }
  function initCopy() {
    const btn = $('[data-copy-email]');
    if (!btn) return;
    const email = CFG.profile.email || ($('[data-email]') || {}).textContent || '';
    const label = $('[data-copy-label]', btn);
    const done = () => {
      btn.classList.add('is-copied'); if (label) label.textContent = 'Copied';
      btn.setAttribute('aria-label', 'Email address copied');
      toast('Email copied to clipboard');
      setTimeout(() => { btn.classList.remove('is-copied'); if (label) label.textContent = 'Copy'; btn.setAttribute('aria-label', 'Copy email address'); }, 2200);
    };
    const legacy = () => {
      const ta = document.createElement('textarea');
      ta.value = email; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
      document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
      ta.remove();
      return ok;
    };
    btn.addEventListener('click', () => {
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(email).then(done, () => (legacy() ? done() : manual()));
      } else if (legacy()) done(); else manual();
    });
    function manual() {
      const a = $('[data-email]');
      if (a) { const r = document.createRange(); r.selectNodeContents(a); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
      toast('Press Ctrl+C / ⌘C to copy');
    }
  }

  /* ------------------------------------------------------------------
     Canvases & bento visuals
     ------------------------------------------------------------------ */
  function canvasSupported() {
    const c = document.createElement('canvas');
    return !!(c.getContext && c.getContext('2d'));
  }
  function initVisuals() {
    const A = window.PPArch, C = window.PPCanvas;
    const safe = (fn, name) => { try { fn(); } catch (e) { console.error('[portfolio] ' + name, e); } };
    if (C && canvasSupported() && !reduce) {
      const hero = $('[data-hero-canvas]');
      if (hero) safe(() => { new C.HeroSculpture(hero); html.classList.add('has-canvas'); }, 'hero');
      const net = $('[data-network-canvas]');
      if (net) safe(() => new C.NetworkField(net), 'network');
      const contact = $('[data-contact-canvas]');
      if (contact) safe(() => new C.AmbientField(contact), 'contact');
    }
    if (A) {
      const df = $('[data-dataflow]'); if (df) safe(() => A.initDataFlow(df), 'dataflow');
      const pl = $('[data-pipeline]'); if (pl) safe(() => A.initPipeline(pl), 'pipeline');
      const pg = $('[data-playground]'); if (pg) safe(() => A.initPlayground(pg), 'playground');
    }
    // Pause SMIL + CSS animations inside cards that are off-screen
    const scopes = $$('[data-anim-scope]');
    const io = new IntersectionObserver(list => list.forEach(e => {
      $$('svg', e.target).forEach(svg => { if (svg.pauseAnimations) (e.isIntersecting ? svg.unpauseAnimations() : svg.pauseAnimations()); });
      e.target.classList.toggle('is-paused', !e.isIntersecting);
    }), { rootMargin: '60px' });
    scopes.forEach(s => io.observe(s));
    if (reduce) $$('svg').forEach(svg => svg.pauseAnimations && svg.pauseAnimations());
  }

  /* ------------------------------------------------------------------
     Intro
     ------------------------------------------------------------------ */
  function initIntro() {
    // The loader and hero reveal run in CSS; here we only remember that the
    // intro played and take the loader out of the DOM flow once it is done.
    try { sessionStorage.setItem('pp:intro', '1'); } catch (e) {}
    const loader = $('.loader');
    if (loader) setTimeout(() => loader.classList.add('is-gone'), 1400);
  }

  /* GSAP / ScrollTrigger / Lenis arrive asynchronously from the CDN. The page
     is fully usable before they do; motion is layered on when they land. */
  function whenLibraries(cb) {
    let done = false;
    const run = () => { if (done) return; done = true; cb(); };
    if (document.readyState === 'complete') run();
    else window.addEventListener('load', run, { once: true });
    setTimeout(run, 6000); // a stalled CDN must not hold anything hostage
  }

  /* ------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------ */
  function boot() {
    const yr = $('[data-year]'); if (yr) yr.textContent = new Date().getFullYear();
    initIntro();
    initAnchors();
    initNav();
    initMenu();
    initMarquee();
    initPortrait();
    renderProjects();
    initModal();
    initExperience();
    initCopy();
    initCursor();
    initMagnetic();
    initLighting();
    initHeroLight();
    initVisuals();
    whenLibraries(() => {
      initSmoothScroll();
      if (window.PPAnim && window.PPAnim.ok() && !reduce) {
        try { window.PPAnim.scroll(); } catch (e) { console.error('[portfolio] scroll animations', e); }
      }
      initFlowFallback();
    });
    // Honour a deep link like /#projects after layout settles
    if (location.hash.length > 1) {
      const t = document.getElementById(location.hash.slice(1));
      if (t) setTimeout(() => scrollToTarget(t), 80);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
