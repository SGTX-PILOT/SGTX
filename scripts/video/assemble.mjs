// SGTX explainer — assemble final MP4: narration track + music bed + H.264 frames.
// Usage: node assemble.mjs <en|ar>
import { execFileSync } from "child_process";
import fs from "fs";
import path from "path";

const WORK = "/home/z/my-project/video-work";
const lang = process.argv[2] || "en";
const FPS = 30;
const timeline = JSON.parse(fs.readFileSync(path.join(WORK, "timeline.json"), "utf8"));
const tl = timeline[lang];
const videoDur = tl.frames / FPS;

// ── build narration buffer (24k mono pcm16) placed on the scene timeline ─────
function readWavMono24(file) {
  // minimal RIFF reader for our own ffmpeg-produced pcm_s16le mono 24k files
  const buf = fs.readFileSync(file);
  let off = 12, fmt = null, data = null;
  while (off < buf.length - 8) {
    const id = buf.toString("ascii", off, off + 4);
    const size = buf.readUInt32LE(off + 4);
    if (id === "fmt ") fmt = { ch: buf.readUInt16LE(off + 10), sr: buf.readUInt32LE(off + 12), bits: buf.readUInt16LE(off + 22) };
    if (id === "data") { data = buf.subarray(off + 8, off + 8 + size); break; }
    off += 8 + size + (size % 2);
  }
  if (!fmt || !data) throw new Error("bad wav: " + file);
  if (fmt.ch !== 1 || fmt.sr !== 24000 || fmt.bits !== 16) throw new Error("unexpected wav format: " + JSON.stringify(fmt));
  const samples = new Int16Array(data.length / 2);
  for (let i = 0; i < samples.length; i++) samples[i] = data.readInt16LE(i * 2);
  return samples;
}

const sr = 24000;
const total = Math.ceil(videoDur * sr);
const mix = new Float32Array(total);
const FADE = Math.round(0.025 * sr);
for (const sc of tl.scenes) {
  const wav = path.join(WORK, "audio", `${lang}-${String(sc.idx + 1).padStart(2, "0")}-${sc.id}.wav`);
  const s = readWavMono24(wav);
  const start = Math.round(sc.start * sr);
  for (let i = 0; i < s.length && start + i < total; i++) {
    let g = 1;
    if (i < FADE) g = i / FADE;
    if (i > s.length - FADE) g = Math.min(g, (s.length - i) / FADE);
    mix[start + i] += (s[i] / 32768) * g;
  }
}
const pcm = new Int16Array(total);
for (let i = 0; i < total; i++) pcm[i] = Math.round(Math.max(-1, Math.min(1, mix[i])) * 32767);
const narrBuf = Buffer.alloc(44 + pcm.length * 2);
narrBuf.write("RIFF", 0); narrBuf.writeUInt32LE(36 + pcm.length * 2, 4); narrBuf.write("WAVE", 8);
narrBuf.write("fmt ", 12); narrBuf.writeUInt32LE(16, 16); narrBuf.writeUInt16LE(1, 20); narrBuf.writeUInt16LE(1, 22);
narrBuf.writeUInt32LE(sr, 24); narrBuf.writeUInt32LE(sr * 2, 28); narrBuf.writeUInt16LE(2, 32); narrBuf.writeUInt16LE(16, 34);
narrBuf.write("data", 36); narrBuf.writeUInt32LE(pcm.length * 2, 40);
for (let i = 0; i < pcm.length; i++) narrBuf.writeInt16LE(pcm[i], 44 + i * 2);
fs.writeFileSync(path.join(WORK, `narration-${lang}.wav`), narrBuf);
console.log(`narration-${lang}.wav: ${(total / sr).toFixed(2)}s`);

// ── mix with music bed + loudness normalize → AAC ────────────────────────────
const music = path.join(WORK, "music.wav");
const audioOut = path.join(WORK, `audio-${lang}.m4a`);
execFileSync("ffmpeg", ["-y", "-v", "error",
  "-i", path.join(WORK, `narration-${lang}.wav`), "-i", music,
  "-filter_complex",
  `[0:a]aresample=48000,pan=stereo|c0=c0|c1=c0[n];[1:a]volume=0.14[m];[n][m]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[a]`,
  "-map", "[a]", "-c:a", "aac", "-b:a", "192k", audioOut]);
console.log(`audio-${lang}.m4a mixed`);

// ── encode video from frames + mux ────────────────────────────────────────────
const frames = path.join(WORK, `frames-${lang}`);
const noaudio = path.join(WORK, `video-${lang}-noaudio.mp4`);
execFileSync("ffmpeg", ["-y", "-v", "error", "-framerate", String(FPS),
  "-i", path.join(frames, "%05d.jpg"),
  "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-pix_fmt", "yuv420p",
  "-movflags", "+faststart", noaudio]);
console.log(`video-${lang}-noaudio.mp4 encoded`);

const OUTDIR = "/home/z/my-project/download";
fs.mkdirSync(OUTDIR, { recursive: true });
const finalName = lang === "en" ? "SGTX-Explainer-EN.mp4" : "SGTX-Explainer-AR-Egyptian.mp4";
execFileSync("ffmpeg", ["-y", "-v", "error",
  "-i", noaudio, "-i", audioOut,
  "-c:v", "copy", "-c:a", "copy", "-shortest",
  path.join(OUTDIR, finalName)]);
console.log(`DELIVERED: download/${finalName}`);
