import crypto from 'node:crypto';
import {remediateSite} from './remediate-site.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {annotateContent} from '../cms/catalog-builder.mjs';
import {writeCMSRuntime} from '../cms/build.mjs';
import {cmsBlogList} from '../cms/render.mjs';
const cmsCatalog = [];
const cmsEditablePaths = new Set(JSON.parse(fs.readFileSync('cms/catalog.json','utf8')).map(f=>f.path));
import {renderTestimonialCarousel, renderCaptainLetter} from './testimonial-content.mjs';

const source = path.resolve(process.argv[2] ?? 'release-source');
const output = path.resolve(process.argv[3] ?? '_site');
const origin = 'https://stiltzofflorida.com';
const rescueOrigin = 'https://stiltz-florida-rescue-replica.carolina-qua-8173.chatgpt.site';
const projectPath = '/stiltz-preview/';

// Load Heather's published container on the public site only, so local layout
// checks and GitHub preview visits never pollute the production GA4 property.
const googleTagManagerSnippet = `<!-- Google Tag Manager -->
<script>
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
if (location.hostname === 'stiltzofflorida.com' || location.hostname === 'www.stiltzofflorida.com') {
  gtag('js', new Date());
  (function(d){
    var tag = d.createElement('script');
    tag.async = true;
    tag.src = 'https://www.googletagmanager.com/gtm.js?id=GTM-K5QSJ98J';
    d.head.appendChild(tag);
  })(document);
}
</script>
<!-- End Google Tag Manager -->`;

function installGoogleTagManager(html) {
  if (html.includes('GTM-K5QSJ98J')) return html;
  if (!/<head(?:\s[^>]*)?>/i.test(html)) throw new Error('Missing document head for Tag Manager');
  return html.replace(/<head(?:\s[^>]*)?>/i, (head) => head + '\n' + googleTagManagerSnippet + '\n');
}


function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[character]));
}

function newsDate(value) {
  return new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
    .format(new Date(value));
}

function loadOfficialNews() {
  const fallback = { source: 'https://www.stiltzlifts.com/stiltz-news/', fetchedAt: '', items: [] };
  const feedFile = path.resolve('assets/stiltz-news-feed.json');
  if (!fs.existsSync(feedFile)) return fallback;
  try {
    const feed = JSON.parse(fs.readFileSync(feedFile, 'utf8'));
    return Array.isArray(feed.items) ? feed : fallback;
  } catch {
    return fallback;
  }
}

function renderOfficialNews(feed) {
  const cards = feed.items.map((item) => `<a class="news-card news-card--official" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer"><div><p>Stiltz Lifts USA <span>·</span> ${escapeHtml(newsDate(item.date))}</p><h3>${escapeHtml(item.title)}</h3><span>${escapeHtml(item.excerpt)}</span></div><span class="news-card-action">Read at Stiltz <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"></path><path d="m12 5 7 7-7 7"></path></svg></span></a>`).join('');
  const updated = feed.fetchedAt ? `Last refreshed ${escapeHtml(newsDate(feed.fetchedAt))}.` : '';
  return `<main class="news-page"><section class="news-hero"><p class="eyebrow">Official Stiltz News</p><div><h1>What’s happening<br/><em>at Stiltz.</em></h1><p>Current product, planning and home-mobility news from Stiltz Lifts USA, selected for Florida homeowners.</p></div></section><section class="news-list"><div class="news-list-intro"><p class="eyebrow">Latest updates</p><h2>Direct from the Stiltz newsroom.</h2><p>This page refreshes automatically from the official Stiltz News feed. Articles open at the original source.</p></div><div class="news-feed">${cards}</div><p class="news-source-note">${updated} <a href="${escapeHtml(feed.source)}" target="_blank" rel="noopener noreferrer">View all official Stiltz News</a>.</p></section></main>`;
}

const officialNews = loadOfficialNews();

const socialPosts = JSON.parse(fs.readFileSync('assets/instagram/posts.json', 'utf8')).posts;
if (socialPosts.length !== 6) throw new Error('The native social gallery requires exactly six posts');
function renderNativeSocialGallery() {
  const cards = socialPosts.map(post => `<button type="button" class="native-social-card" data-social-post="${escapeHtml(post.id)}" aria-label="Play video: ${escapeHtml(post.title)}" aria-haspopup="dialog"><span class="native-social-preview"><img src="${escapeHtml(post.poster)}" alt="${escapeHtml(post.title)}" loading="lazy" width="540" height="960"><span class="native-social-play"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>Watch video</span></span><span class="native-social-title">${escapeHtml(post.title)}</span></button>`).join('');
  return `<div class="native-social-grid">${cards}</div><script type="application/json" data-social-posts>${JSON.stringify(socialPosts).replaceAll('<', '\\u003c')}</script>`;
}


