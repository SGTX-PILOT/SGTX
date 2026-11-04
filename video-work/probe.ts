// SGTX film — spot-frame probe: renders key frames for visual QA
// usage: bun probe.ts <lang> <out-dir>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const lang = process.argv[2] || 'en';
const outDir = process.argv[3] || 'probe-' + lang;
const script = JSON.parse(fs.readFileSync(path.join(__dirname, 'script.json'), 'utf8'));
const tl = JSON.parse(fs.readFileSync(path.join(__dirname, `timeline-${lang}.json`), 'utf8'));

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch({ args: ['--force-color-profile=srgb', '--hide-scrollbars'] });
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto('file://' + path.join(__dirname, 'film.html'));
  await page.waitForFunction(() => typeof window.__BOOT__ === 'function');
  await page.evaluate(([l, s, t]) => window.__BOOT__(l, s, t), [lang, script, tl]);

  // spot frames: mid-scene + a couple of boundary moments
  const spots = [];
  for (const s of tl.scenes) spots.push([s.id + '-mid', s.start + s.total * 0.55]);
  spots.push(['b-1-2', tl.scenes[0].start + tl.scenes[0].total - 0.4]);
  spots.push(['b-4-5', tl.scenes[3].start + tl.scenes[3].total - 0.4]);
  spots.push(['b-7-8', tl.scenes[6].start + tl.scenes[6].total - 0.4]);

  for (const [name, t] of spots) {
    await page.evaluate((tt) => window.__RENDER__(tt), t);
    await page.screenshot({ path: path.join(outDir, `${name}.jpg`), type: 'jpeg', quality: 90 });
    console.log('rendered', name, t.toFixed(2) + 's');
  }
  await browser.close();
  console.log('PROBE DONE', outDir);
})();
