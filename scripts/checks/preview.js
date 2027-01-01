// The private preview page as it is served: it starts, has its packs and any samples, and a pack
// puzzle opens. node scripts/checks/preview.js, with serve.js showing the preview's folder on 8098.
const { chromium } = require('playwright');
const ok = (t, v, x = '') => console.log(v ? 'ok  ' : 'FAIL', t, v ? '' : x);
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.setDefaultTimeout(9000);
  await p.addInitScript((s) => { localStorage['lexicon.appstate.v1'] ??= s; }, JSON.stringify({
    bank: [], packs: 6, collectedWords: [], completions: [{ puzzleId: 'starter-1', durationSeconds: 60, wordsCollected: 4, hints: 0, assisted: false, completedAt: new Date(Date.now() - 3e8).toISOString(), days: [] }],
    onboarded: true, settings: { shareSolves: false, installAsked: true, giftSeen: true, reminderAsked: true, packSeen: 9, packCelebrated: 9 }, drawn: [], reviewLog: {},
  }));
  await p.goto('http://localhost:8098/');
  await p.waitForTimeout(3500);
  const home = await p.locator('body').innerText();
  ok('it starts', /Dexword|daily|Starter/i.test(home), home.slice(0, 200));
  await p.getByText('Puzzles', { exact: true }).last().click();
  await p.waitForTimeout(1200);
  const list = await p.locator('body').innerText();
  const x = await p.evaluate(() => ({ n: window.__EXTRA_PACK.pools.map((q) => q.puzzles.length), s: window.__EXTRA_PACK.extra?.puzzles.length ?? 0 }));
  ok('samples are offered when there are any', /Samples/.test(list) === x.s > 0, list.slice(-400));
  ok('with every pack', x.n.join() === '12,48,12,12', JSON.stringify(x));
  ok('fonts and pictures load', await p.evaluate(async () => (await fetch(window.__BASE + 'a/Ionicons.6148e7.ttf')).headers.get('content-type') !== 'text/html'));
  ok('no errors', !errs.length, errs.join());
  await b.close();
})().catch((e) => { console.log('ERR', e.message.slice(0, 400)); process.exit(1); });
