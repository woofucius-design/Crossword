// Builds the website into dist/, ready for any static host.
//
//   npm run build:web
//   WEB_ORIGIN=https://example.com WEB_BASE_PATH=/Crossword npm run build:web
//
// Expo exports one HTML file for every address. That works in a browser but
// not for shared links: chat apps read the page without running it, and a
// static host answers unknown paths with "not found". So every puzzle and
// screen gets its own small page, with its own preview card.
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const ORIGIN = (process.env.WEB_ORIGIN || '').replace(/\/$/, '');
const BASE = (process.env.WEB_BASE_PATH || '').replace(/\/$/, '');
const corpus = require('../src/data/corpus.json');

fs.rmSync(DIST, { recursive: true, force: true });
execSync('npx expo export --platform web --output-dir dist', { cwd: ROOT, stdio: 'inherit' });

for (const f of ['og.jpg', 'icon.png']) {
  fs.copyFileSync(path.join(ROOT, 'assets', f), path.join(DIST, f));
}
fs.writeFileSync(path.join(DIST, 'manifest.webmanifest'), JSON.stringify({
  name: 'Dexword', short_name: 'Dexword', start_url: `${BASE}/`, scope: `${BASE}/`,
  display: 'standalone', background_color: '#0D1B2A', theme_color: '#0D1B2A',
  icons: [{ src: `${BASE}/icon.png`, sizes: '1024x1024', type: 'image/png' }],
}));
// Without this GitHub Pages ignores folders that start with an underscore.
fs.writeFileSync(path.join(DIST, '.nojekyll'), '');

