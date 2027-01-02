// "Vocab first": waits among the hints, and keeps the place of a clue left to fix something.
// node scripts/checks/vocabfirst.js, with serve.js running on 8099.
const { chromium } = require('playwright');
/** In Starter 8: MANOR, CONSECUTIVE, INNATE, TERMINATION, CARRION, INTACT, PREEN. */
const STARRED = ['11A', '12A', '25A', '32A', '13D', '21D', '9D'];
const ok = (t, v, x = '') => console.log(v ? 'ok  ' : 'FAIL', t, v ? '' : x);
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1100, height: 850 } })).newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.setDefaultTimeout(8000);
  await p.addInitScript((s) => { localStorage['lexicon.appstate.v1'] ??= s; }, JSON.stringify({
    bank: [], packs: 0, collectedWords: [], completions: [1, 2].map((i) => ({ puzzleId: `starter-${i}`, durationSeconds: 60, wordsCollected: 4, hints: 0, assisted: false, completedAt: new Date(Date.now() - 3e8).toISOString(), days: [] })),
    onboarded: true, settings: { shareSolves: false, installAsked: true, giftSeen: true, reminderAsked: true }, drawn: [], reviewLog: {},
  }));
  const clue = async () => { const m = (await p.locator('body').innerText()).match(/(\d+) (ACROSS|DOWN)([^\n]*)\n/); return m ? { id: m[1] + m[2][0], star: STARRED.includes(m[1] + m[2][0]) } : {}; };
  const at = (r, c) => p.getByLabel(new RegExp(`^Row ${r}, column ${c}\\b`)).first();
  await p.goto('http://localhost:8099/puzzle/starter-8');
  await p.waitForTimeout(1800);
  ok('nothing of it at the top', !/Vocab first/.test(await p.locator('body').innerText()));
  await p.getByLabel('Hints').click();
  await p.waitForTimeout(500);
  const sw = p.getByRole('switch', { name: 'Vocab first' });
  ok('among the hints, and off', (await sw.count()) === 1 && !(await sw.isChecked()));
  await sw.click();
  await p.getByLabel('Close hints').click({ position: { x: 20, y: 20 } });
  await p.waitForTimeout(600);
  const first = await clue();
  ok('on, it goes to a starred clue', first.star, JSON.stringify(first));
  await p.keyboard.press('Enter');
  await p.waitForTimeout(150);
  const there = await clue();
  // Off by hand, two taps away, to change a letter in something else.
  await at(10, 2).click();
  await p.waitForTimeout(150);
  await at(10, 3).click();
  await p.keyboard.type('C');
  const away = await clue();
  await p.keyboard.press('Enter');
  await p.waitForTimeout(200);
  const back = await clue();
  ok(`left ${there.id} for ${away.id}, and back to it next`, there.id !== away.id && back.id === there.id, JSON.stringify([there, away, back]));
  await p.keyboard.press('Enter');
  await p.waitForTimeout(200);
  ok('then on to another', (await clue()).id !== there.id);
  // The same switch on the profile: on from the puzzle, and off there is off in the next one.
  await p.goto('http://localhost:8099/profile');
  await p.waitForTimeout(1500);
  const mine = p.getByRole('switch', { name: 'Vocab first' });
  ok('on the profile, and on', (await mine.count()) === 1 && (await mine.isChecked()));
  if (process.argv[2]) { await mine.scrollIntoViewIfNeeded(); await p.setViewportSize({ width: 390, height: 844 }); await mine.scrollIntoViewIfNeeded(); await p.screenshot({ path: `${process.argv[2]}/profile_vocab.png` }); await p.setViewportSize({ width: 1100, height: 850 }); }
  await mine.click();
  await p.waitForTimeout(400);
  await p.goto('http://localhost:8099/puzzle/starter-3');
  await p.waitForTimeout(1500);
  ok('off there, a puzzle starts at its first clue', (await clue()).id === '1A', JSON.stringify(await clue()));
  await p.goto('http://localhost:8099/profile');
  await p.waitForTimeout(1200);
  await p.getByRole('switch', { name: 'Vocab first' }).click();
  await p.waitForTimeout(400);
  await p.goto('http://localhost:8099/puzzle/starter-3');
  await p.waitForTimeout(1500);
  ok('on there, at a starred one', /★/.test((await p.locator('body').innerText()).match(/\d+ (ACROSS|DOWN)[^\n]*(\n[^\n]*)?/)[0]) && (await clue()).id !== '1A');
  ok('no errors', !errs.length, errs.join());
  await b.close();
})().catch((e) => { console.log('ERR', e.message.slice(0, 400)); process.exit(1); });
