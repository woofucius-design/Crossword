// The results' buttons: where to go next stays in reach however far down someone has read.
// node scripts/checks/buttons.js SHOTS WIDTH, with serve.js running on 8099.
const { chromium } = require('playwright');
const [S, vw] = [process.argv[2], +(process.argv[3] || 390)];
const c = require('../../src/data/corpus.json');
const ok = (t, v, x = '') => console.log(v ? 'ok  ' : 'FAIL', vw, t, v ? '' : x);
const day = (n) => new Date(Date.now() - n * 864e5).toISOString();
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: vw, height: vw < 340 ? 568 : 844 }, deviceScaleFactor: 1.5 })).newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.setDefaultTimeout(8000);
  const H = p.viewportSize().height;
  await p.addInitScript((s) => { localStorage['lexicon.appstate.v1'] ??= s; }, JSON.stringify({
    bank: [], packs: 0, collectedWords: [], completions: [{ puzzleId: 'starter-1', durationSeconds: 60, wordsCollected: 4, hints: 0, assisted: false, completedAt: day(3), days: [] }],
    onboarded: true, settings: { shareSolves: false, installAsked: true, giftSeen: true, reminderAsked: true }, drawn: [], reviewLog: {},
  }));
  // An icon is part of a button's name.
  const button = (name) => p.getByRole('button', { name: new RegExp(`${name}$`) });
  const at = async (name) => button(name).last().boundingBox({ timeout: 1500 }).catch(() => null);
  const inView = (x) => !!x && x.y >= 0 && x.y + x.height <= H;
  const solve = async (id, g) => {
    const n = Math.sqrt(g.length);
    await p.goto(`http://localhost:8099/puzzle/${id}`);
    await p.waitForTimeout(1600);
    for (let i = 0; i < g.length; i++) if (g[i] !== '#') {
      await p.getByLabel(new RegExp(`^Row ${Math.floor(i / n) + 1}, column ${(i % n) + 1}\\b`)).first().click();
      await p.keyboard.type(g[i]);
    }
    await p.waitForTimeout(3000);
  };
  await solve('starter-2', c.starters[1].g);
  const next = 'Starter 3';
  ok('Done and the next one, without scrolling', inView(await at('Done')) && inView(await at(next)), JSON.stringify([await at('Done'), await at(next)]));
  ok('only once', (await button(next).count()) === 1);
  ok('no grid button, as it was only just solved', (await p.getByRole('button', { name: 'See the grid' }).count()) === 0);
  await p.screenshot({ path: `${S}/buttons_${vw}.png` });
  const before = await at(next);
  await p.mouse.move(vw / 2, H / 2);
  await p.mouse.wheel(0, 9000);
  await p.waitForTimeout(400);
  const after = await at(next);
  ok('still there at the end', inView(after) && Math.abs(before.y - after.y) < 1);
  ok('and Share is up with the score', !inView(await at('Share your result')));
  ok('fits', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await button(next).click();
  await p.waitForTimeout(1500);
  ok('it opens the next', /starter-3/.test(p.url()), p.url());
  // Looked back at, the grid is offered beside Share.
  await p.goto('http://localhost:8099/puzzle/starter-2');
  await p.waitForTimeout(2200);
  const [share, grid] = [await at('Share your result'), await at('See the grid')];
  ok('looking back, the grid is beside Share', !!share && !!grid && Math.abs(share.y - grid.y) < 2, JSON.stringify([share, grid]));
  await p.screenshot({ path: `${S}/buttons_past_${vw}.png` });
  await p.getByRole('button', { name: 'See the grid' }).click();
  await p.waitForTimeout(900);
  ok('and shows it', (await p.getByRole('button', { name: 'Done', exact: true }).count()) === 0 || !inView(await at('Done')));
  ok('no errors', !errs.length, errs.join());
  await b.close();
})().catch((e) => { console.log('ERR', e.message.slice(0, 400)); process.exit(1); });