function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    entry.isDirectory() ? walk(file, files) : files.push(file);
  }
  return files;
}

fs.rmSync(output, { recursive: true, force: true });
fs.cpSync(source, output, { recursive: true });

// Keep approved production-only photo replacements stable even though the
// source release is re-mirrored on every GitHub Pages deployment.
const approvedAssetOverrides = [
  ['assets/cms-content.css', 'cms-content.css'],
  ['assets/testimonial-carousel.css', 'testimonial-carousel.css'],
  ['assets/testimonial-carousel.js', 'testimonial-carousel.js'],
  ['assets/rescue-overrides.css', 'rescue-overrides.css'],
  ['assets/desktop-system.css', 'desktop-system.css'],
  ['assets/desktop-panels.css', 'desktop-panels.css'],
  ['assets/desktop-shell.js', 'desktop-shell.js'],
  ['assets/native-social-gallery.css', 'native-social-gallery.css'],
  ['assets/native-social-gallery.js', 'native-social-gallery.js'],
  ['assets/consultation-form.js', 'consultation-form.js'],
  ['assets/consultation-form.css', 'consultation-form.css'],
  ['assets/team/bill-bell.jpg', 'images/team/current/bill-bell.jpg'],
  ['assets/team/todd-sutton.jpg', 'images/team/current/todd-sutton.jpg'],
  ['assets/duo-alta/duo-alta-thru-car-straight.jpg', 'images/models/duo-alta/professional-02.jpg'],
  ['assets/duo-thru-car/duo-thru-car-hero-straight.jpg', 'images/models/duo-thru-car/verified-hero.jpg'],
  ['assets/duo-classic/duo-classic-hero-straight.jpg', 'images/models/duo-classic/drive-hero.jpg'],
  ['assets/trio-alta/trio-alta-feature-web.jpg', 'images/models/trio-alta/drive-hero-gray.jpg'],
  ['assets/trio-alta/trio-alta-feature-web.jpg', 'images/models/trio-alta/professional-white-01.jpg'],
  ['assets/landing/5131.jpg', 'images/installations/landing/5131.jpg'],
  ['assets/landing/5132.jpg', 'images/installations/landing/5132.jpg'],
  ['assets/landing/5133.jpg', 'images/installations/landing/5133.jpg'],
  ['assets/landing/5134.jpg', 'images/installations/landing/5134.jpg'],
  ['assets/landing/5135.jpg', 'images/installations/landing/5135.jpg'],
  ['assets/landing/5136.png', 'images/installations/landing/5136.png'],
  ['assets/landing/5137.jpg', 'images/installations/landing/5137.jpg'],
  ['assets/landing/5138.jpg', 'images/installations/landing/5138.jpg'],
  ['assets/landing/5139.jpg', 'images/installations/landing/5139.jpg'],
  ['assets/landing/5140.jpg', 'images/installations/landing/5140.jpg'],
  ['assets/landing/5141.jpg', 'images/installations/landing/5141.jpg'],
  ['assets/landing/5142.jpg', 'images/installations/landing/5142.jpg'],
  ['assets/landing/5143.jpg', 'images/installations/landing/5143.jpg'],
  ['assets/landing/5144.jpg', 'images/installations/landing/5144.jpg'],
  ['assets/landing/5145.jpg', 'images/installations/landing/5145.jpg'],
  ['assets/landing/5146.jpg', 'images/installations/landing/5146.jpg'],
  ['assets/landing/5147.jpg', 'images/installations/landing/5147.jpg'],
  ['assets/landing/5148.jpg', 'images/installations/landing/5148.jpg'],
  ['assets/landing/5149.jpg', 'images/installations/landing/5149.jpg'],
  ['assets/landing/5150.jpg', 'images/installations/landing/5150.jpg'],
  ['assets/landing/5151.jpg', 'images/installations/landing/5151.jpg'],
  ['assets/landing/5152.jpg', 'images/installations/landing/5152.jpg'],
  ['assets/landing/5153-clean.jpg', 'images/installations/landing/5153.jpg'],
  ['assets/landing/5154.jpg', 'images/installations/landing/5154.jpg'],
  ['assets/landing/5155.jpg', 'images/installations/landing/5155.jpg'],
  ['assets/landing/5156.jpg', 'images/installations/landing/5156.jpg'],
  ['assets/landing/5157.jpg', 'images/installations/landing/5157.jpg'],
  ['assets/landing/5158.jpg', 'images/installations/landing/5158.jpg'],
  ['assets/landing/5159.jpg', 'images/installations/landing/5159.jpg'],
  ['assets/build-down/5123.png', 'images/installations/build-down/5123.png'],
  ['assets/build-down/5124.png', 'images/installations/build-down/5124.png'],
  ['assets/build-down/5125.jpg', 'images/installations/build-down/5125.jpg'],
  ['assets/build-down/5126.jpg', 'images/installations/build-down/5126.jpg'],
  ['assets/build-down/5127.jpg', 'images/installations/build-down/5127.jpg'],
  ['assets/build-down/5128.jpg', 'images/installations/build-down/5128.jpg'],
  ['assets/build-down/5129.jpg', 'images/installations/build-down/5129.jpg'],
  ['assets/build-down/5130.jpg', 'images/installations/build-down/5130.jpg'],
  ...Array.from({ length: 17 }, (_, index) => [
    `assets/custom-paint/custom-paint-${String(index + 1).padStart(2, '0')}.jpg`,
    `images/installations/finishes/custom-paint/custom-paint-${String(index + 1).padStart(2, '0')}.jpg`,
  ]),
];
for (const [from, to] of approvedAssetOverrides) {
  const sourceAsset = path.resolve(from);
  if (!fs.existsSync(sourceAsset)) {
    throw new Error(`Missing approved asset override: ${from}`);
  }
  const destinationAsset = path.join(output, to);
  fs.mkdirSync(path.dirname(destinationAsset), { recursive: true });
  fs.copyFileSync(sourceAsset, destinationAsset);
}

