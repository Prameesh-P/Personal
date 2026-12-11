/* ==========================================================================
   architecture.js — SVG systems
   - Diagram          : renders node/edge specs (desktop + mobile layouts)
                        and animates packets along edges (GSAP when present)
   - projectVisual    : architecture loop / VideoStream range-request demo
   - initDataFlow     : cache → index → database card
   - initPipeline     : commit → build → test → deploy card
   - initPlayground   : the interactive distributed-system simulation
   ========================================================================== */
(function () {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const reduce = () => document.documentElement.classList.contains('reduce-motion');
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let uid = 0;

  function el(tag, attrs = {}, parent) {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }

  /* Watch visibility of an element; returns a getter + a promise helper */
  function visibility(target) {
    const state = { visible: false, waiters: [] };
    const io = new IntersectionObserver(([e]) => {
      state.visible = e.isIntersecting && !document.hidden;
      if (state.visible) { state.waiters.forEach(r => r()); state.waiters = []; }
    }, { threshold: 0.15 });
    io.observe(target);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) state.visible = false;
      else { const r = target.getBoundingClientRect(); state.visible = r.bottom > 0 && r.top < innerHeight; if (state.visible) { state.waiters.forEach(f => f()); state.waiters = []; } }
    });
    state.until = () => state.visible ? Promise.resolve() : new Promise(r => state.waiters.push(r));
    return state;
  }

  /* ======================================================================
     DIAGRAM
     ====================================================================== */
  class Diagram {
    constructor(container, spec, opts = {}) {
      this.container = container; this.spec = spec; this.opts = opts;
      this.id = 'dg' + (++uid);
      this.layout = null;
      this.breakpoint = opts.breakpoint || 520;
      this.ro = new ResizeObserver(() => this.check());
      this.ro.observe(container);
      this.check();
    }
    check() {
      const w = this.container.clientWidth || window.innerWidth;
      const next = w < this.breakpoint ? 'm' : 'd';
      if (next !== this.layout) { this.layout = next; this.render(); if (this.opts.onRender) this.opts.onRender(this); }
    }
    rect(id) { return this.rects[id]; }
    render() {
      const L = this.layout === 'm' ? this.spec.mobile : this.spec.desktop;
      const key = this.layout;
      this.container.innerHTML = '';
      const svg = el('svg', { viewBox: `0 0 ${L.w} ${L.h}`, class: 'dg', role: this.opts.interactive ? 'group' : 'img' });
      if (this.opts.label) svg.setAttribute('aria-label', this.opts.label);
      this.svg = svg;
      this.rects = {};
      this.spec.nodes.forEach(n => {
        const pos = n[key]; if (!pos) return;
        const w = pos[2] || L.node[0], h = L.node[1];
        this.rects[n.id] = { x: pos[0], y: pos[1], w, h, cx: pos[0] + w / 2, cy: pos[1] + h / 2 };
      });
      if (this.spec.groups) this.spec.groups.forEach(g => {
        const b = g[key]; if (!b) return;
        el('rect', { x: b[0], y: b[1], width: b[2], height: b[3], rx: 16, class: 'dg-group' }, svg);
        const t = el('text', { x: b[0] + 14, y: b[1] + 20, class: 'dg-group-label' }, svg); t.textContent = g.label;
      });
      const gEdges = el('g', { 'aria-hidden': 'true' }, svg);
      this.packetLayer = el('g', { 'aria-hidden': 'true' }, svg);
      const gNodes = el('g', {}, svg);
      this.edges = {};
      this.spec.edges.forEach(e => {
        const mode = e[key];
        if (mode === 'skip' || !this.rects[e.a] || !this.rects[e.b]) return;
        const d = this.path(this.rects[e.a], this.rects[e.b], mode);
        const p = el('path', { d, class: 'dg-edge' + (e.kind ? ' is-' + e.kind : ' is-flow'), id: `${this.id}-${e.a}-${e.b}` }, gEdges);
        this.edges[e.a + '>' + e.b] = { el: p, rev: false };
        this.edges[e.b + '>' + e.a] = { el: p, rev: true };
      });
      this.nodeEls = {};
      this.spec.nodes.forEach(n => {
        const r = this.rects[n.id]; if (!r) return;
        const g = el('g', { class: 'dg-node' + (n.kind ? ' is-' + n.kind : ''), transform: `translate(${r.x} ${r.y})`, 'data-node': n.id }, gNodes);
        el('rect', { width: r.w, height: r.h, rx: 12 }, g);
        const label = (key === 'm' && n.mlabel) || n.label;
        const sub = (key === 'm' && n.msub) || n.sub;
        const t = el('text', { x: r.w / 2, y: sub ? r.h / 2 - 2 : r.h / 2 + 5 }, g); t.textContent = label;
        if (sub) { const s = el('text', { x: r.w / 2, y: r.h / 2 + 14, class: 'dg-sub' }, g); s.textContent = sub; }
        if (this.opts.interactive) {
          g.setAttribute('tabindex', '0');
          g.setAttribute('role', 'button');
          g.setAttribute('aria-label', `${n.label}: show details`);
          const fire = () => this.opts.onSelect && this.opts.onSelect(n.id);
          g.addEventListener('click', fire);
          g.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); fire(); } });
        }
        this.nodeEls[n.id] = g;
      });
      this.container.appendChild(svg);
    }
    path(A, B, mode) {
      const gx = Math.max(B.x - (A.x + A.w), A.x - (B.x + B.w));
      const gy = Math.max(B.y - (A.y + A.h), A.y - (B.y + B.h));
      const horiz = mode ? mode === 'h' : gx >= gy;
      let x1, y1, x2, y2;
      if (horiz) {
        const right = B.cx > A.cx;
        x1 = right ? A.x + A.w : A.x; y1 = A.cy;
        x2 = right ? B.x : B.x + B.w; y2 = B.cy;
        const mx = (x1 + x2) / 2;
        return `M${x1} ${y1}C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`;
      }
      const down = B.cy > A.cy;
      x1 = A.cx; y1 = down ? A.y + A.h : A.y;
      x2 = B.cx; y2 = down ? B.y : B.y + B.h;
      const my = (y1 + y2) / 2;
      return `M${x1} ${y1}C${x1} ${my} ${x2} ${my} ${x2} ${y2}`;
    }
    setNode(id, cls, on) { const n = this.nodeEls[id]; if (n) n.classList.toggle(cls, on); }
    clearNodes(cls) { Object.values(this.nodeEls).forEach(n => n.classList.remove(cls)); }

    /* Animate a packet from node a to node b. Resolves when it arrives. */
    travel(a, b, { kind = 'req', dur = 0.6 } = {}) {
      const edge = this.edges[a + '>' + b];
      if (!edge) return Promise.resolve();
      const path = edge.el;
      const len = path.getTotalLength();
      const dot = el('circle', { r: 4.2, class: 'dg-packet' + (kind === 'res' ? ' is-res' : kind === 'ext' ? ' is-ext' : '') }, this.packetLayer);
      path.classList.add('is-lit');
      const place = u => {
        const p = path.getPointAtLength((edge.rev ? 1 - u : u) * len);
        dot.setAttribute('cx', p.x); dot.setAttribute('cy', p.y);
      };
      const done = () => { dot.remove(); path.classList.remove('is-lit'); };
      if (reduce()) { place(1); return wait(140).then(done); }
      place(0);
      return new Promise(resolve => {
        if (window.gsap) {
          const st = { u: 0 };
          window.gsap.to(st, { u: 1, duration: dur, ease: 'power1.inOut', onUpdate: () => place(st.u), onComplete: () => { done(); resolve(); } });
        } else {
          const t0 = performance.now();
          const step = now => {
            const k = Math.min(1, (now - t0) / (dur * 1000));
            place(k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
            if (k < 1) requestAnimationFrame(step); else { done(); resolve(); }
          };
          requestAnimationFrame(step);
        }
      });
    }
  }

  /* ======================================================================
     PROJECT VISUALS
     ====================================================================== */
  function projectDiagram(container, project) {
    const vis = visibility(container);
    const dg = new Diagram(container, project.diagram, { label: `Architecture of ${project.name}: ${project.details.flow.join(' → ')}`, breakpoint: 500 });
    let alive = true;
    (async function loop() {
      if (reduce()) return;
      await wait(600);
      while (alive) {
        for (const route of project.diagram.routes) {
          for (let i = 0; i < route.length - 1; i++) {
            await vis.until();
            const a = route[i], b = route[i + 1];
            const back = i >= route.length / 2;
            const node = project.diagram.nodes.find(n => n.id === b);
            const kind = node && node.kind === 'ext' ? 'ext' : (back ? 'res' : 'req');
            dg.setNode(b, 'is-active', true);
            await dg.travel(a, b, { kind, dur: 0.55 });
            setTimeout(() => dg.setNode(b, 'is-active', false), 260);
          }
          await wait(500);
        }
      }
    })();
    return { destroy() { alive = false; } };
  }

  function videoStream(container) {
    const N = 24, CHUNK = 2 * 1024 * 1024, TOTAL = N * CHUNK, DURATION = 240, SEG = DURATION / N;
    const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    container.innerHTML = `
      <div class="vs" style="--n:${N}">
        <div class="vs__server">
          <div class="vs__label"><span>server · <b>video.mp4</b></span><span>48 MB · ${N} × 2 MB ranges</span></div>
          <div class="vs__chunks" aria-hidden="true">${'<span></span>'.repeat(N)}</div>
        </div>
        <div class="vs__wire" aria-live="polite">
          <div class="vs__msg vs__msg--req" data-vs-req>GET /video · <b>Range</b>: waiting…</div>
          <div class="vs__msg vs__msg--res" data-vs-res><b>206</b> Partial Content</div>
        </div>
        <div class="vs__player">
          <div class="vs__label"><span>player</span><span data-vs-buffered>buffered 0 / ${N}</span></div>
          <div class="vs__screen" aria-hidden="true"><div class="vs__scan"></div><div class="vs__frames">${'<i></i>'.repeat(48)}</div><span class="vs__screen-range" data-vs-range-label>bytes —</span><span class="vs__screen-time" data-vs-time>0:00 / ${fmt(DURATION)}</span><span class="vs__screen-state" data-vs-state>ready</span></div>
          <div class="vs__controls">
            <button class="vs__play" type="button" data-vs-play aria-label="Play conceptual video"><svg aria-hidden="true"><use href="#i-play"/></svg></button>
            <div class="vs__timeline">
              <div class="vs__buffer" aria-hidden="true">${'<span></span>'.repeat(N)}</div>
              <input class="vs__range" type="range" min="0" max="${DURATION}" step="1" value="0" aria-label="Seek position in the conceptual video" data-vs-range>
            </div>
          </div>
          <p class="vs__hint">Drag or use arrow keys to seek. Each seek asks the server for a new byte range.</p>
        </div>
      </div>`;
    const chunks = [...container.querySelectorAll('.vs__chunks span')];
    const buf = [...container.querySelectorAll('.vs__buffer span')];
    const reqEl = container.querySelector('[data-vs-req]'), resEl = container.querySelector('[data-vs-res]');
    const range = container.querySelector('[data-vs-range]'), playBtn = container.querySelector('[data-vs-play]');
    const timeEl = container.querySelector('[data-vs-time]'), stateEl = container.querySelector('[data-vs-state]');
    const bufEl = container.querySelector('[data-vs-buffered]'), scan = container.querySelector('.vs__scan');
    const rangeLabel = container.querySelector('[data-vs-range-label]');
    const have = new Set(), pending = new Set();
    let pos = 0, playing = false, timer = 0;
    const vis = visibility(container);

    function flash(node) { node.classList.add('is-flash'); setTimeout(() => node.classList.remove('is-flash'), 420); }
    function request(i) {
      if (i < 0 || i >= N || have.has(i) || pending.has(i)) return Promise.resolve();
      pending.add(i);
      const start = i * CHUNK, end = start + CHUNK - 1;
      reqEl.innerHTML = `GET /video · <b>Range</b>: bytes=${start}-${end}`;
      flash(reqEl);
      chunks[i].classList.add('is-req');
      rangeLabel.textContent = `bytes ${start.toLocaleString('en-US')} – ${end.toLocaleString('en-US')}`;
      return wait(reduce() ? 0 : 420).then(() => {
        resEl.innerHTML = `<b>206</b> Partial Content · Content-Range: bytes ${start}-${end}/${TOTAL}`;
        flash(resEl);
        chunks[i].classList.remove('is-req'); chunks[i].classList.add('is-sent');
        buf[i].classList.add('is-buf');
        have.add(i); pending.delete(i);
        bufEl.textContent = `buffered ${have.size} / ${N}`;
      });
    }
    function update() {
      const i = Math.min(N - 1, Math.floor(pos / SEG));
      range.value = pos;
      range.setAttribute('aria-valuetext', `${fmt(pos)} of ${fmt(DURATION)}`);
      timeEl.textContent = `${fmt(pos)} / ${fmt(DURATION)}`;
      scan.style.setProperty('--pos', (pos / DURATION * 70).toFixed(1) + '%');
      const ready = have.has(i);
      stateEl.textContent = !ready ? 'buffering…' : playing ? 'playing' : 'paused';
      return { i, ready };
    }
    function seek(to) {
      pos = Math.max(0, Math.min(DURATION, to));
      const { i } = update();
      request(i).then(() => { update(); return request(i + 1); });
    }
    function setPlaying(on) {
      playing = on;
      playBtn.innerHTML = `<svg aria-hidden="true"><use href="#i-${on ? 'pause' : 'play'}"/></svg>`;
      playBtn.setAttribute('aria-label', on ? 'Pause conceptual video' : 'Play conceptual video');
      clearInterval(timer);
      if (on) timer = setInterval(async () => {
        if (!vis.visible) return;
        const { i, ready } = update();
        if (!ready) { request(i); return; }
        pos += 1;
        if (pos >= DURATION) { pos = DURATION; update(); setPlaying(false); return; }
        if (pos % SEG > SEG * 0.5) request(i + 1);
        update();
      }, 160);
      update();
    }
    range.addEventListener('input', () => seek(+range.value));
    playBtn.addEventListener('click', () => { if (pos >= DURATION) pos = 0; setPlaying(!playing); if (playing) seek(pos); });
    update();
    // first range request when the demo comes into view
    vis.until().then(() => wait(500)).then(() => { request(0).then(() => request(1)).then(update); });
  }

  function projectVisual(container, project) {
    if (project.visual === 'videostream') return videoStream(container);
    if (project.diagram) return projectDiagram(container, project);
  }

  /* ======================================================================
     DATA FLOW CARD — cache → index → database
     ====================================================================== */
  function initDataFlow(svg) {
    const token = svg.querySelector('[data-token]');
    const status = svg.querySelector('[data-status]');
    const caption = svg.closest('.card').querySelector('[data-df-caption]');
    const layer = n => svg.querySelector(`[data-layer="${n}"]`);
    const Y = { cache: 31, index: 89, db: 147 };
    const SY = { cache: 102, index: 160, db: 218 };
    const vis = visibility(svg);
    const move = (y, ret) => { token.style.transform = `translateY(${y}px)`; token.classList.toggle('is-return', !!ret); return wait(620); };
    const clear = () => ['query', 'cache', 'index', 'db'].forEach(n => layer(n).classList.remove('is-hit', 'is-pass', 'is-miss'));
    const say = (txt, y, miss) => { status.textContent = txt; status.setAttribute('y', y); status.classList.toggle('is-miss', !!miss); };
    const cap = (a, b) => { caption.innerHTML = `<span>${a}</span><span class="muted">${b}</span>`; };
    if (reduce()) { layer('cache').classList.add('is-hit'); say('HIT', SY.cache); return; }
    let hit = false;
    (async function loop() {
      while (true) {
        await vis.until();
        clear(); say('​', SY.cache); await move(0);
        layer('query').classList.add('is-pass'); await wait(300);
        await move(Y.cache);
        if (hit) {
          layer('cache').classList.add('is-hit'); say('HIT', SY.cache);
          cap('cache hit', 'served from Redis · 1 hop');
          await wait(500); await move(0, true);
        } else {
          layer('cache').classList.add('is-miss'); say('MISS', SY.cache, true);
          cap('cache miss', 'cache → index → database');
          await wait(380);
          await move(Y.index); layer('index').classList.add('is-pass'); say('MATCH', SY.index);
          await wait(240);
          await move(Y.db); layer('db').classList.add('is-pass'); say('HYDRATE', SY.db);
          await wait(240);
          await move(Y.cache, true); layer('cache').classList.remove('is-miss'); layer('cache').classList.add('is-hit'); say('SET', SY.cache);
          await wait(300); await move(0, true);
        }
        hit = !hit;
        await wait(1100);
      }
    })();
  }

  /* ======================================================================
     PIPELINE CARD — commit → build → test → deploy
     ====================================================================== */
  function initPipeline(root) {
    const steps = [...root.querySelectorAll('[data-step]')];
    const fill = root.querySelector('[data-pipeline-fill]');
    const log = root.querySelector('[data-pipeline-log]');
    const lines = [
      ['$ git push origin main', '✓ commit received'],
      ['$ docker build -t app:latest .', '✓ image built'],
      ['$ go test ./... -race', '✓ tests passed'],
      ['$ kubectl rollout status deploy/app', '✓ deployment healthy']
    ];
    if (reduce()) { steps.forEach(s => s.classList.add('is-done')); fill.style.transform = 'scaleX(1)'; log.textContent = lines[3][1]; log.classList.add('is-ok'); return; }
    const vis = visibility(root);
    (async function loop() {
      while (true) {
        await vis.until();
        steps.forEach(s => s.classList.remove('is-done', 'is-running'));
        fill.style.transform = 'scaleX(0)';
        log.classList.remove('is-ok'); log.textContent = '$ waiting for commit…';
        await wait(700);
        for (let i = 0; i < steps.length; i++) {
          await vis.until();
          steps[i].classList.add('is-running'); log.classList.remove('is-ok'); log.textContent = lines[i][0];
          await wait(900 + i * 120);
          steps[i].classList.remove('is-running'); steps[i].classList.add('is-done');
          log.textContent = lines[i][1]; log.classList.add('is-ok');
          fill.style.transform = `scaleX(${i / (steps.length - 1)})`;
          await wait(360);
        }
        await wait(2000);
      }
    })();
  }

  /* ======================================================================
     PLAYGROUND — interactive distributed system
     ====================================================================== */
  const PG_SPEC = {
    desktop: { w: 760, h: 470, node: [132, 54] },
    mobile: { w: 340, h: 430, node: [146, 52] },
    nodes: [
      { id: 'client', label: 'Client', sub: 'web · mobile', d: [8, 208], m: [4, 6] },
      { id: 'gateway', label: 'API Gateway', mlabel: 'API Gateway', sub: 'routing · limits', kind: 'core', d: [196, 208], m: [4, 110] },
      { id: 'auth', label: 'Auth Service', sub: 'JWT · scopes', d: [196, 50], m: [190, 110, 146] },
      { id: 'core', label: 'Core Services', sub: 'search · orders', kind: 'core', d: [392, 208], m: [4, 214] },
      { id: 'agent', label: 'AI Agent', sub: 'review · QA', kind: 'ext', d: [392, 386], m: [190, 214, 146] },
      { id: 'redis', label: 'Redis', sub: 'cache', kind: 'store', d: [612, 64], m: [0, 350, 106] },
      { id: 'elastic', label: 'Elasticsearch', mlabel: 'Elastic', sub: 'search index', msub: 'index', kind: 'store', d: [612, 208], m: [117, 350, 106] },
      { id: 'postgres', label: 'PostgreSQL', mlabel: 'Postgres', sub: 'primary data', msub: 'data', kind: 'store', d: [612, 352], m: [234, 350, 106] }
    ],
    edges: [
      { a: 'client', b: 'gateway' },
      { a: 'gateway', b: 'auth' },
      { a: 'gateway', b: 'core' },
      { a: 'core', b: 'agent', kind: 'ext' },
      { a: 'core', b: 'redis', d: 'h' },
      { a: 'core', b: 'elastic' },
      { a: 'core', b: 'postgres', d: 'h', m: 'v' }
    ]
  };

  const PG_INFO = {
    client: ['Client application', 'The browser or mobile app. It sends an HTTPS request carrying a JWT and renders whatever comes back.'],
    gateway: ['API Gateway', 'The single entry point. It routes each request to the right service, applies rate limits and forwards calls over gRPC.'],
    auth: ['Authentication service', 'Verifies the caller\'s token and scopes before any business logic runs. Rejected requests never reach the core.'],
    core: ['Core microservices', 'Stateless Go services for search, listings and orders. They own the business logic and scale horizontally behind the gateway.'],
    redis: ['Redis cache', 'In-memory cache for hot reads. A hit skips the search index and the database entirely; writes invalidate stale keys.'],
    elastic: ['Elasticsearch', 'The full-text search and filtering index, kept in sync with the primary database.'],
    postgres: ['PostgreSQL', 'The source of truth for transactional data such as users and orders, written inside transactions.'],
    agent: ['AI agent', 'An automated reviewer that reads a code change, plans checks, reviews and runs QA, then returns structured feedback.']
  };

  function initPlayground(root) {
    const wrap = root.querySelector('[data-pg-svg]');
    const log = root.querySelector('[data-pg-log]');
    const run = root.querySelector('[data-pg-run]');
    const statusEl = root.querySelector('[data-pg-status]');
    const infoT = root.querySelector('[data-pg-info-title]');
    const infoB = root.querySelector('[data-pg-info-body]');
    let cached = false, cacheUses = 0, busy = false, n = 0, reqN = 0, selected = null;

    const select = id => {
      if (selected) dg.setNode(selected, 'is-selected', false);
      selected = id; dg.setNode(id, 'is-selected', true);
      infoT.textContent = PG_INFO[id][0]; infoB.textContent = PG_INFO[id][1];
    };
    const dg = new Diagram(wrap, PG_SPEC, {
      interactive: true, breakpoint: 560,
      label: 'Simulated architecture: client, API gateway, auth service, core services, AI agent, Redis, Elasticsearch and PostgreSQL',
      onSelect: select,
      onRender: d => { if (selected) d.setNode(selected, 'is-selected', true); }
    });

    function line(who, msg, cls = '') {
      const first = log.querySelector('li.muted:only-child'); if (first) first.remove();
      const li = document.createElement('li');
      li.className = 'is-new';
      li.innerHTML = `<span class="n">${String(++n).padStart(2, '0')}</span><span class="who">${esc(who)}</span><span class="msg ${cls}">${esc(msg)}</span>`;
      log.appendChild(li);
      while (log.children.length > 60) log.firstElementChild.remove();
      log.scrollTop = log.scrollHeight;
    }
    const pause = ms => wait(reduce() ? 0 : ms);
    async function hop(a, b, who, msg, cls, kind) {
      if (who) line(who, msg, cls);
      dg.setNode(b, 'is-active', true);
      await dg.travel(a, b, { kind: kind || 'req', dur: 0.58 });
      await pause(80);
      dg.setNode(b, 'is-active', false);
    }
    async function at(node, who, msg, cls, hit) {
      dg.setNode(node, hit ? 'is-hit' : 'is-active', true);
      line(who, msg, cls);
      await pause(380);
      dg.setNode(node, hit ? 'is-hit' : 'is-active', false);
    }

    const routes = {
      async search() {
        await hop('client', 'gateway', 'client', 'GET /v1/listings?q=sofa');
        await at('gateway', 'gateway', 'route → search-svc · rate limit ok');
        await hop('gateway', 'auth', 'gateway', 'verify bearer token');
        await at('auth', 'auth', 'JWT valid · scope=listings:read', 'ok');
        await hop('auth', 'gateway', '', '', '', 'res');
        await hop('gateway', 'core', 'gateway', 'gRPC Search(q="sofa")');
        await hop('core', 'redis', 'search-svc', 'GET listings:sofa');
        let outcome;
        if (cached) {
          cacheUses++; outcome = 'cache hit · served from Redis';
          await at('redis', 'redis', 'HIT · skipping index and database', 'ok', true);
          await hop('redis', 'core', '', '', '', 'res');
          if (cacheUses >= 3) { cached = false; cacheUses = 0; line('redis', 'key listings:sofa expired (TTL)', 'warn'); }
        } else {
          await at('redis', 'redis', 'MISS', 'warn');
          await hop('redis', 'core', '', '', '', 'res');
          await hop('core', 'elastic', 'search-svc', 'query index · filters + ranking');
          await at('elastic', 'elastic', 'results ranked', 'ok', true);
          await hop('elastic', 'core', '', '', '', 'res');
          await hop('core', 'redis', 'search-svc', 'SET listings:sofa EX 60');
          await hop('redis', 'core', '', '', '', 'res');
          cached = true; cacheUses = 0; outcome = 'cache miss → index, now cached';
        }
        await hop('core', 'gateway', 'search-svc', '200 · results serialized', '', 'res');
        await hop('gateway', 'client', 'gateway', '200 OK → client', 'ok', 'res');
        line('client', 'results rendered', 'ok');
        return outcome;
      },
      async checkout() {
        await hop('client', 'gateway', 'client', 'POST /v1/orders');
        await at('gateway', 'gateway', 'route → order-svc');
        await hop('gateway', 'auth', 'gateway', 'verify bearer token');
        await at('auth', 'auth', 'JWT valid · scope=orders:write', 'ok');
        await hop('auth', 'gateway', '', '', '', 'res');
        await hop('gateway', 'core', 'gateway', 'gRPC CreateOrder()');
        await at('core', 'order-svc', 'validate cart · reserve stock');
        await hop('core', 'postgres', 'order-svc', 'BEGIN · INSERT order · COMMIT');
        await at('postgres', 'postgres', 'transaction committed', 'ok', true);
        await hop('postgres', 'core', '', '', '', 'res');
        await hop('core', 'redis', 'order-svc', 'DEL cart:visitor');
        await hop('redis', 'core', '', '', '', 'res');
        await hop('core', 'gateway', 'order-svc', '201 · order created', '', 'res');
        await hop('gateway', 'client', 'gateway', '201 Created → client', 'ok', 'res');
        return 'order written to PostgreSQL';
      },
      async agent() {
        await hop('client', 'gateway', 'client', 'POST /v1/reviews (diff)');
        await at('gateway', 'gateway', 'route → review-svc');
        await hop('gateway', 'auth', 'gateway', 'verify bearer token');
        await at('auth', 'auth', 'JWT valid · scope=reviews:write', 'ok');
        await hop('auth', 'gateway', '', '', '', 'res');
        await hop('gateway', 'core', 'gateway', 'gRPC RequestReview()');
        await hop('core', 'agent', 'review-svc', 'dispatch diff to agent', '', 'ext');
        await at('agent', 'agent', 'plan → review → QA checks', '', true);
        await at('agent', 'agent', 'feedback ready', 'ok', true);
        await hop('agent', 'core', '', '', '', 'res');
        await hop('core', 'gateway', 'review-svc', '200 · feedback attached', '', 'res');
        await hop('gateway', 'client', 'gateway', '200 OK → client', 'ok', 'res');
        return 'review returned by AI agent';
      }
    };

    run.addEventListener('click', async () => {
      if (busy) return;
      busy = true; run.disabled = true;
      const r = (root.querySelector('input[name="pg-route"]:checked') || {}).value || 'search';
      statusEl.textContent = 'running · ' + r;
      line('sim', `── request ${++reqN} · route=${r} ──`, 'muted');
      try { const summary = await routes[r](); statusEl.textContent = 'idle · ' + summary; }
      finally { busy = false; run.disabled = false; }
    });
    root.querySelector('[data-pg-flush]').addEventListener('click', () => { cached = false; cacheUses = 0; line('redis', 'FLUSHALL · cache cleared', 'warn'); });
    root.querySelector('[data-pg-clear]').addEventListener('click', () => { log.innerHTML = '<li class="muted">$ log cleared.</li>'; n = 0; });
  }

  window.PPArch = { Diagram, projectVisual, initDataFlow, initPipeline, initPlayground };
})();
