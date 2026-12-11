/* ==========================================================================
   animations.js — GSAP + ScrollTrigger choreography
   Only runs when GSAP loaded. Every starting state is set here (never in
   HTML), so if GSAP is missing all content is simply visible.
   ========================================================================== */
(function () {
  'use strict';

  const html = document.documentElement;
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const ok = () => !!(window.gsap && window.ScrollTrigger);

  /* The intro loader and hero reveal are pure CSS (css/animations.css) so the
     first screen never waits for GSAP to download. */

  /* ---------- Scroll-driven choreography ---------- */
  function scroll() {
    const gsap = window.gsap, ST = window.ScrollTrigger;
    gsap.registerPlugin(ST);
    const ease = 'expo.out';
    const once = (trigger, start = 'top 86%') => ({ trigger, start, once: true });
    // Anything already visible when GSAP arrives stays put: no flash-hide-then-reveal.
    const onScreen = el => { const t = typeof el === 'string' ? document.querySelector(el) : el; if (!t) return false; const r = t.getBoundingClientRect(); return r.top < innerHeight * .9 && r.bottom > 0; };
    const from = (targets, vars, trig) => { if (onScreen(trig)) return; gsap.from(targets, vars); };

    // Masked heading lines (every heading built from .line spans)
    const headings = new Set($$('[data-line]').map(l => l.parentElement));
    headings.forEach(h => {
      from($$('.line__inner', h), { yPercent: 108, duration: 1.2, stagger: .1, ease, scrollTrigger: once(h, 'top 88%') }, h);
    });

    // Simple fade/raise reveals
    $$('[data-reveal]').forEach(el => from(el, { y: 26, opacity: 0, duration: 1.1, ease, scrollTrigger: once(el, 'top 90%') }, el));
    $$('[data-reveal-group]').forEach(g => from(g.children, { y: 22, opacity: 0, duration: 1, stagger: .08, ease, scrollTrigger: once(g, 'top 88%') }, g));

    // Hero: content drifts and softens as you leave (artwork reacts in particles.js)
    gsap.to('.hero__content', { yPercent: -14, opacity: .15, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });

    // About flow: the rail draws as you scroll, stages light up in turn
    const flow = document.querySelector('[data-flow]');
    if (flow) {
      const steps = $$('[data-flow-step]', flow);
      const fill = flow.querySelector('[data-flow-fill]');
      const vertical = window.matchMedia('(max-width: 720px)');
      let lastOn = -1;
      flow.style.setProperty('--p', 0);
      ST.create({
        trigger: flow, start: 'top 78%', end: 'bottom 52%',
        onUpdate(self) {
          const p = self.progress;
          fill.style.transform = vertical.matches ? `scaleY(${p})` : `scaleX(${p})`;
          const on = Math.floor(p * (steps.length - 1) + .02);
          if (on !== lastOn) { lastOn = on; steps.forEach((s, i) => s.classList.toggle('is-on', i <= on && p > 0)); }
        }
      });
      from(steps, { y: 30, opacity: 0, duration: 1, stagger: .1, ease, scrollTrigger: once(flow, 'top 85%') }, flow);
    }

    // Experience: progress line + staggered content per company
    const prog = document.querySelector('[data-timeline-progress]');
    if (prog) gsap.fromTo(prog, { scaleY: 0 }, { scaleY: 1, ease: 'none', scrollTrigger: { trigger: '[data-timeline]', start: 'top 62%', end: 'bottom 62%', scrub: .4 } });
    $$('.tl-entry').forEach(entry => {
      const parts = $$('.tl-entry__head > *, .tl-entry__list li, .perf', entry);
      gsap.from(parts, { y: 22, opacity: 0, duration: .9, stagger: .05, ease, scrollTrigger: once(entry, 'top 82%') });
      gsap.from($$('.tags li', entry), { y: 10, opacity: 0, scale: .9, duration: .6, stagger: .035, ease: 'back.out(2)', scrollTrigger: once($$('.tags', entry)[0] || entry, 'top 92%') });
    });

    // Bento cards rise in sequence
    gsap.from('.card', { y: 64, opacity: 0, duration: 1.15, stagger: .08, ease, scrollTrigger: once('.bento', 'top 84%') });

    // Projects: clipped frame reveal, number, parallax
    $$('.project').forEach(p => {
      const frame = p.querySelector('.project__frame');
      const info = $$('.project__info > *', p);
      gsap.fromTo(frame, { clipPath: 'inset(14% 10% 14% 10% round 28px)', opacity: .3 }, { clipPath: 'inset(0% 0% 0% 0% round 28px)', opacity: 1, duration: 1.5, ease: 'expo.inOut', scrollTrigger: once(p, 'top 78%'), clearProps: 'clipPath' });
      gsap.from(info, { y: 30, opacity: 0, duration: 1.1, stagger: .07, ease, scrollTrigger: once(p, 'top 80%') });
      const num = p.querySelector('.project__num');
      if (num) gsap.from(num, { yPercent: 40, opacity: 0, duration: 1.4, ease, scrollTrigger: once(p, 'top 82%') });
    });
    const mm = gsap.matchMedia();
    mm.add('(min-width: 961px)', () => {
      $$('.project__frame-inner').forEach(inner => {
        gsap.fromTo(inner, { y: 30 }, { y: -30, ease: 'none', scrollTrigger: { trigger: inner.closest('.project'), start: 'top bottom', end: 'bottom top', scrub: true } });
      });
      $$('.project__num').forEach(n => {
        gsap.fromTo(n, { y: 40 }, { y: -40, ease: 'none', scrollTrigger: { trigger: n.closest('.project'), start: 'top bottom', end: 'bottom top', scrub: true } });
      });
    });

    // Playground
    gsap.from('.pg__stage, .pg__side > *', { y: 40, opacity: 0, duration: 1.1, stagger: .07, ease, scrollTrigger: once('.pg', 'top 82%') });

    // Principles: architectural rule draws, then words, then glyph
    $$('[data-principle]').forEach(pr => {
      const tl = gsap.timeline({ scrollTrigger: once(pr, 'top 84%') });
      tl.fromTo(pr.querySelector('.principle__rule'), { scaleX: 0 }, { scaleX: 1, duration: 1.2, ease: 'expo.inOut' })
        .from(pr.querySelector('.principle__title .line__inner'), { yPercent: 108, duration: 1.1, ease }, .25)
        .from([pr.querySelector('.principle__num'), pr.querySelector('.principle__text')], { opacity: 0, y: 16, duration: .9, stagger: .08, ease }, .4)
        .fromTo(pr.querySelectorAll('.principle__glyph path'), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1.4, ease: 'power2.inOut' }, .45);
    });

    // Education
    $$('[data-edu], .edu__end').forEach(row => {
      const tl = gsap.timeline({ scrollTrigger: once(row, 'top 90%') });
      tl.fromTo(row.querySelector('.edu__rule'), { scaleX: 0 }, { scaleX: 1, duration: 1.1, ease: 'expo.inOut' });
      const kids = $$('.edu__years, .edu__school, .edu__program', row);
      if (kids.length) tl.from(kids, { y: 18, opacity: 0, duration: .9, stagger: .07, ease }, .2);
    });

    // Contact: softly illuminated monogram drifts in
    gsap.fromTo('.contact__mark', { y: 80, rotate: -6, opacity: 0 }, { y: 0, rotate: 0, opacity: 1, duration: 2, ease, scrollTrigger: once('.contact', 'top 70%') });

    // Fonts and late layout shifts: recalculate trigger positions
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => ST.refresh());
    window.addEventListener('load', () => ST.refresh(), { once: true });
  }

  window.PPAnim = { ok, scroll };
})();