fs.cpSync(path.resolve('assets/instagram'), path.join(output, 'instagram'), { recursive: true });

const runtimePatch = '<script>(function(){if(!location.hostname.endsWith("github.io"))return;var prefix="/stiltz-preview";function patch(node,attr){var value=node.getAttribute(attr);if(value&&value.charAt(0)==="/"&&value.indexOf(prefix+"/")!==0)node.setAttribute(attr,prefix+value)}function scan(root){if(!root.querySelectorAll)return;root.querySelectorAll("a[href],img[src],source[src],script[src]").forEach(function(node){patch(node,node.tagName==="A"?"href":"src")})}document.addEventListener("DOMContentLoaded",function(){scan(document);new MutationObserver(function(records){records.forEach(function(record){if(record.type==="attributes")patch(record.target,record.attributeName);else record.addedNodes.forEach(scan)})}).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:["href","src"]})})}())</script>';

const navigationFile = path.join(output, 'static-navigation.js');
if (fs.existsSync(navigationFile)) {
  let navigation = fs.readFileSync(navigationFile, 'utf8');
  // Replace the rescue export's mailto-only form flow with direct delivery.
  const fallbackStart = navigation.indexOf('function enableConsultationEmailFallback() {');
  const fallbackEnd = navigation.indexOf("\ndocument.addEventListener('DOMContentLoaded'", fallbackStart);
  if (fallbackStart < 0 || fallbackEnd < 0) throw new Error('Consultation fallback anchor changed');
  navigation = navigation.slice(0, fallbackStart) + navigation.slice(fallbackEnd);
  navigation = navigation.replace('  enableConsultationEmailFallback();', '');

  navigation = navigation.replaceAll("'duo-gallery-07.jpg'", "'professional-02.jpg'");
  navigation = navigation.replace(
    "['Trio Alta 3-Story', '/trio-alta-three-story/'], ['Lift finishes', '/lift-finishes/'],",
    "['Trio Alta 3-Story', '/trio-alta-three-story/'], ['Custom Paint', '/custom-colors/'],",
  );
  navigation = navigation.replace('const navigationGroups = [', `const sitePathname = () => {
  const pathname = location.hostname.endsWith('github.io')
    ? (location.pathname.startsWith('/stiltz-preview/')
      ? location.pathname.slice('/stiltz-preview'.length)
      : (location.pathname === '/stiltz-preview' ? '/' : location.pathname))
    : location.pathname;
  return pathname.endsWith('/') ? pathname : pathname + '/';
};

const navigationGroups = [`);
  navigation = navigation.replaceAll("const path = window.location.pathname.endsWith('/') ? window.location.pathname : `${window.location.pathname}/`;", 'const path = sitePathname();');
  navigation = navigation.replace(/const landingImages = \[[\s\S]*?\n\]\.map\(\(file\) => `\/images\/installations\/landing\/\$\{file\}`\);/, `const landingImages = [
  '5131.jpg', '5134.jpg', '5135.jpg', '5137.jpg', '5138.jpg', '5139.jpg', '5140.jpg', '5141.jpg', '5142.jpg',
  '5143.jpg', '5144.jpg', '5145.jpg', '5146.jpg', '5147.jpg', '5148.jpg', '5149.jpg', '5150.jpg', '5151.jpg', '5152.jpg',
  '5157.jpg', '5158.jpg', '5159.jpg',
].map((file) => \`/images/installations/landing/\${file}\`);`);
  navigation = navigation.replace(/const buildDownImages = \[[\s\S]*?\n\];/, `const buildDownImages = [
  '/images/installations/build-down/5123.png',
  '/images/installations/build-down/5125.jpg', '/images/installations/build-down/5126.jpg',
  '/images/installations/build-down/5127.jpg', '/images/installations/build-down/5128.jpg',
  '/images/installations/build-down/5129.jpg', '/images/installations/build-down/5130.jpg',
];`);
  navigation = navigation.replace(/const customColorImages = \[[\s\S]*?\n\]\.(?:map\([^\n]*\))?;/, `const customPaintImages = Array.from({ length: 17 }, (_, index) =>
  \`/images/installations/finishes/custom-paint/custom-paint-\${String(index + 1).padStart(2, '0')}.jpg\`);`);
  navigation = navigation
    .replace("'/stiltz-duo-alta-new-model/': [duoImages, whiteDuoImages],", "'/stiltz-duo-alta-new-model/': [duoImages],")
    .replace("'/custom-colors/': [customColorImages],", "'/custom-colors/': [customPaintImages],");
  navigation += `

// Reset both navigation surfaces on scrolling and history restoration.
function closeNavigationMenus() {
  document.querySelectorAll('.desktop-nav details[open], #mobile-site-navigation details[open]')
    .forEach((menu) => { menu.open = false; });
  const mobile = document.getElementById('mobile-site-navigation');
  const toggle = document.querySelector('.home-menu');
  if (mobile) mobile.hidden = true;
  if (toggle) {
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Open navigation');
  }
}
window.addEventListener('scroll', closeNavigationMenus, { passive: true });
['pagehide', 'pageshow', 'popstate'].forEach((name) => window.addEventListener(name, closeNavigationMenus));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeNavigationMenus();
});
document.addEventListener('click', (event) => {
  const link = event.target.closest('.desktop-nav a[href], #mobile-site-navigation a[href]');
  if (link) closeNavigationMenus();
}, true);

document.addEventListener('DOMContentLoaded', () => {
  const menus = [...document.querySelectorAll('.desktop-nav details')];
  menus.forEach((menu) => menu.addEventListener('toggle', () => {
    if (!menu.open) return;
    menus.forEach((other) => { if (other !== menu) other.open = false; });
  }));

  // Keep deferred media light, and make the financing overview play only
  // while a desktop visitor is actively hovering it.
  document.querySelectorAll('img[loading="lazy"]').forEach((image) => {
    image.decoding = 'async';
    image.fetchPriority = 'low';
  });

  const financeVideo = document.querySelector('.finance-video video');
  if (financeVideo && window.matchMedia('(min-width: 901px)').matches) {
    financeVideo.muted = true;
    financeVideo.setAttribute('muted', '');
    financeVideo.setAttribute('playsinline', '');
    financeVideo.preload = 'auto';
    const playVideo = () => {
      const attempt = financeVideo.play();
      if (attempt && typeof attempt.catch === 'function') attempt.catch(() => {});
    };
    financeVideo.addEventListener('pointerenter', playVideo);
    financeVideo.closest('figure')?.addEventListener('pointerenter', playVideo);
    financeVideo.addEventListener('pointerleave', () => financeVideo.pause());
    financeVideo.closest('figure')?.addEventListener('pointerleave', () => financeVideo.pause());
  }

  // Keep the brochure reference below the complete model comparison.
  if (sitePathname() === '/compare/') {
    const grid = document.querySelector('.compare-model-grid');
    const brochure = document.querySelector('.compare-specification-sheet');
    if (grid && brochure) grid.after(brochure);
  }

});
`;
  fs.writeFileSync(navigationFile, navigation);
}

