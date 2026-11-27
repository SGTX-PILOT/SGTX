// SGTX explainer — generate per-scene narration (edge-tts), probe durations,
// emit video-work/timeline.json used by renderer + assembler.
import { execFileSync } from "child_process";
import fs from "fs";
import path from "path";
import { SCENES, VOICES } from "./narration.mjs";

const WORK = "/home/z/my-project/video-work";
const AUDIO = path.join(WORK, "audio");
fs.mkdirSync(AUDIO, { recursive: true });

const FPS = 30;

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function durOf(file) {
  const out = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { encoding: "utf8" });
  return parseFloat(out.trim());
}

function validAudio(file, minDur = 2.5) {
  try {
    const fmt = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=format_name,duration", "-of", "csv=p=0", file], { encoding: "utf8" }).trim();
    if (!/^(mp3|wav)/.test(fmt)) return false;
    const d = parseFloat(fmt.split(",").pop());
    return d >= minDur;
  } catch { return false; }
}

function ttsWithRetry(args, mp3, attempts = 6) {
  for (let a = 1; a <= attempts; a++) {
    try {
      if (fs.existsSync(mp3)) fs.rmSync(mp3);
      execFileSync("edge-tts", args, { stdio: "pipe" });
      const sz = fs.existsSync(mp3) ? fs.statSync(mp3).size : 0;
      if (sz < 2000) throw new Error(`suspiciously small audio (${sz}B)`);
      if (!validAudio(mp3)) throw new Error("invalid/truncated mp3 stream");
      return; // validated
    } catch (e) {
      if (a === attempts) throw e;
      console.log(`    retry ${a}/${attempts - 1} after failure: ${String(e.message).slice(0, 90)}`);
      sleepSync(1500 * a);
    }
  }
}

async function main() {
  const timeline = {};
  for (const lang of ["en", "ar"]) {
    const scenes = [];
    let t = 0;
    for (let i = 0; i < SCENES.length; i++) {
      const sc = SCENES[i];
      const mp3 = path.join(AUDIO, `${lang}-${String(i + 1).padStart(2, "0")}-${sc.id}.mp3`);
      if (!fs.existsSync(mp3) || process.env.FORCE_TTS === "1") {
        ttsWithRetry(["--voice", VOICES[lang].voice, "--rate", VOICES[lang].rate, "--text", sc.vo[lang], "--write-media", mp3], mp3);
        sleepSync(800); // pace requests — avoids provider throttling
      }
      const wav = mp3.replace(".mp3", ".wav");
      if (!fs.existsSync(wav) || !validAudio(wav, 1)) {
        execFileSync("ffmpeg", ["-y", "-v", "error", "-i", mp3, "-ar", "24000", "-ac", "1", wav]);
      }
      const ad = durOf(wav);
      const dur = +(ad + sc.padAfter).toFixed(3);
      const start = +t.toFixed(3);
      const frames = Math.round(dur * FPS);
      scenes.push({ idx: i, id: sc.id, theme: sc.theme, audioDur: +ad.toFixed(3), padAfter: sc.padAfter, dur, start, frames });
      t += dur;
      console.log(`  [${lang}] ${sc.id}: audio ${ad.toFixed(2)}s → scene ${dur}s (start ${start.toFixed(1)})`);
    }
    timeline[lang] = { scenes, total: +t.toFixed(3), frames: scenes.reduce((a, s) => a + s.frames, 0), fps: FPS };
  }
  fs.writeFileSync(path.join(WORK, "timeline.json"), JSON.stringify(timeline, null, 2));
  console.log(`TOTAL en: ${timeline.en.total}s (${timeline.en.frames} frames) | ar: ${timeline.ar.total}s (${timeline.ar.frames} frames)`);
}
main().catch((e) => { console.error(e); process.exit(1); });
