// Draws assets/og.jpg, the picture shown when a link is shared. Needs
// Playwright with Chromium: node scripts/gen_og.js
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const FONT = path.join(__dirname, '../node_modules/@expo-google-fonts');
const face = (name, file) =>
  `@font-face{font-family:${name};src:url(data:font/ttf;base64,${fs.readFileSync(path.join(FONT, file), 'base64')})}`;
const GRID = ['WAS##', 'O#T#D', 'READY', 'D#I#E', '##RED'];
const html = `<style>${face('D', 'space-grotesk/SpaceGrotesk_700Bold.ttf')}${face('N', 'nunito/Nunito_700Bold.ttf')}
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;background:radial-gradient(circle at 85% 110%,#12503f 0,transparent 55%),radial-gradient(circle at 10% -10%,#2b2f77 0,transparent 50%),#0D1B2A;color:#fff;display:flex;align-items:center;gap:76px;padding:0 84px;font-family:N}
h1{font:700 104px/1 D;letter-spacing:4px;background:linear-gradient(135deg,#fff,#FFE566);-webkit-background-clip:text;color:transparent}
p{font-size:39px;line-height:1.3;margin-top:26px;color:rgba(255,255,255,.86)}
.t{display:inline-block;margin-top:36px;background:linear-gradient(135deg,#FFE566,#F5A623);color:#3A2A00;font-size:31px;padding:15px 30px;border-radius:15px}
.g{display:grid;grid-template-columns:repeat(5,82px);gap:6px;background:#0A1420;padding:12px;border-radius:14px;flex:none}
.g div{height:82px;border-radius:5px;background:#F8F5EE;color:#111;font:700 46px/82px D;text-align:center}
.g .b{background:#1a1a1a}.g .y{background:#FFD84C}.g .h{background:#C9E8FF}</style>
<div style="flex:1"><h1>LEXICON</h1><p>The daily crossword<br>that teaches SAT words</p><span class="t">Play free, nothing to install</span></div>
<div class="g">${GRID.flatMap((row, r) => [...row].map((c, i) =>
    `<div class="${c === '#' ? 'b' : r === 2 ? (i === 4 ? 'y' : 'h') : ''}">${c === '#' ? '' : c}</div>`)).join('')}</div>`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(__dirname, '../assets/og.jpg'), type: 'jpeg', quality: 88 });
  await browser.close();
})();