const buildStamp = crypto.createHash('sha256').update(fs.readFileSync(path.join(output,'static-navigation.js'))).update(fs.readFileSync('scripts/remediate-site.mjs')).digest('hex').slice(0,12);
const routes = [];
for (const file of walk(output).filter((file) => file.endsWith('index.html'))) {
  const relative = path.relative(output, file).split(path.sep).join('/');
  const route = relative === 'index.html' ? '/' : `/${relative.replace(/index\.html$/, '')}`;
  const canonical = `${origin}${route}`;
  routes.push(route);
  let html = fs.readFileSync(file, 'utf8');
  // Version the cleaned Trio Alta photo URLs so visitors are not held to an
  // older cached version of the same filenames.
  html = html
    .replaceAll('rescue-overrides.css', 'rescue-overrides.css?v=model-consistency-v5')
    .replaceAll('images/models/duo-alta/professional-02.jpg', 'images/models/duo-alta/professional-02.jpg?v=duo-alta-straight-v1')
    .replaceAll('images/models/duo-thru-car/verified-hero.jpg', 'images/models/duo-thru-car/verified-hero.jpg?v=duo-thru-car-straight-v1')
    .replaceAll('images/models/trio-alta/drive-hero-gray.jpg', 'images/models/trio-alta/drive-hero-gray.jpg?v=trio-clean-v3')
    .replaceAll('images/models/trio-alta/professional-white-01.jpg', 'images/models/trio-alta/professional-white-01.jpg?v=trio-clean-v3')
    .replaceAll('images/models/duo-classic/drive-hero.jpg', 'images/models/duo-classic/drive-hero.jpg?v=classic-portrait-v4')
    .replaceAll('images/team/current/bill-bell.jpg', 'images/team/current/bill-bell.jpg?v=bill-bell-v2');
  if (route === '/stiltz-duo-alta-new-model/') {
    const duoAltaGrid = '<div class="duo-alta-photo-grid" aria-label="Duo Alta installation gallery">' +
      [
        'gray-living-01.jpg',
        'gray-living-02.jpg',
        'gray-stairwell-01.jpg',
        'gray-stairwell-02.jpg',
        'white-home-01.jpg',
        'white-home-04.jpg',
        'professional-02.jpg',
        'duo-gallery-08.png',
      ].map((file, index) => '<figure><img src="images/models/duo-alta/' + file + '" alt="Duo Alta installation, view ' + (index + 1) + '" loading="lazy"></figure>').join('') +
      '</div>';
    const duoAltaCarousel = '<div class="model-photo-carousel duo-alta-mobile-carousel" aria-label="Duo Alta installation gallery">' +
      '<figure><img src="images/models/duo-alta/gray-living-01.jpg" alt="Duo Alta installation, view 1" loading="lazy"></figure>' +
      '<div class="model-photo-carousel-controls"><button type="button" aria-label="Previous photo">&#8592;</button>' +
      '<p><b>01</b> / 08</p><button type="button" aria-label="Next photo">&#8594;</button></div></div>';
    html = html
      .replace(/<section class="duo-white-finish-option">[\s\S]*?<\/section>(?=<section class="alta-story">)/, '')
      .replace(
        'Available in gray and white. White was recently added, and custom paint is available.',
        'The standard factory finish is gray. Custom Paint is available as part of your project plan.',
      )
      .replace(
        /(<section class="alta-hero">[\s\S]*?<h1>Duo Alta<\/h1>)([\s\S]*?<\/div>\s*<img)/,
        '$1<h2 class="duo-alta-hero-heading">Thoughtful access,<br>without a conventional elevator footprint.</h2><p class="duo-alta-hero-copy">The Duo Alta is made for a compact, comfortable connection between floors. Its self-supporting guide rails and self-contained electric drive create flexible placement possibilities in an existing home, subject to a complete site assessment.</p>$2',
      )
      .replace(/<section class="alta-intro">[\s\S]*?<\/section>(?=<section class="alta-features">)/, '')
      .replace(
        /(<section class="alta-next">[\s\S]*?<aside>)/,
        '$1<p class="alta-next-callout">Ready to make your home easier? Call Stiltz of Florida today.</p>',
      )
      .replace(/<div class="model-photo-carousel" aria-label="Duo Alta installation gallery">[\s\S]*?<\/section>/, duoAltaGrid + duoAltaCarousel + '</section>');
  }
  if (route === '/build-down-installations/') {
    // 5124.png contains a broken PNG chunk and decodes only its top rows.
    // Remove it from the seven-photo collection rather than showing a partial lift.
    html = html.replace(/(<b>01<\/b>\s*\/\s*(?:<!--.*?-->\s*)?)08/g, (_, prefix) => prefix + '07');
  }
  if (route === '/trio-alta-three-story/') {
    html = html.replace(
      /<figure>\s*<img src="\/?images\/models\/trio-alta-3-story\/middle-level-enclosure-door\.jpg"[^>]*>\s*<\/figure>/,
      '',
    );
  }
  if (route === '/custom-colors/') {
    html = html
      .replaceAll('Custom colors', 'Custom Paint')
      .replaceAll('Custom-color', 'Custom Paint')
      .replaceAll('custom-colored', 'custom-painted')
      .replace('A lift can match the character of the home.', 'Custom Paint makes the lift part of the home.')
      .replace('These completed projects show how custom-painted Stiltz lifts can be integrated into a home with more intention. Available finishes are confirmed with the Stiltz of Florida team for the selected model and project.', 'These completed Florida projects show how a custom-painted Stiltz lift can be tailored to the home around it. Color and finish availability are confirmed with the Stiltz of Florida team for the selected model and project.')
      .replace('Real custom-color installations', 'Real Custom Paint installations')
      .replace('Use the arrows to explore the full-color collection. Every image is a real installation—not a mocked-up finish.', 'Use the arrows to explore real Custom Paint installations. Every image is a completed Florida home—not a mocked-up finish.')
      .replace('aria-label="Custom Paint home lift photo gallery"', 'aria-label="Custom Paint home lift photo gallery"');
  }
  if (route === '/meet-the-team/') {
    html = html.replaceAll('Sean Blaine', 'Shawn Blaine');
    const toddCard = '<article class="team-card"><div class="team-portrait"><img src="images/team/current/todd-sutton.jpg" alt="Todd Sutton, Stiltz of Florida" loading="lazy"></div><div class="team-card-caption"><h3>Todd Sutton</h3><p>Sales Representative</p></div></article>';
    const salesGroup = /(<section class="team-group"><h3>Sales<\/h3><div class="team-grid">[\s\S]*?)(<\/div><\/section>)/;
    if (!salesGroup.test(html)) throw new Error('Missing Sales team group');
    html = html.replace(salesGroup, (_match, start, end) => start + toddCard + end);
    const billCard = '<article class="team-card"><div class="team-portrait"><img src="images/team/current/bill-bell.jpg?v=bill-bell-v3" alt="Bill Bell" loading="lazy"></div><div class="team-card-caption"><h3>Bill Bell</h3><p>Certified Sub Contractor</p></div></article>';
    html = html.replace(
      /(<section class="team-group"><h3>Construction<\/h3><div class="team-grid">[\s\S]*?)(<\/div><\/section>)/,
      `$1${billCard}$2`,
    );
    const teamTitles = new Map([
      ['Ricardo Howden', 'CFO/Director of Operation and Human Resources'],
      ['Shawn Blaine', 'Certified Subcontractor'],
      ['Bill Bell', 'Certified Subcontractor'],
      ['Joe White', 'Sales Consultant'],
      ['Nathan Batten', 'Sales Consultant'],
    ]);
    for (const [name, title] of teamTitles) {
      const caption = new RegExp('(<h3>' + name + '</h3><p>)[^<]*(</p>)');
      if (!caption.test(html)) throw new Error('Missing team caption: ' + name);
      html = html.replace(caption, (_match, start, end) => start + title + end);
    }
  }
  if (['/contact-us/', '/request-consultation/'].includes(route)) {
    const formTag = '<form aria-label="Request a Stiltz consultation">';
    if (!html.includes(formTag)) throw new Error('Missing consultation form: ' + route);
    html = html.replace(formTag, '<form aria-label="Request a Stiltz consultation" data-consultation-form method="post" action="/api/consultation"><div class="consultation-honeypot" hidden aria-hidden="true"><label>Leave this field empty<input name="website" tabindex="-1" autocomplete="off"></label></div>');
    html = html.replace(/(<button[^>]*type="submit")/, '<div class="consultation-turnstile" data-consultation-turnstile data-sitekey="0x4AAAAAAGlP1QiHIP9wrmbN"></div>$1');
    const addressField = '<label>Home address <input required="" autoComplete="street-address" name="address"/></label>';
    if (!html.includes(addressField)) throw new Error('Missing consultation address field: ' + route);
    html = html.replace(addressField, addressField + '<label>City <input required="" autocomplete="address-level2" name="city" maxlength="120"/></label><label>State <input name="state" value="Florida" autocomplete="address-level1" readonly=""/></label>');
    html = html.replace('Create consultation email', 'Submit');
    html = html.replace('Your completed request opens as a ready-to-send email addressed directly to Heather, with the details below included.', 'Submit your request here and our Stiltz of Florida team will contact you.');
    html = html.replace('</form>', '<p class="consultation-form-status" role="status" aria-live="polite" tabindex="-1" hidden></p></form>');
    html = html.replace('</head>', '<link rel="stylesheet" href="consultation-form.css?v=turnstile-form-v2">\n<script src="consultation-form.js?v=accepted-lead-v3" defer></script>\n</head>');
  }
  if (route === '/') {
    const testimonials = fs.readFileSync(path.join(source, 'testimonials/index.html'), 'utf8');
    if (!html.includes('<section class="brand-real-homes">')) throw new Error('Homepage testimonial insertion point missing');
    html = html.replace('<section class="brand-real-homes">', renderTestimonialCarousel(testimonials) + '<section class="brand-real-homes">');
  }
  if (route === '/testimonials/') {
    html = html.replace(/(<section class="testimonial-stories"[^>]*>)/, '$1' + renderCaptainLetter());
  }
  if (route === '/' || route === '/testimonials/') {
    html = html.replace('</head>', '<link rel="stylesheet" href="testimonial-carousel.css?v=reviews-v1">\n<script src="testimonial-carousel.js?v=reviews-v1" defer></script>\n</head>');
  }
  if (route === '/stiltz-news/') {
    html = html.replace(/<main class="news-page">[\s\S]*?<\/main>(?=<footer)/, renderOfficialNews(officialNews));
  }
  html = html.replace(
    /<a href=("|')(?:\.\/)?lift-finishes\/\1>Lift finishes<\/a>/,
    '<a href="custom-colors/">Custom Paint</a>',
  );
  html = html.split(rescueOrigin).join(origin);
  // The rescue export's financing video is hosted on the retained staging
  // release. Point directly at that MP4 instead of the new static origin,
  // where an unknown /videos route would return the homepage HTML.
  html = html.replaceAll(`${origin}/videos/stiltz-financing-overview.mp4`, `${rescueOrigin}/videos/stiltz-financing-overview.mp4`);
  html = html.replaceAll('content="noindex, nofollow"', 'content="index, follow"');
  html = html.replace(/<meta property="og:url" content="[^"]*"[^>]*>/gi, `<meta property="og:url" content="${canonical}">`);
  // Serve the same artifact both from the GitHub project preview and, later,
  // from the custom domain root. Relative URLs follow this runtime base.
  html = html.replace(/\b(href|src|action)=("|')\/(?!\/)([^"']*)\2/gi, (_match, name, quote, url) => `${name}=${quote}${url || './'}${quote}`);
  html = html.replace('<head>', '<head><script>(function(){var b=document.createElement("base");b.href=location.hostname.endsWith("github.io")?"/stiltz-preview/":"/";document.head.appendChild(b)}())</script>');
  html = html.replace(/static-navigation\.js\?v=[^"']+/i, `static-navigation.js?v=${buildStamp}`);
  html = html.replace(/(<script src=(\"|')static-navigation\.js[^>]*><\/script>)/i, `$1${runtimePatch}`);
  if (html.includes('<behold-widget')) {
    html = html.replace(/<behold-widget[^>]*><\/behold-widget>/g, renderNativeSocialGallery());
    html = html.replace('class="instagram-feed-widget"', 'class="instagram-feed-widget native-social-gallery"');
    html = html.replace('</head>', '<link rel="stylesheet" href="native-social-gallery.css?v=native-social-v1">\n<script src="native-social-gallery.js?v=native-social-v1" defer></script>\n</head>');
  }
  if (file.includes('/compare/')) html = html.replaceAll('loading="lazy"', 'loading="eager"');
  html = html.replace('</head>', `<link rel="stylesheet" href="desktop-system.css?v=desktop-system-v43">\n</head>`);
  html = html.replace('<main ', '<main data-design-page="'+(route === '/' ? 'home' : route.split('/').filter(Boolean).join('-'))+'" ');
  html = html.replace('</head>', `<link rel="stylesheet" href="desktop-panels.css?v=desktop-panels-v8">\n<script src="desktop-shell.js?v=desktop-shell-v1" defer></script>\n</head>`);
  html = html.replace('</head>', `<link rel="canonical" href="${canonical}">\n</head>`);
  html = html.replace('</head>', '<link rel="stylesheet" href="cms-content.css?v=content-editor-v1">\n</head>');
  html = html.replaceAll('<a href="testimonials/">Testimonials</a>', '<a href="testimonials/">Testimonials</a><a href="blog/">Blog</a>');
  if (cmsEditablePaths.has(route)) html = annotateContent(html, route, cmsCatalog);
  fs.writeFileSync(file, installGoogleTagManager(html));
}

const blogSeed = JSON.parse(fs.readFileSync('cms/seed.json','utf8'));
let blogTemplate = fs.readFileSync(path.join(output,'about-us/index.html'),'utf8');
blogTemplate = blogTemplate.replace(/<main\b[\s\S]*?<\/main>/, '<main class="cms-blog-page" data-design-page="blog" data-cms-blog>'+cmsBlogList(blogSeed)+'</main>')
  .replace(/<title>[\s\S]*?<\/title>/, '<title>Blog | Stiltz of Florida</title>')
  .replace(/https:\/\/stiltzofflorida\.com\/about-us\//g, 'https://stiltzofflorida.com/blog/');
fs.mkdirSync(path.join(output,'blog'),{recursive:true});
fs.writeFileSync(path.join(output,'blog/index.html'),blogTemplate);
routes.push('/blog/');
writeCMSRuntime(output,cmsCatalog);

fs.writeFileSync(path.join(output, 'sitemap.xml'), [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  // Do not publish a build timestamp as every URL's modification date. A
  // sitemap <lastmod> must describe the specific page, not the deployment.
  // Omit it until per-page editorial dates are available.
  ...routes.sort().map((route) => `  <url><loc>${origin}${route}</loc></url>`),
  '</urlset>', ''
].join('\n'));
fs.writeFileSync(path.join(output, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`);
const notFoundHtml = [
  '<!doctype html>',
  '<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,follow"><title>Page Not Found | Stiltz of Florida</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;padding:2rem;background:#f2eee7;color:#15232d;font-family:Arial,sans-serif}.wrap{max-width:42rem;text-align:center}.code{font-size:.85rem;letter-spacing:.16em;font-weight:700}.wrap h1{font-size:clamp(2.4rem,7vw,5rem);margin:.35rem 0}.wrap p{font-size:1.1rem;line-height:1.6}.wrap a{display:inline-block;margin-top:1rem;padding:.9rem 1.2rem;border-radius:.45rem;background:#15232d;color:#fff;text-decoration:none;font-weight:700}</style></head>',
  '<body><main class="wrap"><p class="code">404</p><h1>That page is not here.</h1><p>The address may have changed, or the page no longer exists. Visit Stiltz of Florida to explore current home-elevator information.</p><a href="/">Back to Stiltz of Florida</a></main></body></html>',
  ''
].join('\n');
fs.writeFileSync(path.join(output, '404.html'), installGoogleTagManager(notFoundHtml));
fs.writeFileSync(path.join(output, 'CNAME'), 'stiltzofflorida.com\n');
fs.writeFileSync(path.join(output, '.nojekyll'), '');
await remediateSite(output);
console.log(JSON.stringify({ output, pages: routes.length }, null, 2));