const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
const url = (file) => `${BASE}/${path.relative(DIST, file).split(path.sep).join('/')}`;
const files = walk(DIST);
const fonts = files.filter((f) => f.includes('expo-google-fonts') && f.endsWith('.ttf'));
const script = files.find((f) => /entry-[^/]*\.js$/.test(f));

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function page({ title, description, at }) {
  const full = title === 'Dexword' ? 'Dexword: a daily SAT word crossword' : `Dexword ${title}`;
  // Preview cards only accept absolute addresses.
  const card = ORIGIN && `
<meta property="og:url" content="${ORIGIN}${BASE}${at}">
<meta property="og:image" content="${ORIGIN}${BASE}/og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="canonical" href="${ORIGIN}${BASE}${at}">`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(full)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Dexword">
<meta property="og:title" content="${esc(full)}">
<meta property="og:description" content="${esc(description)}">${card || ''}
<meta name="theme-color" content="#0D1B2A">
<link rel="manifest" href="${BASE}/manifest.webmanifest">
<link rel="icon" href="${BASE}/favicon.ico">
<link rel="apple-touch-icon" href="${BASE}/icon.png">
<link rel="preload" as="script" href="${url(script)}">
${fonts.map((f) => `<link rel="preload" as="font" type="font/ttf" crossorigin href="${url(f)}">`).join('\n')}
<style>
html,body{height:100%;margin:0;background:#0D1B2A}
body{overflow:hidden}
#root{display:flex;height:100%;flex:1}
/* On screen before any script runs; the app replaces it. */
.wait{margin:auto;display:grid;grid-template-columns:repeat(5,34px);gap:4px}
.wait i{height:34px;border-radius:3px;background:#F8F5EE;font:700 19px/34px system-ui,sans-serif;text-align:center;color:#111;animation:p 1.4s infinite both}
.wait .x{background:linear-gradient(135deg,#FFE566,#F5A623)}
@keyframes p{0%,50%,100%{transform:none}25%{transform:translateY(-9px)}}
.slow{position:fixed;left:24px;right:24px;top:calc(50% + 92px);text-align:center;color:#C9D3DF;font:17px/1.5 system-ui,sans-serif}
.slow button{margin-top:14px;padding:13px 26px;border:0;border-radius:14px;background:linear-gradient(135deg,#FFE566,#F5A623);color:#3A2A00;font:700 17px system-ui,sans-serif}
@media (prefers-reduced-motion:reduce){.wait i{animation:none}}
</style>
</head>
<body>
<div id="root"><div class="wait" role="status" aria-label="Loading">${
  [...'D    E    XWORD']
    .map((c, i) => (c === ' ' ? '<b></b>' : `<i${c === 'X' ? ' class="x"' : ''} style="animation-delay:${(i % 5) * 0.09 + Math.floor(i / 5) * 0.09}s">${c}</i>`))
    .join('')
}</div><div class="slow" id="slow" hidden role="alert">Dexword is having trouble loading.<br><button onclick="location.reload()">Try again</button></div></div>
<script>
// The app replaces all of the above. If it can't, say so instead of loading forever.
function slow(){var s=document.getElementById('slow');if(s)s.hidden=false}
setTimeout(slow,15000)
</script>
<noscript>Dexword is a crossword game and needs JavaScript to run.</noscript>
<script src="${url(script)}" defer onerror="slow()"></script>
</body>
</html>
`;
}

const write = (file, html) => {
  fs.mkdirSync(path.dirname(path.join(DIST, file)), { recursive: true });
  fs.writeFileSync(path.join(DIST, file), html);
};

const PITCH = 'Solve a crossword, collect the SAT words. Free, with nothing to install.';
const home = page({ title: 'Dexword', description: PITCH, at: '/' });
write('index.html', home);
write('404.html', home); // the app sorts out addresses that don't exist
for (const p of ['home', 'puzzles', 'collection', 'review', 'progress', 'profile', 'privacy', 'account', 'delete-account', 'terms', 'recap', 'onboarding']) {
  write(`${p}.html`, home);
}

const satWords = ({ g }) => {
  const n = Math.sqrt(g.length);
  const rows = Array.from({ length: n }, (_, r) => g.slice(r * n, (r + 1) * n));
  const cols = Array.from({ length: n }, (_, c) => rows.map((r) => r[c]).join(''));
  return [...rows, ...cols].flatMap((l) => l.split('#'))
    .filter((w) => corpus.sat[w] || corpus.phrases[w]).length;
};
const puzzlePage = (id, title, p) =>
  write(`puzzle/${id}.html`, page({
    title,
    description: `${satWords(p)} SAT words are hiding in this crossword. Can you solve it? Free, with nothing to install.`,
    at: `/puzzle/${id}`,
  }));
corpus.puzzles.forEach((p, i) => {
  const id = new Date(Date.parse(`${corpus.anchor}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10);
  puzzlePage(id, `${p.c ? 'In Other Words' : p.g.length > 121 ? 'Sunday Challenge' : 'Daily Puzzle'} #${i + 1}`, p);
});
corpus.starters.forEach((p, i) => puzzlePage(`starter-${i + 1}`, `Starter ${i + 1}`, p));
corpus.experts.forEach((p, i) => puzzlePage(`expert-${i + 1}`, `Expert ${i + 1}`, p));
corpus.bonus.forEach((pack, n) => pack.forEach((p, i) =>
  puzzlePage(`pack-${n + 1}-${i + 1}`, `Pack ${n + 1} · Puzzle ${i + 1}`, p)));

// Only about a month is scheduled at a time. Say so before it runs out.
const daysLeft = Math.floor((Date.parse(`${corpus.anchor}T00:00:00Z`) - Date.now()) / 86_400_000) + corpus.puzzles.length;
console.log(`${daysLeft < 14 ? '::warning::' : ''}Dailies are scheduled for ${daysLeft} more days.`);
console.log(`dist/ is ready: ${corpus.puzzles.length + corpus.starters.length + corpus.bonus.flat().length + corpus.experts.length} puzzle pages` +
  (ORIGIN ? ` for ${ORIGIN}${BASE}` : '. Set WEB_ORIGIN to add link previews.'));
