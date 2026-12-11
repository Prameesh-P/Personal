/* ==========================================================================
   Site configuration
   --------------------------------------------------------------------------
   Profile links live here and in index.html (static links for no-JS & SEO).
   Projects are rendered entirely from PROJECTS below. To add a project, copy
   one of the objects, change the text and either:
     - give it a `diagram` (nodes + edges, see Shoprix) for an architecture
       visual, or
     - set `visual: 'videostream'` style keys for one of the custom demos.
   ========================================================================== */
(function () {
  'use strict';

  const PROFILE = {
    name: 'Prameesh P.',
    title: 'Software Engineer',
    email: 'prameeshpayyanur@gmail.com',
    github: 'https://github.com/Prameesh-P',
    linkedin: 'https://www.linkedin.com/in/prameesh-p/',
    resume: 'assets/resume/Prameesh-P.pdf',
    // Optional: path to a real portrait (e.g. 'assets/images/portrait.webp').
    // Leave empty and no portrait is shown. Never use a generated face.
    portrait: ''
  };

  const PROJECTS = [
    {
      id: 'shoprix',
      name: 'Shoprix',
      kicker: 'E-commerce Microservices Platform',
      description: 'A modular e-commerce backend built using Golang and gRPC, featuring authentication, OTP verification, payment integration and scalable service architecture.',
      tech: ['Golang', 'gRPC', 'PostgreSQL', 'Redis', 'Docker', 'Kubernetes', 'Twilio', 'Razorpay', 'Swagger'],
      repo: 'https://github.com/Prameesh-P/SHOPRIX',
      frameLabel: 'architecture · shoprix',
      frameMeta: 'animated diagram',
      details: {
        overview: 'Shoprix splits an e-commerce backend into focused Go services that talk to each other over gRPC. Authentication, commerce logic and third-party integrations each live behind their own boundary, so they can be scaled and deployed independently.',
        highlights: [
          'Modular service architecture written in Go, with gRPC for inter-service communication.',
          'Authentication with OTP verification delivered through Twilio.',
          'Payment integration through Razorpay.',
          'PostgreSQL for persistent data and Redis for caching.',
          'API documentation with Swagger.',
          'Containerized with Docker and deployed through CI/CD, with Kubernetes in the stack.'
        ],
        flow: ['Client', 'API Gateway', 'Authentication', 'Commerce Services', 'PostgreSQL + Redis'],
        note: 'The diagram is a conceptual view of the architecture, not a capture of a running system.'
      },
      // Diagram: coordinates are the top-left corner of each node for the
      // desktop (d) and mobile (m) layouts. Optional w overrides node width.
      diagram: {
        desktop: { w: 640, h: 390, node: [124, 52] },
        mobile: { w: 340, h: 350, node: [104, 50] },
        nodes: [
          { id: 'client', label: 'Client', sub: 'REST · JSON', d: [6, 170], m: [118, 4] },
          { id: 'gateway', label: 'API Gateway', mlabel: 'Gateway', sub: 'routing · swagger', msub: 'swagger', kind: 'core', d: [168, 170], m: [118, 96] },
          { id: 'auth', label: 'Authentication', mlabel: 'Auth', sub: 'gRPC · OTP', d: [330, 64], m: [4, 196] },
          { id: 'commerce', label: 'Commerce', sub: 'gRPC services', msub: 'services', d: [330, 276], m: [232, 196] },
          { id: 'twilio', label: 'Twilio', sub: 'SMS OTP', kind: 'ext', d: [510, 14], m: [4, 296] },
          { id: 'postgres', label: 'PostgreSQL', sub: 'persistence', msub: 'data', kind: 'store', d: [510, 132], m: [118, 296] },
          { id: 'redis', label: 'Redis', sub: 'cache', kind: 'store', d: [510, 222], m: [118, 196] },
          { id: 'razorpay', label: 'Razorpay', sub: 'payments', kind: 'ext', d: [510, 326], m: [232, 296] }
        ],
        // d / m: force an edge to leave horizontally ('h') or vertically ('v'),
        // or hide it ('skip') in that layout.
        edges: [
          { a: 'client', b: 'gateway' },
          { a: 'gateway', b: 'auth', d: 'h' },
          { a: 'gateway', b: 'commerce', d: 'h' },
          { a: 'auth', b: 'twilio', kind: 'ext' },
          { a: 'auth', b: 'postgres' },
          { a: 'commerce', b: 'postgres', d: 'h' },
          { a: 'commerce', b: 'redis' },
          { a: 'commerce', b: 'razorpay', kind: 'ext' }
        ],
        // ambient request loops the diagram plays while it is on screen
        routes: [
          ['client', 'gateway', 'auth', 'twilio', 'auth', 'gateway', 'client'],
          ['client', 'gateway', 'commerce', 'redis', 'commerce', 'gateway', 'client'],
          ['client', 'gateway', 'commerce', 'razorpay', 'commerce', 'postgres', 'commerce', 'gateway', 'client']
        ]
      }
    },
    {
      id: 'videostream',
      name: 'VideoStream',
      kicker: 'Chunked Video Streaming API',
      description: 'A lightweight Golang video streaming server using HTTP Range headers to enable efficient chunk-based video playback.',
      tech: ['Golang', 'net/http', 'HTTP Range Requests'],
      repo: 'https://github.com/Prameesh-P/Video_streaming',
      frameLabel: 'range requests · videostream',
      frameMeta: 'interactive',
      visual: 'videostream',
      details: {
        overview: 'Instead of sending a whole video file at once, the server answers HTTP Range requests with just the bytes the player asks for. Playback starts quickly, seeking jumps straight to the right part of the file, and no more data is transferred than the viewer needs.',
        highlights: [
          'Reads the Range header and serves only the requested byte window.',
          'Answers with 206 Partial Content and a Content-Range header, so standard players can seek.',
          'Built on Go\'s standard net/http package.',
          'Lightweight by design, aimed at efficient chunk-based playback.'
        ],
        exchange: 'GET /video HTTP/1.1\nRange: bytes=1048576-2097151\n\nHTTP/1.1 206 Partial Content\nContent-Range: bytes 1048576-2097151/67108864\nContent-Type: video/mp4',
        note: 'The demo on this page is a conceptual simulation of the request pattern; the byte sizes are illustrative.'
      }
    }
  ];

  window.PP_CONFIG = { profile: PROFILE, projects: PROJECTS };
})();
