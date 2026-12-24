// Draft store screenshots from the web build: 1290 x 2796, the 6.7" iPhone size.
//   npm run build:web && node scripts/store_screenshots.js
// Needs Playwright with Chromium. Writes docs/store/*.png.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(ROOT, 'docs', 'store');
const corpus = require('../src/data/corpus.json');
const DAY = 86_400_000;

const TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.ttf': 'font/ttf', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  let file = path.join(DIST, decodeURIComponent(req.url.split('?')[0]));
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html');
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

/** A few weeks of ordinary use, so the screens aren't empty. */
function sampleState() {
  const ago = (d) => new Date(Date.now() - d * DAY).toISOString();
  const tiers = ['new', 'learning', 'familiar', 'strong', 'mastered', 'learning', 'familiar', 'new'];
  const age = { new: 0.2, learning: 1, familiar: 3, strong: 9, mastered: 12 };
  const words = corpus.puzzles.slice(0, 12).flatMap((p) => p.f);
  return {
    onboarded: true,
    profile: {
      id: 'local', username: 'Sam', avatar: 'fox', goal: '1400+', testDate: '3months',
      level: 'Intermediate', streak: 0, createdAt: ago(20),
    },
    collectedWords: [...new Set(words)].map((word, i) => {
      const mastery = tiers[i % tiers.length];
      return {
        id: word, userId: 'local', word, definition: corpus.sat[word][0], mastery, retention: 100,
        reviewCount: tiers.indexOf(mastery), collectedAt: ago(age[mastery] + i / 50),
        lastReviewAt: mastery === 'new' ? null : ago(age[mastery]), puzzleDate: corpus.anchor,
      };
    }),
    completions: Array.from({ length: 12 }, (_, i) => {
      const at = new Date(Date.now() - (i + 1) * DAY);
      const p = (n) => String(n).padStart(2, '0');
      const day = `${at.getFullYear()}-${p(at.getMonth() + 1)}-${p(at.getDate())}`;
      return {
        puzzleDate: day, puzzleNumber: 1, durationSeconds: 400, wordsCollected: 6, hints: 0,
        completedAt: at.toISOString(), days: [day],
      };
    }),
  };
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await new Promise((r) => server.listen(0, r));
  const base = `http://localhost:${server.address().port}`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: { width: 430, height: 932 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
  });
  await ctx.addInitScript((s) => {
    if (!localStorage['lexicon.appstate.v1']) localStorage['lexicon.appstate.v1'] = s;
  }, JSON.stringify(sampleState()));
  const page = await ctx.newPage();
  const shot = async (name) => {
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  };
  const open = async (url) => {
    await page.goto(base + url);
    await page.waitForTimeout(1300);
  };

  // A weekday puzzle, solved clue by clue with the on-screen keys.
  const index = 7;
  const date = new Date(Date.parse(`${corpus.anchor}T00:00:00Z`) + index * DAY).toISOString().slice(0, 10);
  const { g } = corpus.puzzles[index];
  const n = Math.sqrt(g.length);
  const across = g.match(new RegExp(`.{${n}}`, 'g')).flatMap((row) => row.split('#').filter(Boolean));
  const type = async (words) => {
    for (const ch of words.join('')) await page.getByRole('button', { name: ch, exact: true }).tap();
  };

  await open('/home');
  await shot('1-home');
  await open(`/puzzle/${date}`);
  const part = Math.floor(across.length * 0.6);
  await type(across.slice(0, part));
  await page.waitForTimeout(3400);
  await shot('2-puzzle');
  await type(across.slice(part));
  await page.waitForTimeout(1800);
  await shot('3-solved');
  await open('/collection');
  await shot('4-collection');
  await open('/review');
  await page.getByText('Quiz', { exact: true }).tap();
  await shot('5-quiz');

  await browser.close();
  server.close();
  console.log(`wrote ${fs.readdirSync(OUT).length} files to docs/store`);
})();
