// Left mid-thought and opened again: the recorded steps still add up to the clock.
const { chromium } = require('playwright');
const ok = (t, v, x = '') => console.log(v ? 'ok  ' : 'FAIL', t, v ? '' : x);
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.setDefaultTimeout(9000);
  await p.addInitScript((s) => { localStorage['lexicon.appstate.v1'] ??= s; }, JSON.stringify({
    bank: [], packs: 0, collectedWords: [], completions: [], onboarded: true, drawn: [], reviewLog: {},
    settings: { shareSolves: false, installAsked: true, giftSeen: true, reminderAsked: true },
  }));
  const game = () => p.evaluate(() => {
    for (const k of Object.keys(localStorage)) {
      const m = localStorage[k].match(/"seconds":(\d+)/);
      const t = localStorage[k].match(/"trace":(\[[^\]]*\])/);
      if (m && t) return { seconds: +m[1], trace: JSON.parse(t[1]) };
    }
    return null;
  });
  const sum = (g) => g.trace.reduce((n, e) => n + parseInt(e, 10), 0) / 10;
  const open = async () => { await p.goto('http://localhost:8099/puzzle/starter-3'); await p.waitForTimeout(1800); };
  await open();
  await p.getByLabel(/^Row 1, column 1\b/).first().click();
  await p.keyboard.type('A');
  await p.waitForTimeout(8000);
  await p.evaluate(() => { location.href = 'about:blank'; });
  await p.waitForTimeout(500);
  await open();
  await p.getByLabel(/^Row 1, column 2\b/).first().click();
  await p.keyboard.type('B');
  await p.waitForTimeout(600);
  const g = await game();
  console.log(JSON.stringify(g), g && sum(g));
  ok('it says it was opened again', g && g.trace.some((e) => /~$/.test(e)));
  ok('the eight seconds are there', g && g.trace.some((e) => /~$/.test(e) && parseInt(e, 10) >= 40), JSON.stringify(g));
  ok('the steps add up to the clock', g && Math.abs(sum(g) - g.seconds) < 4, g && `${sum(g)} ${g.seconds}`);
  ok('no errors', !errs.length, errs.join());
  await b.close();
})().catch((e) => { console.log('ERR', e.message.slice(0, 400)); process.exit(1); });
