// SGTX explainer — generate SRT subtitles for both language versions.
// Usage: node srt.mjs
import fs from "fs";
import path from "path";
import { SCENES } from "./narration.mjs";

const WORK = "/home/z/my-project/video-work";
const OUT = "/home/z/my-project/download";
fs.mkdirSync(OUT, { recursive: true });
const timeline = JSON.parse(fs.readFileSync(path.join(WORK, "timeline.json"), "utf8"));

function fmtTS(sec) {
  const ms = Math.round(sec * 1000);
  const h = String(Math.floor(ms / 3600000)).padStart(2, "0");
  const m = String(Math.floor((ms % 3600000) / 60000)).padStart(2, "0");
  const s = String(Math.floor((ms % 60000) / 1000)).padStart(2, "0");
  const f = String(ms % 1000).padStart(3, "0");
  return `${h}:${m}:${s},${f}`;
}

function splitCues(text, maxLen = 92) {
  const sentences = text.split(/(?<=[.!?؟۔])\s+|\s+(?=—)/).filter(Boolean);
  const cues = [];
  let cur = "";
  for (const s of sentences) {
    if ((cur + " " + s).trim().length <= maxLen) cur = (cur + " " + s).trim();
    else { if (cur) cues.push(cur); cur = s; }
  }
  if (cur) cues.push(cur);
  return cues;
}

for (const lang of ["en", "ar"]) {
  const tl = timeline[lang];
  const lines = [];
  let n = 1;
  for (const sc of tl.scenes) {
    const vo = SCENES[sc.idx].vo[lang];
    const cues = splitCues(vo);
    const totalChars = cues.reduce((a, c) => a + c.length, 0);
    let t = sc.start;
    for (const c of cues) {
      const d = (c.length / totalChars) * sc.audioDur;
      lines.push(String(n++));
      lines.push(`${fmtTS(t)} --> ${fmtTS(t + d)}`);
      lines.push(c);
      lines.push("");
      t += d;
    }
  }
  const name = lang === "en" ? "SGTX-Explainer-EN.srt" : "SGTX-Explainer-AR-Egyptian.srt";
  fs.writeFileSync(path.join(OUT, name), "\ufeff" + lines.join("\n"), "utf8");
  console.log("SRT:", name);
}
