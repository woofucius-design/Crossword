// Draws assets/og.jpg, the picture shown when a link is shared. Needs
// Playwright with Chromium: node scripts/gen_og.js
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const FONT = path.join(__dirname, '../node_modules/@expo-google-fonts');
const face = (name, file) =>
  `@font-face{font-family:${name};src:url(data:font/ttf;base64,${fs.readFileSync(path.join(FONT, file), 'base64')})}`;
const html = `<style>${face('D', 'space-grotesk/SpaceGrotesk_700Bold.ttf')}${face('N', 'nunito/Nunito_700Bold.ttf')}
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;background:radial-gradient(circle at 85% 110%,#12503f 0,transparent 55%),radial-gradient(circle at 10% -10%,#2b2f77 0,transparent 50%),#0D1B2A;color:#fff;display:flex;align-items:center;gap:76px;padding:0 84px;font-family:N}
h1{font:700 104px/1.1 D;letter-spacing:0;background:linear-gradient(135deg,#fff,#FFE566);-webkit-background-clip:text;color:transparent}
p{font-size:34px;white-space:nowrap;line-height:1.3;margin-top:26px;color:rgba(255,255,255,.86)}
.t{display:inline-block;margin-top:36px;background:linear-gradient(135deg,#FFE566,#F5A623);color:#3A2A00;font-size:31px;padding:15px 30px;border-radius:15px}
.g{display:grid;grid-template-columns:repeat(5,92px);gap:7px;flex:none}
.g div{height:92px;border-radius:13px;background:#F8F5EE;color:#111;font:700 64px/92px D;text-align:center}
.g .b{background:none}.g .y{background:linear-gradient(135deg,#FFE566,#F5A623)}</style>
<div style="flex:1"><h1>Dexword</h1><p>The crossword that knows<br>which words you know</p><span class="t">Play free, nothing to install</span></div>
<div class="g">${[...'D    E    XWORD'].map((c) => `<div class="${c === ' ' ? 'b' : c === 'X' ? 'y' : ''}">${c}</div>`).join('')}</div>`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(__dirname, '../assets/og.jpg'), type: 'jpeg', quality: 88 });
  await browser.close();
})();
