// SGTX explainer — deterministic frame renderer via Playwright.
// Usage: node render.mjs <en|ar> [--probe t1,t2,...]   (probe mode = only sample frames)
import { chromium } from "playwright";
import fs from "fs";
import path from "path";
import { SCENES } from "./narration.mjs";

const WORK = "/home/z/my-project/video-work";
const lang = process.argv[2] || "en";
const probeIdx = process.argv.indexOf("--probe");
const probes = probeIdx >= 0 ? process.argv[probeIdx + 1].split(",").map(Number) : null;
const FPS = 30;

const timeline = JSON.parse(fs.readFileSync(path.join(WORK, "timeline.json"), "utf8"));
const data = {
  lang,
  ...timeline[lang],
  scenes: timeline[lang].scenes.map((s) => ({ ...s, onScreen: SCENES[s.idx].onScreen })),
};
const outDir = path.join(WORK, probes ? `probe-${lang}` : `frames-${lang}`);
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ args: ["--force-color-profile=srgb", "--disable-lcd-text"] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
page.on("pageerror", (e) => { console.error("PAGE ERROR:", e.message); process.exitCode = 1; });
page.on("console", (m) => { if (m.type() === "error") console.error("CONSOLE:", m.text()); });

await page.goto(`file://${WORK}/frame.html`);
await page.evaluate((d) => window.__init(d), data);
await page.evaluate(() => document.fonts.ready);
// force one paint so fonts/icons are ready before capture
await page.evaluate(() => window.render(0));

const totalFrames = data.frames;
const t0 = Date.now();
async function shot(i) {
  const T = i / FPS;
  await page.evaluate((t) => window.render(t), T);
  await page.screenshot({ path: path.join(outDir, String(i).padStart(5, "0") + ".jpg"), type: "jpeg", quality: 92 });
}
if (probes) {
  for (const T of probes) await shot(Math.round(T * FPS));
  console.log(`probe done → ${outDir}`);
} else {
  for (let i = 0; i < totalFrames; i++) {
    await shot(i);
    if (i % 300 === 0 || i === totalFrames - 1) {
      const el = (Date.now() - t0) / 1000;
      console.log(`frame ${i}/${totalFrames - 1} (${(i / FPS).toFixed(1)}s) — ${el.toFixed(0)}s elapsed`);
    }
  }
  console.log(`RENDER COMPLETE ${lang}: ${totalFrames} frames in ${((Date.now() - t0) / 1000 / 60).toFixed(1)} min`);
}
await browser.close();
