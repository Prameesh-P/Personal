# Prameesh P. — Portfolio

Personal portfolio of **Prameesh P.**, Software Engineer (Golang · Microservices · Agentic AI · DevOps).

A static, cinematic single-page site with the visual identity **Intelligent Engineering**. It's built with plain HTML, CSS and JavaScript, with no framework and no build step, and is ready for GitHub Pages.

**Live:** https://prameesh-p.github.io/Personal/

---

## Highlights

- **Intro sequence:** an SVG stroke-drawn PP monogram and architectural lines, then a vertical mask wipe into the hero (≈1.3 s). It's pure CSS, so it starts on the first paint and never waits for a script or CDN, and it plays once per browser session (`sessionStorage`). On later visits the headline starts revealing after 50 ms.
- **Hero sculpture:** a hand-built Canvas 2D "computational core" with counter-rotating icosahedra, orbit rings, service nodes, packets and particles. It responds to the mouse and to scroll. A static SVG version is used without JavaScript and with reduced motion.
- **Interactive engineering visuals:**
  - Bento cards: request/response lanes, a live node network that reacts to the pointer, cache → index → database lookups, an agent loop, and a CI/CD pipeline.
  - Project diagrams rendered from data, with separate desktop and phone layouts.
  - VideoStream demo: drag the playhead and watch the HTTP `Range` / `206 Partial Content` exchange.
  - **System playground:** a browser-only distributed-system simulation. Pick a route, send a request, watch it hop through the gateway, auth, services, Redis, Elasticsearch, PostgreSQL or the AI agent, read the event log, and click any node to see its role.
- **Motion:** GSAP + ScrollTrigger, synced with Lenis smooth scrolling, plus a custom cursor, magnetic buttons and pointer-following light.
- **Resilient:** everything is readable with JavaScript off, with the CDNs blocked, or with `prefers-reduced-motion`.
- **Accessible:** semantic landmarks, skip link, keyboard-operable menu (focus trap + Esc), native `<dialog>` modals, labelled SVG controls, visible focus states.
- **Performance:**
  - The site's own scripts run as soon as the HTML is parsed. GSAP and Lenis load in parallel (`async`) and are layered on when they arrive.
  - Fonts don't block the first paint, and only the weights in use are loaded.
  - The hero canvas has a pixel budget, batched draw calls and no per-frame allocations.
  - The cursor light moves with a GPU transform.
  - No CSS filters sit on moving SVG elements.
  - Every animation loop pauses off-screen and in background tabs, with lighter particle counts on phones.

## Project structure

```text
.
├── index.html              # all page content (static, SEO-friendly)
├── 404.html                # self-contained "route not found" page
├── favicon.svg
├── robots.txt / sitemap.xml
├── .nojekyll               # tells GitHub Pages to serve files as-is
├── css/
│   ├── style.css           # design tokens, components, sections
│   ├── animations.css      # keyframes, intro loader, failsafes, reduced motion
│   └── responsive.css      # tablet / phone compositions
├── js/
│   ├── config.js           # profile links + PROJECTS (edit this to add work)
│   ├── main.js             # nav, menu, cursor, modal, copy-email, boot
│   ├── animations.js       # GSAP / ScrollTrigger choreography
│   ├── particles.js        # hero sculpture, network card, contact particles
│   └── architecture.js     # diagram renderer, bento visuals, playground
└── assets/
    ├── images/og-image.png # 1200×630 social preview
    ├── icons/              # (icons are inlined as an SVG sprite in index.html)
    ├── projects/           # optional project imagery
    └── resume/Prameesh-P.pdf
```

## Run locally

No install is needed. Serve the folder with any static server, for example:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

(Opening `index.html` directly also works. A local server is closer to how GitHub Pages behaves.)

## Deploy to GitHub Pages

1. Create a repository (for example `Personal`, which matches the current live URL) or reuse the existing one.
2. Put the **contents** of this folder at the repository root, so `index.html` sits at the top level.
3. Commit and push:
   ```bash
   git init
   git add .
   git commit -m "Portfolio"
   git branch -M main
   git remote add origin https://github.com/Prameesh-P/Personal.git
   git push -u origin main
   ```
4. On GitHub, open **Settings → Pages**, set **Source** to *Deploy from a branch*, choose **main** and **/ (root)**, then save.
5. After a minute the site is live at `https://prameesh-p.github.io/Personal/`.

All asset paths are relative, so the same files work at a project URL (`username.github.io/repo/`), at a user site (`username.github.io`) or on a custom domain.

**If the URL changes** (new repository name or a custom domain), update these absolute URLs:

- `index.html`: `<link rel="canonical">`, `og:url`, `og:image`, `twitter:image` and the `"url"` in the JSON-LD block
- `robots.txt` and `sitemap.xml`

For a custom domain, add a `CNAME` file containing the domain and configure DNS as described in GitHub's Pages documentation.

## Editing content

| What | Where |
| --- | --- |
| Email, GitHub, LinkedIn | `js/config.js` (`PROFILE`) **and** the matching links in `index.html` (kept static so they work without JS and for SEO) |
| Résumé | replace `assets/resume/Prameesh-P.pdf` (keep the file name) |
| Experience, expertise, philosophy, education | `index.html` |
| Projects | `js/config.js` → `PROJECTS` |
| Colours, type, spacing | CSS custom properties at the top of `css/style.css` |
| Portrait (optional) | set `PROFILE.portrait` in `js/config.js`; use a real photo only |

### Adding a project

Copy one of the objects in `PROJECTS` (`js/config.js`) and edit it. For an architecture visual, give it a `diagram`:

```js
diagram: {
  desktop: { w: 640, h: 390, node: [124, 52] },   // canvas size + default node size
  mobile:  { w: 340, h: 350, node: [104, 50] },
  nodes: [
    { id: 'client', label: 'Client', sub: 'REST', d: [6, 170], m: [118, 4] },  // d / m = top-left x, y
    { id: 'api',    label: 'API',    sub: 'Go',   d: [200, 170], m: [118, 100], kind: 'core' }
  ],
  edges: [ { a: 'client', b: 'api' } ],           // optional: d / m = 'h' | 'v' | 'skip'
  routes: [ ['client', 'api', 'client'] ]         // ambient packet loops
}
```

`kind` can be `core`, `store` or `ext` (dashed external service). The project renders in the alternating editorial layout, with its own details modal and GitHub button.

## Technology

HTML5 · CSS3 · Vanilla JS (ES2017+) · [GSAP 3 + ScrollTrigger](https://gsap.com) for scroll choreography · [Lenis](https://github.com/darkroomengineering/lenis) (both from jsDelivr) · Canvas 2D · SVG/SMIL · Google Fonts (Space Grotesk, Inter, JetBrains Mono).

Brand icons come from [Simple Icons](https://simpleicons.org) (CC0); trademarks belong to their owners. UI icons come from [Lucide](https://lucide.dev) (ISC).

## Quality checklist

Tested in Chromium at 1920, 1440, 1280, 1024, 768, 390 and 360 px wide:

- no console errors and no horizontal overflow at any width
- with the CDNs blocked, the loader clears and all content renders
- with reduced motion: no intro, static hero artwork, no cursor effects or marquee motion
- keyboard: skip link, menu focus trap and Esc, modal Esc with focus returned to the opener, playground nodes reachable by Tab

Lighthouse targets are Performance 90+, Accessibility 95+, Best Practices 95+ and SEO 95+. Run Lighthouse on the deployed URL to confirm the scores.

---

Designed with intention. Engineered with precision.
