// SGTX film — generate SRT subtitles from the scene timelines + VO text.
// Cue timing is proportional to character count within each scene's VO window.
// usage: bun gen-srt.ts → public/film/sgtx-film-{en,ar}.srt
import fs from 'fs';
import path from 'path';

const script = JSON.parse(fs.readFileSync(path.join(__dirname, 'script.json'), 'utf8'));

function fmtTS(sec: number, sep: ',' | '.' = ','): string {
  const ms = Math.round(sec * 1000);
  const h = String(Math.floor(ms / 3600000)).padStart(2, '0');
  const m = String(Math.floor((ms % 3600000) / 60000)).padStart(2, '0');
  const s = String(Math.floor((ms % 60000) / 1000)).padStart(2, '0');
  const f = String(ms % 1000).padStart(3, '0');
  return `${h}:${m}:${s}${sep}${f}`;
}

function splitCues(text: string, maxLen: number): string[] {
  // split on sentence enders (Latin + Arabic) and em-dashes
  const sentences = text.split(/(?<=[.!?؟])\s+|\s+(?=—)/).filter(Boolean);
  const cues: string[] = [];
  let cur = '';
  for (const s of sentences) {
    if ((cur + ' ' + s).trim().length <= maxLen) cur = (cur + ' ' + s).trim();
    else { if (cur) cues.push(cur); cur = s; }
  }
  if (cur) cues.push(cur);
  return cues;
}

for (const lang of ['en', 'ar'] as const) {
  const tl = JSON.parse(fs.readFileSync(path.join(__dirname, `timeline-${lang}.json`), 'utf8'));
  const maxLen = lang === 'ar' ? 76 : 92;
  type Cue = { start: number; end: number; text: string };
  const cues: Cue[] = [];
  for (const scene of tl.scenes) {
    const vo = script[lang].vo[scene.id];
    const parts = splitCues(vo, maxLen);
    const totalChars = parts.reduce((a, c) => a + c.length, 0) || 1;
    let t = scene.voStart;
    for (const text of parts) {
      const dur = (text.length / totalChars) * scene.voDur;
      cues.push({ start: t, end: Math.min(t + dur, scene.voStart + scene.voDur), text: text.trim() });
      t += dur;
    }
  }
  // SRT
  const srt = cues.map((c, i) => `${i + 1}\n${fmtTS(c.start)} --> ${fmtTS(c.end)}\n${c.text}\n`).join('\n');
  fs.writeFileSync(path.join(__dirname, '..', 'public', 'film', `sgtx-film-${lang}.srt`), srt, 'utf8');
  // WebVTT twin (browsers refuse .srt in <track>)
  const vtt = 'WEBVTT\n\n' + cues.map((c, i) => `${i + 1}\n${fmtTS(c.start, '.')} --> ${fmtTS(c.end, '.')}\n${c.text}\n`).join('\n');
  fs.writeFileSync(path.join(__dirname, '..', 'public', 'film', `sgtx-film-${lang}.vtt`), vtt, 'utf8');
  console.log(`sgtx-film-${lang}: ${cues.length} cues (srt + vtt)`);
}
