/* ==========================================================================
   particles.js — Canvas visuals
   - HeroSculpture : projected 3D "computational core" with orbiting services
   - NetworkField  : interactive node graph (Distributed Systems card)
   - AmbientField  : slow particle field behind the contact section
   All loops pause off-screen and when the tab is hidden; DPR is capped.
   ========================================================================== */
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const isSmall = () => window.innerWidth < 768;
  const maxDpr = () => Math.min(window.devicePixelRatio || 1, isSmall() ? 1.5 : 1.75);

  /* ---------- shared: size a canvas to its box ---------- */
  function fit(canvas, ctx, maxPixels) {
    const r = canvas.getBoundingClientRect();
    let dpr = maxDpr();
    if (maxPixels && r.width * r.height * dpr * dpr > maxPixels) dpr = Math.max(1, Math.sqrt(maxPixels / (r.width * r.height)));
    const w = Math.max(1, Math.round(r.width * dpr));
    const h = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w: r.width, h: r.height };
  }

  /* ---------- shared: run a frame loop only while visible ---------- */
  class Loop {
    constructor(el, frame, opts = {}) {
      this.el = el; this.frame = frame; this.visible = false; this.raf = 0;
      this.fpsCap = opts.fps || 60; this.last = 0; this.t0 = performance.now();
      this.tick = this.tick.bind(this);
      this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.sync(); }, { rootMargin: '80px' });
      this.io.observe(el);
      this.onVis = () => this.sync();
      document.addEventListener('visibilitychange', this.onVis);
    }
    sync() {
      const run = this.visible && !document.hidden;
      if (run && !this.raf) { this.last = 0; this.raf = requestAnimationFrame(this.tick); }
      if (!run && this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; }
    }
    tick(now) {
      this.raf = requestAnimationFrame(this.tick);
      const minDt = 1000 / this.fpsCap - 2;
      if (this.last && now - this.last < minDt) return;
      const dt = this.last ? Math.min((now - this.last) / 1000, 0.05) : 1 / 60;
      this.last = now;
      this.frame((now - this.t0) / 1000, dt);
    }
    destroy() {
      cancelAnimationFrame(this.raf); this.io.disconnect();
      document.removeEventListener('visibilitychange', this.onVis);
    }
  }

  /* ---------- 3D helpers ---------- */
  function icosahedron(r) {
    const t = (1 + Math.sqrt(5)) / 2, n = Math.hypot(1, t);
    const raw = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
    const verts = raw.map(p => p.map(c => c / n * r));
    const edges = [], L = 2 / n * r;
    for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) {
      const a = verts[i], b = verts[j];
      if (Math.abs(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) - L) < 1e-6) edges.push([i, j]);
    }
    return { verts, edges };
  }
  function rotate(p, ax, ay, out) {
    let x = p[0], y = p[1], z = p[2];
    let c = Math.cos(ay), s = Math.sin(ay);
    const x1 = x * c + z * s, z1 = -x * s + z * c;
    c = Math.cos(ax); s = Math.sin(ax);
    out[0] = x1; out[1] = y * c - z1 * s; out[2] = y * s + z1 * c;
    return out;
  }

  /* ======================================================================
     HERO SCULPTURE
     Performance notes: geometry that does not change is precomputed, nothing
     is allocated per frame, strokes are batched into a handful of paths by
     depth "bucket", there is no canvas shadowBlur, and the backing store is
     capped at ~1.7 MP so large/retina screens don't paint 3–4 MP per frame.
     ====================================================================== */
  const BUCKETS = 4;
  class HeroSculpture {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: true });
      this.hero = canvas.closest('.hero');
      this.small = isSmall();
      this.mouse = { x: 0, y: 0, tx: 0, ty: 0 };
      this.heroH = this.hero ? this.hero.offsetHeight : innerHeight;

      this.outer = icosahedron(1);
      this.inner = icosahedron(0.5);
      const tilt = (r, tx, tz, k = 1) => (a) => rotate([Math.cos(a) * r * k, 0, Math.sin(a) * r * k], tx, tz, [0, 0, 0]);
      const SEG = this.small ? 56 : 96;
      this.rings = [
        { r: 1.75, tx: 1.15, tz: 0.25, speed: 0.10, color: '99,139,255' },
        { r: 2.3, tx: 1.35, tz: -0.4, speed: -0.07, color: '169,155,255' },
        { r: 2.75, tx: 1.62, tz: 0.12, speed: 0.05, color: '84,230,215' }
      ].map(rg => {
        const f = tilt(rg.r, rg.tx, rg.tz);
        rg.base = Array.from({ length: SEG + 1 }, (_, i) => f(i / SEG * TAU));
        rg.scr = rg.base.map(() => [0, 0, 0]); rg.rot = rg.base.map(() => [0, 0, 0]);
        return rg;
      });
      // instrument ticks around the inner ring (precomputed)
      const r0 = this.rings[0], fi = tilt(r0.r, r0.tx, r0.tz, 1.03), fo = tilt(r0.r, r0.tx, r0.tz, 1.07);
      this.ticks = this.small ? [] : Array.from({ length: 48 }, (_, i) => ({ a: fi(i / 48 * TAU), b: fo(i / 48 * TAU), ra: [0, 0, 0], sa: [0, 0, 0], sb: [0, 0, 0], rb: [0, 0, 0] }));

      const labels = ['gateway', 'auth', 'search', 'cache', 'agent', 'db', 'queue', 'api'];
      this.nodes = labels.map((label, i) => ({ label, ring: i % 3, a: i / labels.length * TAU + i * 0.37, local: [0, 0, 0], p: [0, 0, 0], s: [0, 0, 0] }));

      const count = this.small ? 50 : 120;
      this.particles = Array.from({ length: count }, () => {
        const u = Math.random() * 2 - 1, th = Math.random() * TAU, r = 1.35 + Math.random() * 1.9, k = Math.sqrt(1 - u * u);
        return { p: [k * Math.cos(th) * r, u * r * 0.7, k * Math.sin(th) * r], sp: (Math.random() * 0.5 + 0.2) * (Math.random() < .5 ? 1 : -1), a: Math.random() * TAU, s: Math.random(), w: [0, 0, 0], r: [0, 0, 0], sc: [0, 0, 0] };
      });

      this.links = [];
      this.nodes.forEach((n, i) => {
        this.links.push({ type: 'spoke', a: i, v: (i * 5) % 12 });
        this.links.push({ type: 'chord', a: i, b: (i + 3) % this.nodes.length });
      });
      this.packets = Array.from({ length: this.small ? 5 : 9 }, (_, i) => this.newPacket(i * 0.13));

      this.ov = this.outer.verts.map(() => [0, 0, 0]); this.os = this.outer.verts.map(() => [0, 0, 0]);
      this.iv = this.inner.verts.map(() => [0, 0, 0]); this.is = this.inner.verts.map(() => [0, 0, 0]);
      this.floor = [];
      for (let i = -5; i <= 5; i++) {
        this.floor.push({ a: [i * 0.52, 2.35, -2.6], b: [i * 0.52, 2.35, 2.6], i }, { a: [-2.6, 2.35, i * 0.52], b: [2.6, 2.35, i * 0.52], i });
      }
      this.fa = [0, 0, 0]; this.fb = [0, 0, 0]; this.fsa = [0, 0, 0]; this.fsb = [0, 0, 0];

      this.onMove = e => {
        this.mouse.tx = (e.clientX / innerWidth) * 2 - 1;
        this.mouse.ty = (e.clientY / innerHeight) * 2 - 1;
      };
      window.addEventListener('pointermove', this.onMove, { passive: true });
      this.ro = new ResizeObserver(() => { this.size = fit(canvas, this.ctx, 1.7e6); this.heroH = this.hero ? this.hero.offsetHeight : innerHeight; });
      this.ro.observe(canvas);
      this.size = fit(canvas, this.ctx, 1.7e6);
      this.loop = new Loop(canvas, (t, dt) => this.draw(t, dt), { fps: this.small ? 30 : 60 });
    }

    newPacket(delay = 0) {
      const link = this.links[Math.floor(Math.random() * this.links.length)];
      return { link, t: -delay, speed: 0.35 + Math.random() * 0.35, dir: Math.random() < 0.5 ? 1 : -1, tx: new Float32Array(16), n: 0 };
    }

    proj(p, out) {
      const k = 6 / (6 + p[2]);
      out[0] = this.cx + p[0] * this.S * k; out[1] = this.cy + p[1] * this.S * k; out[2] = k;
      return out;
    }

    draw(t, dt) {
      const ctx = this.ctx, { w, h } = this.size, m = this.mouse;
      ctx.clearRect(0, 0, w, h);
      m.x += (m.tx - m.x) * 0.05; m.y += (m.ty - m.y) * 0.05;
      const sc = Math.min(1, Math.max(0, window.scrollY / this.heroH));
      const ay = t * 0.12 + m.x * 0.45 + sc * 1.4;
      const ax = 0.18 + m.y * 0.22 + sc * 0.5;
      this.S = Math.min(w, h) * 0.2 * (1 + sc * 0.35);
      this.cx = w / 2 + m.x * 10; this.cy = h / 2 + m.y * 8 - sc * h * 0.06;
      ctx.globalAlpha = 1 - sc * 0.75;
      ctx.lineCap = 'round';

      /* floor grid — one path per distance-from-centre band */
      ctx.lineWidth = 1;
      for (let band = 0; band <= 5; band++) {
        ctx.beginPath();
        for (const f of this.floor) {
          if (Math.abs(f.i) !== band) continue;
          this.proj(rotate(f.a, ax * 0.6, ay * 0.25, this.fa), this.fsa);
          this.proj(rotate(f.b, ax * 0.6, ay * 0.25, this.fb), this.fsb);
          ctx.moveTo(this.fsa[0], this.fsa[1]); ctx.lineTo(this.fsb[0], this.fsb[1]);
        }
        ctx.strokeStyle = `rgba(99,139,255,${0.075 * (1 - band / 6)})`;
        ctx.stroke();
      }

      /* rings: segments grouped into depth buckets → 4 strokes per ring */
      for (const rg of this.rings) {
        for (let i = 0; i < rg.base.length; i++) { rotate(rg.base[i], ax, ay, rg.rot[i]); this.proj(rg.rot[i], rg.scr[i]); }
        for (let bk = 0; bk < BUCKETS; bk++) {
          ctx.beginPath();
          for (let i = 1; i < rg.scr.length; i++) {
            const depth = 1 - (rg.rot[i][2] + 3) / 6;
            if (Math.min(BUCKETS - 1, Math.max(0, Math.floor(depth * BUCKETS))) !== bk) continue;
            ctx.moveTo(rg.scr[i - 1][0], rg.scr[i - 1][1]); ctx.lineTo(rg.scr[i][0], rg.scr[i][1]);
          }
          const d = (bk + .5) / BUCKETS;
          ctx.strokeStyle = `rgba(${rg.color},${0.08 + d * 0.32})`;
          ctx.lineWidth = 0.6 + d * 0.7;
          ctx.stroke();
        }
      }
      if (this.ticks.length) {
        ctx.beginPath();
        for (const tk of this.ticks) {
          this.proj(rotate(tk.a, ax, ay, tk.ra), tk.sa); this.proj(rotate(tk.b, ax, ay, tk.rb), tk.sb);
          ctx.moveTo(tk.sa[0], tk.sa[1]); ctx.lineTo(tk.sb[0], tk.sb[1]);
        }
        ctx.strokeStyle = 'rgba(245,247,250,0.1)'; ctx.lineWidth = 1; ctx.stroke();
      }

      /* service nodes follow their rings */
      for (const n of this.nodes) {
        const rg = this.rings[n.ring];
        n.a += dt * rg.speed;
        n.local[0] = Math.cos(n.a) * rg.r; n.local[1] = 0; n.local[2] = Math.sin(n.a) * rg.r;
        rotate(n.local, rg.tx, rg.tz, n.p); rotate(n.p, ax, ay, n.p);
        this.proj(n.p, n.s);
      }

      /* cores */
      for (let i = 0; i < 12; i++) {
        rotate(this.outer.verts[i], ax, ay, this.ov[i]); this.proj(this.ov[i], this.os[i]);
        rotate(this.inner.verts[i], -ax * 1.4 + t * 0.2, -ay * 1.6, this.iv[i]); this.proj(this.iv[i], this.is[i]);
      }

      /* links: two batched paths */
      for (const type of ['spoke', 'chord']) {
        ctx.beginPath();
        for (const l of this.links) {
          if (l.type !== type) continue;
          const A = this.nodes[l.a].s, B = type === 'spoke' ? this.os[l.v] : this.nodes[l.b].s;
          ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]);
        }
        ctx.strokeStyle = type === 'spoke' ? 'rgba(169,155,255,0.13)' : 'rgba(169,155,255,0.06)';
        ctx.lineWidth = 1; ctx.stroke();
      }

      /* particles: batched by colour and depth bucket */
      for (const pt of this.particles) {
        pt.a += dt * pt.sp * 0.25;
        const c = Math.cos(pt.a), s = Math.sin(pt.a);
        pt.w[0] = pt.p[0] * c - pt.p[2] * s; pt.w[1] = pt.p[1]; pt.w[2] = pt.p[0] * s + pt.p[2] * c;
        rotate(pt.w, ax, ay, pt.r); this.proj(pt.r, pt.sc);
      }
      for (let bk = 0; bk < 3; bk++) for (let cyan = 0; cyan < 2; cyan++) {
        ctx.beginPath();
        for (const pt of this.particles) {
          if ((pt.s > .8 ? 1 : 0) !== cyan) continue;
          const depth = 1 - (pt.r[2] + 3.5) / 7;
          if (Math.min(2, Math.max(0, Math.floor(depth * 3))) !== bk) continue;
          const r = (0.6 + depth * 1.3) * pt.sc[2];
          ctx.moveTo(pt.sc[0] + r, pt.sc[1]); ctx.arc(pt.sc[0], pt.sc[1], r, 0, TAU);
        }
        ctx.fillStyle = `rgba(${cyan ? '84,230,215' : '220,228,255'},${0.14 + (bk + .5) / 3 * 0.45})`;
        ctx.fill();
      }

      /* inner core */
      ctx.beginPath();
      for (const [i, j] of this.inner.edges) { ctx.moveTo(this.is[i][0], this.is[i][1]); ctx.lineTo(this.is[j][0], this.is[j][1]); }
      ctx.strokeStyle = 'rgba(84,230,215,0.42)'; ctx.lineWidth = 1; ctx.stroke();

      /* outer core, 3 depth buckets */
      for (let bk = 0; bk < 3; bk++) {
        ctx.beginPath();
        for (const [i, j] of this.outer.edges) {
          const depth = 1 - ((this.ov[i][2] + this.ov[j][2]) / 2 + 1) / 2;
          if (Math.min(2, Math.max(0, Math.floor(depth * 3))) !== bk) continue;
          ctx.moveTo(this.os[i][0], this.os[i][1]); ctx.lineTo(this.os[j][0], this.os[j][1]);
        }
        const d = (bk + .5) / 3;
        ctx.strokeStyle = `rgba(245,247,250,${0.12 + d * 0.62})`; ctx.lineWidth = 0.8 + d * 0.9; ctx.stroke();
      }
      ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const sv = this.os[i], depth = 1 - (this.ov[i][2] + 1) / 2, r = (1.4 + depth * 1.6) * sv[2];
        ctx.moveTo(sv[0] + r, sv[1]); ctx.arc(sv[0], sv[1], r, 0, TAU);
      }
      ctx.fillStyle = 'rgba(245,247,250,0.85)'; ctx.fill();

      const pulse = 0.5 + 0.5 * Math.sin(t * 1.6);
      const cg = ctx.createRadialGradient(this.cx, this.cy, 0, this.cx, this.cy, this.S * 0.7);
      cg.addColorStop(0, `rgba(140,170,255,${0.22 + pulse * 0.12})`); cg.addColorStop(1, 'rgba(99,139,255,0)');
      ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(this.cx, this.cy, this.S * 0.7, 0, TAU); ctx.fill();

      /* service node markers + labels */
      ctx.font = '500 10.5px "JetBrains Mono", ui-monospace, monospace';
      ctx.lineWidth = 1.2;
      for (const n of this.nodes) {
        const depth = 1 - (n.p[2] + 3) / 6, sz = (4 + depth * 3) * n.s[2], x = n.s[0], y = n.s[1];
        ctx.beginPath(); ctx.moveTo(x, y - sz * 1.4); ctx.lineTo(x + sz * 1.4, y); ctx.lineTo(x, y + sz * 1.4); ctx.lineTo(x - sz * 1.4, y); ctx.closePath();
        ctx.fillStyle = '#0D1017'; ctx.fill();
        ctx.strokeStyle = `rgba(169,155,255,${0.35 + depth * 0.65})`; ctx.stroke();
        if (depth > 0.42 && !this.small) {
          ctx.fillStyle = `rgba(156,163,175,${(depth - 0.42) * 1.6})`;
          ctx.fillText(n.label, x + sz + 8, y + 3.5);
        }
      }

      /* data packets: short trail + soft halo (no shadowBlur) */
      for (let i = 0; i < this.packets.length; i++) {
        const pk = this.packets[i];
        pk.t += dt * pk.speed;
        if (pk.t < 0) continue;
        if (pk.t >= 1) { this.packets[i] = this.newPacket(Math.random() * 0.6); continue; }
        const l = pk.link, A = this.nodes[l.a].s, B = l.type === 'spoke' ? this.os[l.v] : this.nodes[l.b].s;
        const u = pk.dir > 0 ? pk.t : 1 - pk.t, e = u * u * (3 - 2 * u);
        const x = A[0] + (B[0] - A[0]) * e, y = A[1] + (B[1] - A[1]) * e;
        pk.tx.copyWithin(0, 2); pk.tx[14] = x; pk.tx[15] = y; pk.n = Math.min(8, pk.n + 1);
        const col = l.type === 'spoke' ? '99,139,255' : '84,230,215';
        if (pk.n > 1) {
          ctx.beginPath(); ctx.moveTo(pk.tx[16 - pk.n * 2], pk.tx[17 - pk.n * 2]);
          for (let k = pk.n - 1; k >= 1; k--) ctx.lineTo(pk.tx[16 - k * 2], pk.tx[17 - k * 2]);
          ctx.strokeStyle = `rgba(${col},0.35)`; ctx.lineWidth = 1.5; ctx.stroke();
        }
        ctx.fillStyle = `rgba(${col},0.22)`; ctx.beginPath(); ctx.arc(x, y, 6, 0, TAU); ctx.fill();
        ctx.fillStyle = `rgb(${col})`; ctx.beginPath(); ctx.arc(x, y, 2.2, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    destroy() { this.loop.destroy(); this.ro.disconnect(); window.removeEventListener('pointermove', this.onMove); }
  }

  /* ======================================================================
     NETWORK FIELD — Distributed Systems card
     ====================================================================== */
  class NetworkField {
    constructor(canvas) {
      this.canvas = canvas; this.ctx = canvas.getContext('2d');
      this.pointer = { x: -999, y: -999 };
      this.ro = new ResizeObserver(() => this.layout());
      this.ro.observe(canvas);
      this.onMove = e => { const r = canvas.getBoundingClientRect(); this.pointer.x = e.clientX - r.left; this.pointer.y = e.clientY - r.top; };
      this.onLeave = () => { this.pointer.x = this.pointer.y = -999; };
      const card = canvas.closest('.card') || canvas;
      card.addEventListener('pointermove', this.onMove, { passive: true });
      card.addEventListener('pointerleave', this.onLeave);
      this.layout();
      this.pulses = []; this.spawn = 0;
      this.loop = new Loop(canvas, (t, dt) => this.draw(t, dt), { fps: 60 });
    }
    layout() {
      this.size = fit(this.canvas, this.ctx);
      const { w, h } = this.size;
      const cols = w < 360 ? 4 : 5, rows = 3;
      this.nodes = [];
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const hx = (c + 0.5 + (r % 2 ? 0.25 : -0.15)) / cols * w + (Math.sin(r * 7 + c * 3) * 10);
        const hy = (r + 0.5) / rows * h + Math.cos(c * 5 + r) * 10;
        this.nodes.push({ hx, hy, x: hx, y: hy, vx: 0, vy: 0, kind: (r * cols + c) % 4 === 0 ? 'svc' : 'go', flash: 0 });
      }
      this.edges = [];
      this.nodes.forEach((n, i) => {
        const near = this.nodes.map((m, j) => ({ j, d: Math.hypot(m.hx - n.hx, m.hy - n.hy) })).filter(o => o.j !== i).sort((a, b) => a.d - b.d).slice(0, 3);
        near.forEach(o => { if (!this.edges.some(e => (e[0] === o.j && e[1] === i) || (e[0] === i && e[1] === o.j))) this.edges.push([i, o.j]); });
      });
    }
    draw(t, dt) {
      const ctx = this.ctx, { w, h } = this.size;
      ctx.clearRect(0, 0, w, h);
      const P = this.pointer;
      this.nodes.forEach((n, i) => {
        const dx = n.x - P.x, dy = n.y - P.y, d = Math.hypot(dx, dy);
        if (d < 110 && d > 0.01) { const f = (1 - d / 110) * 900; n.vx += dx / d * f * dt; n.vy += dy / d * f * dt; }
        n.vx += (n.hx + Math.sin(t * .8 + i) * 4 - n.x) * 6 * dt;
        n.vy += (n.hy + Math.cos(t * .7 + i * 1.3) * 4 - n.y) * 6 * dt;
        n.vx *= 0.9; n.vy *= 0.9;
        n.x += n.vx * dt * 10; n.y += n.vy * dt * 10;
        n.flash = Math.max(0, n.flash - dt * 1.8);
      });
      ctx.lineWidth = 1;
      this.edges.forEach(([a, b]) => {
        const A = this.nodes[a], B = this.nodes[b];
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
      });
      this.spawn -= dt;
      if (this.spawn <= 0 && this.pulses.length < 10) {
        const e = this.edges[Math.floor(Math.random() * this.edges.length)];
        this.pulses.push({ e, t: 0, dir: Math.random() < .5, sp: 0.9 + Math.random() * 0.8 });
        this.spawn = 0.18;
      }
      this.pulses = this.pulses.filter(p => {
        p.t += dt * p.sp;
        const A = this.nodes[p.dir ? p.e[0] : p.e[1]], B = this.nodes[p.dir ? p.e[1] : p.e[0]];
        if (p.t >= 1) { B.flash = 1; return false; }
        const x = A.x + (B.x - A.x) * p.t, y = A.y + (B.y - A.y) * p.t;
        const grad = ctx.createLinearGradient(A.x, A.y, x, y);
        grad.addColorStop(Math.max(0, 1 - .35 / Math.max(p.t, .01)), 'rgba(99,139,255,0)');
        grad.addColorStop(1, 'rgba(99,139,255,.75)');
        ctx.strokeStyle = grad; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(x, y); ctx.stroke();
        ctx.fillStyle = '#9db5ff';
        ctx.beginPath(); ctx.arc(x, y, 2, 0, TAU); ctx.fill();
        return true;
      });
      this.nodes.forEach(n => {
        const f = n.flash;
        if (n.kind === 'svc') {
          const s = 7;
          ctx.fillStyle = `rgba(20,24,33,1)`;
          ctx.strokeStyle = `rgba(${f > 0 ? '84,230,215' : '169,155,255'},${0.45 + f * 0.55})`;
          ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.roundRect ? ctx.roundRect(n.x - s, n.y - s, s * 2, s * 2, 3) : ctx.rect(n.x - s, n.y - s, s * 2, s * 2);
          ctx.fill(); ctx.stroke();
        } else {
          ctx.fillStyle = `rgba(${f > 0.05 ? '84,230,215' : '245,247,250'},${0.35 + f * 0.65})`;
          ctx.beginPath(); ctx.arc(n.x, n.y, 2.6 + f * 2, 0, TAU); ctx.fill();
        }
        if (f > 0) {
          ctx.strokeStyle = `rgba(84,230,215,${f * 0.4})`;
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(n.x, n.y, 6 + (1 - f) * 14, 0, TAU); ctx.stroke();
        }
      });
    }
  }

  /* ======================================================================
     AMBIENT FIELD — contact section
     ====================================================================== */
  class AmbientField {
    constructor(canvas) {
      this.canvas = canvas; this.ctx = canvas.getContext('2d');
      this.ro = new ResizeObserver(() => this.layout());
      this.ro.observe(canvas);
      this.layout();
      this.loop = new Loop(canvas, (t, dt) => this.draw(t, dt), { fps: isSmall() ? 30 : 60 });
    }
    layout() {
      this.size = fit(this.canvas, this.ctx);
      const { w, h } = this.size;
      const n = Math.round(Math.min(isSmall() ? 34 : 80, w * h / 16000));
      this.pts = Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - .5) * 6, vy: -(Math.random() * 8 + 3), r: Math.random() * 1.4 + .4, c: Math.random() }));
    }
    draw(t, dt) {
      const ctx = this.ctx, { w, h } = this.size;
      ctx.clearRect(0, 0, w, h);
      const pts = this.pts;
      for (const p of pts) {
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.y < -10) { p.y = h + 10; p.x = Math.random() * w; }
        if (p.x < -10) p.x = w + 10; else if (p.x > w + 10) p.x = -10;
      }
      ctx.lineWidth = 1;
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
        const a = pts[i], b = pts[j], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < 120) {
          ctx.strokeStyle = `rgba(169,155,255,${(1 - d / 120) * 0.10})`;
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        }
      }
      for (const p of pts) {
        const fadeEdge = Math.min(1, p.y / (h * 0.25), (h - p.y) / (h * 0.15) + 0.2);
        ctx.fillStyle = p.c > .85 ? `rgba(84,230,215,${0.6 * fadeEdge})` : `rgba(220,228,255,${0.35 * fadeEdge})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill();
      }
    }
  }

  window.PPCanvas = { HeroSculpture, NetworkField, AmbientField, Loop };
})();
