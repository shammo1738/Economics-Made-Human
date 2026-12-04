// Builds one static, search-friendly page per lesson at /lessons/<id>/index.html,
// plus sitemap.xml, from lessons.js (the single source of truth).
// Run after editing lessons:  node scripts/build-lessons.mjs
// No build step on Netlify: the generated files are committed.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://economicsmadehuman.netlify.app';
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

// Load the lesson data exactly as the browser does.
const ctx = { window: {} };
vm.runInNewContext(read('lessons.js'), ctx);
const lessons = ctx.window.ECON_LESSONS;
if (!Array.isArray(lessons) || !lessons.length) throw new Error('No lessons found in lessons.js');

// Reuse the site's own lesson illustrations: pull illustration() out of app.js.
const appSrc = read('app.js');
const start = appSrc.indexOf('function illustration(type){');
const end = appSrc.indexOf('\n  function renderPath', start);
if (start < 0 || end < 0) throw new Error('illustration() not found in app.js');
const illustration = vm.runInNewContext(`(${appSrc.slice(start, end).trim()})`);

const strip = s => String(s).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const attr = s => strip(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const pad = n => String(n).padStart(2, '0');
const url = l => `${SITE}/lessons/${l.id}/`;

const indexHtml = read('index.html');
const verification = (indexHtml.match(/<meta name="google-site-verification"[^>]*>/) || [''])[0];
const legal = (indexHtml.match(/<p class="legal-note[\s\S]*?<\/p>/) || [''])[0];

function page(l, i) {
  const prev = lessons[i - 1], next = lessons[i + 1];
  const title = `${l.short}: ${strip(l.title)} · Economics, made human`;
  const desc = `${strip(l.description)} ${strip(l.hook)} A free ${l.time}-minute lesson in plain English, with an everyday example and a quick check.`;
  const jsonld = {
    '@context': 'https://schema.org', '@type': 'LearningResource',
    name: `${l.short}: ${strip(l.title)}`, description: desc, url: url(l), inLanguage: 'en',
    learningResourceType: 'Lesson', educationalLevel: 'Beginner', isAccessibleForFree: true,
    timeRequired: `PT${l.time}M`, teaches: l.short, about: l.short,
    isPartOf: { '@type': 'Course', name: 'Economics, made human', url: `${SITE}/` },
    position: i + 1
  };
  const sections = [
    ['the-idea', 'The idea', `<h2>${l.short}, in plain English.</h2><p class="lesson-hook">${l.hook}</p><p class="lesson-prose">${l.idea}</p><div class="lesson-art ${l.color}">${illustration(l.art)}</div><div class="takeaway"><span>THE ONE THING TO REMEMBER</span><p>${l.takeaway}</p></div>`],
    ['break-it-down', 'Break it down', `<h2>Let’s break it down.</h2><p class="example-intro">${l.example}</p><ol class="worked-steps">${l.steps.map(s => `<li><h3>${s[0]}</h3><p>${s[1]}</p></li>`).join('')}</ol><p class="pitfall"><strong>A useful distinction.</strong> ${l.pitfall}</p>`],
    ['try-it', 'Try it yourself', `<h2>Your turn to make it click.</h2><p class="lesson-prose">${l.practice.prompt}</p><details class="static-reveal"><summary>Show the answer</summary><p><strong>${l.practice.answer} ${l.practice.unit}.</strong> ${l.practice.explanation}</p></details>`],
    ['make-it-stick', 'Make it stick', `<h2>One last lightbulb moment.</h2><p class="lesson-prose">${l.quiz.question}</p><ol class="static-options" type="A">${l.quiz.answers.map(a => `<li>${a}</li>`).join('')}</ol><details class="static-reveal"><summary>Show the answer</summary><p><strong>${String.fromCharCode(65 + l.quiz.correct)}. ${l.quiz.answers[l.quiz.correct]}</strong> ${l.quiz.explain}</p></details>`]
  ];
  const cta = `<a class="button button-dark" href="/#lesson/${l.id}/0">Do the interactive lesson <span aria-hidden="true">↗</span></a>`;

  return shell({
    canonical: url(l), title, desc, ogTitle: `${l.short}: ${strip(l.title)}`, ogDesc: l.description, ogType: 'article', jsonld,
    main: `    <article class="reader">
      <div class="reader-top"><a href="/lessons/">← All lessons</a><span>${pad(i + 1)} / ${lessons.length} &nbsp;·&nbsp; ${l.category}</span></div>
      <div class="reader-layout">
        <aside class="reader-sidebar" aria-label="On this page">
          <div class="eyebrow">${l.category}</div>
          <p class="sidebar-title">${l.short}</p>
          <p class="reader-side-meta">${l.time} minute lesson · 4 small steps</p>
          <div class="reader-steps">${sections.map((s, n) => `<a class="reader-step" href="#${s[0]}"><span>${n + 1}</span>${s[1]}</a>`).join('')}</div>
          <div class="sidebar-cta"><a class="button button-dark" href="/#lesson/${l.id}/0">Interactive lesson <span aria-hidden="true">↗</span></a><small>Saves your progress and checks your answers.</small></div>
        </aside>
        <div class="reader-content">
          <div class="step-overline">LESSON ${pad(i + 1)} · ${l.short.toUpperCase()}</div>
          <h1>${l.title}</h1>
          <p class="static-intro">${l.description} A ${l.time}‑minute lesson in four small steps.</p>
          ${sections.map((s, n) => `<section class="static-step" id="${s[0]}" aria-labelledby="${s[0]}-h"><div class="step-overline">STEP ${n + 1} OF 4 · ${s[1].toUpperCase()}</div>${s[2].replace('<h2>', `<h2 id="${s[0]}-h">`)}</section>`).join('\n          ')}
          <div class="static-cta"><p><strong>Want it to stick?</strong> The interactive version checks your answers, gives hints and saves your progress.</p>${cta}</div>
          <nav class="reader-bottom" aria-label="More lessons">${prev ? `<a class="text-link" href="/lessons/${prev.id}/">← ${prev.short}</a>` : '<a class="text-link" href="/lessons/">← All lessons</a>'}${next ? `<a class="text-link" href="/lessons/${next.id}/">Next: ${next.short} →</a>` : '<a class="text-link" href="/lessons/">All lessons ↗</a>'}</nav>
        </div>
      </div>
    </article>`
  });
}

// The /lessons/ page: every lesson, grouped by unit, in the home page's learning-path style.
function indexPage() {
  const units = [...new Set(lessons.map(l => l.category))];
  const jsonld = {
    '@context': 'https://schema.org', '@type': 'ItemList', name: 'All lessons · Economics, made human',
    itemListElement: lessons.map((l, i) => ({ '@type': 'ListItem', position: i + 1, url: url(l), name: l.short }))
  };
  return shell({
    canonical: `${SITE}/lessons/`, title: 'All 12 lessons · Economics, made human',
    desc: `Free, plain-English economics lessons: ${lessons.map(l => l.short).join(', ')}. Each takes 5 to 8 minutes.`,
    ogTitle: 'All 12 lessons · Economics, made human', ogDesc: 'Big ideas. Plain English. Twelve small lessons, 5 to 8 minutes each.', ogType: 'website', jsonld,
    main: `    <section class="lessons-section container all-lessons" aria-labelledby="all-lessons-heading">
      <div class="section-heading"><div><div class="eyebrow">ALL LESSONS</div><h1 id="all-lessons-heading">Small lessons.<br> Big lightbulb moments.</h1></div><p>${lessons.length} lessons in ${units.length} units, each 5 to 8 minutes. Read any one here, or <a class="inline-link" href="/#lessons">do them interactively</a> to check your answers and save your progress.</p></div>
      <div class="lesson-path">${units.map((u, ui) => {
        const list = lessons.filter(l => l.category === u);
        return `<section class="unit" aria-labelledby="unit-${ui}"><div class="unit-head"><span class="unit-label">UNIT ${ui + 1}</span><h3 id="unit-${ui}">${u}</h3><span class="unit-count">${list.length} lessons</span></div><ol class="path-list">${list.map(l => `<li class="path-item"><a href="/lessons/${l.id}/"><span class="path-marker" aria-hidden="true">${pad(lessons.indexOf(l) + 1)}</span><span class="path-thumb ${l.color}" aria-hidden="true">${illustration(l.art)}</span><span class="path-text"><strong>${l.title}</strong><small>${l.description}</small></span><span class="path-meta">◷ ${l.time} min</span><span class="path-status">Read <span aria-hidden="true">→</span></span></a></li>`).join('')}</ol></section>`;
      }).join('')}</div>
    </section>`
  });
}

function shell({ canonical, title, desc, ogTitle, ogDesc, ogType, jsonld, main }) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <link rel="canonical" href="${canonical}">
  ${verification}
  <!-- Google tag (Google Analytics) -->
  <script async src="https://www.googletagmanager.com/gtm.js?id=GTM-5XP245FS"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
  </script>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f7f8f2">
  <title>${attr(title)}</title>
  <meta name="description" content="${attr(desc)}">
  <meta property="og:title" content="${attr(ogTitle)}">
  <meta property="og:description" content="${attr(ogDesc)}">
  <meta property="og:type" content="${ogType}">
  <meta property="og:url" content="${canonical}">
  <meta property="og:image" content="${SITE}/assets/og-image.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" type="image/png" sizes="32x32" href="/assets/favicon.png">
  <link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
  <link rel="stylesheet" href="/styles.css">
  <script type="application/ld+json">${JSON.stringify(jsonld)}</script>
</head>
<body class="static-lesson">
  <a class="skip-link" href="#main">Skip to content</a>
  <header class="site-header">
    <div class="header-inner">
      <a href="/" class="brand" aria-label="Economics. Made human. Home"><img class="brand-logo" src="/assets/logo.png" width="293" height="112" alt=""></a>
      <nav aria-label="Main navigation"><a href="/#lessons">Lessons</a><a href="/#playground">Playground</a><a href="/#glossary">Glossary</a><a href="/#about">About</a></nav>
    </div>
  </header>
  <main id="main">
${main}
  </main>
  <footer class="site-footer container"><a class="footer-brand" href="/">Economics<span>.</span></a><p>A clearer world starts with a little curiosity.</p><a href="#main">Back to top ↑</a></footer>
  ${legal}
</body>
</html>
`;
}

let count = 0;
lessons.forEach((l, i) => {
  if (!/^[a-z-]+$/.test(l.id)) throw new Error(`Unsafe lesson id: ${l.id}`);
  const dir = path.join(root, 'lessons', l.id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), page(l, i));
  count++;
});

fs.writeFileSync(path.join(root, 'lessons', 'index.html'), indexPage());

const today = new Date().toISOString().slice(0, 10);
const urls = [`${SITE}/`, `${SITE}/lessons/`, ...lessons.map(url)];
fs.writeFileSync(path.join(root, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${u}</loc><lastmod>${today}</lastmod></url>`).join('\n')}\n</urlset>\n`);
console.log(`Built the All lessons page, ${count} lesson pages and a sitemap with ${urls.length} URLs.`);
