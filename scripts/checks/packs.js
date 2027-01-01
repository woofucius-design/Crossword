// A free pack in the private preview: what it says, and that six puzzles arrive.
// node scripts/checks/packs.js OUTDIR, with serve.js showing the preview's folder on 8098.
const { chromium } = require('playwright');
const ok = (t, v, x = '') => console.log(v ? 'ok  ' : 'FAIL', t, v ? '' : x);
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  p.setDefaultTimeout(9000);
  await p.addInitScript((s) => { localStorage['lexicon.appstate.v1'] ??= s; }, JSON.stringify({
    bank: [], packs: 0, collectedWords: [], completions: [1, 2, 3].map((n) => ({ puzzleId: `starter-${n}`, durationSeconds: 60, wordsCollected: 4, hints: 0, assisted: false, completedAt: new Date(Date.now() - 3e8).toISOString(), days: [] })),
    onboarded: true, settings: { shareSolves: false, installAsked: true, giftSeen: true, reminderAsked: true }, drawn: [], reviewLog: {},
  }));
  await p.goto('http://localhost:8098/');
  await p.waitForTimeout(3000);
  await p.getByText('Puzzles', { exact: true }).last().click();
  await p.waitForTimeout(1000);
  const body = () => p.locator('body').innerText();
  ok('the gift is six puzzles', /one free pack of 6 new puzzles/.test(await body()), (await body()).slice(0, 600));
  await p.getByText('Choose', { exact: true }).first().click();
  await p.waitForTimeout(900);
  ok('and says which sizes', /one 9×9, four 11×11 and one 15×15/.test(await body()), (await body()).slice(0, 600));
  await p.screenshot({ path: `${process.argv[2]}/pack-ask.png` });
  await p.getByText('Yes, take Easy').click();
  await p.waitForTimeout(1500);
  ok('it arrives with six', /6 new puzzles, yours to keep/.test(await body()) && /0 of 6 solved/.test(await body()), (await body()).slice(0, 900));
  const had = await p.evaluate(() => JSON.parse(localStorage['lexicon.appstate.v1']).drawn);
  ok('six different ones are kept', had.length === 1 && new Set(had[0].ids).size === 6, JSON.stringify(had));
  await p.screenshot({ path: `${process.argv[2]}/pack-here.png` });
  await p.getByText('Play the first one').click();
  await p.waitForTimeout(1500);
  ok('and the first one opens', /Across|Down|\d+[AD]\b/i.test(await body()), (await body()).slice(0, 300));
  await b.close();
})().catch((e) => { console.log('ERR', e.message.slice(0, 400)); process.exit(1); });
