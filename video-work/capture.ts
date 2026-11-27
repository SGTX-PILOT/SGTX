// SGTX film — deterministic frame capture pipeline
// Renders every frame via __RENDER__(t) and pipes JPEG buffers into ffmpeg
// (image2pipe) → 2160p H.264 chunks → concat master. Zero intermediate disk.
// usage: bun capture.ts <lang> [workers]
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const lang = process.argv[2] || 'en';
const WORKERS = parseInt(process.argv[3] || '3', 10);
const FPS = 24;
const script = JSON.parse(fs.readFileSync(path.join(__dirname, 'script.json'), 'utf8'));
const tl = JSON.parse(fs.readFileSync(path.join(__dirname, `timeline-${lang}.json`), 'utf8'));
const N = Math.ceil(tl.duration * FPS);
const buildDir = path.join(__dirname, 'build');
fs.mkdirSync(buildDir, { recursive: true });

console.log(`[capture:${lang}] ${N} frames @ ${FPS}fps, ${WORKERS} workers, duration ${tl.duration.toFixed(1)}s`);

// split frame indices into contiguous ranges per worker
const ranges = [];
const per = Math.ceil(N / WORKERS);
for (let w = 0; w < WORKERS; w++) {
  const a = w * per, b = Math.min((w + 1) * per, N);
  if (a < b) ranges.push([a, b]);
}

function ffmpegChunk(w) {
  const out = path.join(buildDir, `chunk-${lang}-${w}.mp4`);
  const args = [
    '-y', '-loglevel', 'error',
    '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '16', '-pix_fmt', 'yuv420p',
    '-x264-params', 'ref=1:rc-lookahead=12:bframes=3',
    '-r', String(FPS), out
  ];
  return spawn('ffmpeg', args, { stdio: ['pipe', 'inherit', 'inherit'] });
}

async function runWorker(w, [fa, fb]) {
  const browser = await chromium.launch({ args: ['--force-color-profile=srgb', '--hide-scrollbars'] });
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto('file://' + path.join(__dirname, 'film.html'));
  await page.waitForFunction(() => typeof window.__BOOT__ === 'function');
  await page.evaluate(([l, s, t]) => window.__BOOT__(l, s, t), [lang, script, tl]);
  // warm-up render so all fonts/layouts are realized
  await page.evaluate((tt) => window.__RENDER__(tt), 0);

  const ff = ffmpegChunk(w);
  let ffDead = false;
  ff.on('exit', (code) => { if (code !== 0 && code !== null) { ffDead = true; console.error(`[capture:${lang}] w${w} FFMPEG DIED code=${code} — aborting worker`); process.exit(2); } });
  const t0 = Date.now();
  for (let f = fa; f < fb; f++) {
    if (ffDead) throw new Error('ffmpeg died');
    const t = f / FPS;
    let buf = null;
    for (let attempt = 0; attempt < 3 && !buf; attempt++) {
      try {
        await page.evaluate((tt) => window.__RENDER__(tt), t);
        buf = await page.screenshot({ type: 'jpeg', quality: 92 });
      } catch (e) {
        console.error(`[capture:${lang}] w${w} frame ${f} attempt ${attempt}: ${String(e).slice(0, 80)} — reinit`);
        await page.goto('about:blank');
        await page.goto('file://' + path.join(__dirname, 'film.html'));
        await page.waitForFunction(() => typeof window.__BOOT__ === 'function');
        await page.evaluate(([l, s, tl2]) => window.__BOOT__(l, s, tl2), [lang, script, tl]);
        await page.evaluate((tt) => window.__RENDER__(tt), 0);
      }
    }
    if (!buf) throw new Error(`frame ${f} failed after retries`);
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    if ((f - fa) % 120 === 0) {
      const done = f - fa, total = fb - fa;
      const rate = done / ((Date.now() - t0) / 1000);
      console.log(`[capture:${lang}] w${w} ${done}/${total} (${(rate).toFixed(1)} f/s, eta ${((total - done) / (rate || 1)).toFixed(0)}s)`);
    }
  }
  await new Promise((r) => ff.stdin.end(r));
  await new Promise((r) => ff.on('close', r));
  await browser.close();
  console.log(`[capture:${lang}] worker ${w} DONE (${fb - fa} frames → chunk-${lang}-${w}.mp4)`);
}

(async () => {
  const t0 = Date.now();
  await Promise.all(ranges.map((r, i) => runWorker(i, r)));
  // concat chunks
  const listFile = path.join(buildDir, `concat-${lang}.txt`);
  fs.writeFileSync(listFile, ranges.map((_, i) => `file 'chunk-${lang}-${i}.mp4'`).join('\n'));
  const master = path.join(buildDir, `master-${lang}-2160p.mp4`);
  const cc = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', listFile, '-c', 'copy', master], { stdio: 'inherit' });
  await new Promise((r) => cc.on('close', r));
  const secs = ((Date.now() - t0) / 1000).toFixed(0);
  console.log(`[capture:${lang}] MASTER DONE ${master} in ${secs}s`);
})();
