#!/usr/bin/env bash
# SGTX film — generate neural VO (edge-tts) for both languages + build timelines
set -euo pipefail
cd "$(dirname "$0")"

for LANG in en ar; do
  VOICE=$(bun -e "console.log(require('./script.json')['$LANG'].voice)")
  OUT="audio/$LANG"
  mkdir -p "$OUT"
  for KEY in s1 s2 s3 s4 s5 s6 s7 s8; do
    TEXT=$(bun -e "const s=require('./script.json')['$LANG'].vo; console.log(s['$KEY'] || '')")
    if [ -z "$TEXT" ]; then echo "missing $LANG/$KEY"; exit 1; fi
    if [ ! -s "$OUT/$KEY.mp3" ]; then
      edge-tts --voice "$VOICE" --rate="+2%" --text "$TEXT" --write-media "$OUT/$KEY.mp3" 2>/dev/null
      echo "  [$LANG] $KEY voiced ($VOICE)"
    fi
  done
done

# Build timeline JSON per language: scene start/duration from real VO durations
bun -e "
const fs = require('fs');
const { execSync } = require('child_process');
const script = JSON.parse(fs.readFileSync('script.json', 'utf8'));
const meta = script.meta;
for (const lang of ['en', 'ar']) {
  const keys = ['s1','s2','s3','s4','s5','s6','s7','s8'];
  const dur = {};
  for (const k of keys) {
    const d = parseFloat(execSync('ffprobe -v error -show_entries format=duration -of csv=p=0 audio/' + lang + '/' + k + '.mp3').toString().trim());
    dur[k] = Math.round(d * 1000) / 1000;
  }
  let t = 0;
  const scenes = keys.map((k, i) => {
    const start = t;
    const total = meta.lead + dur[k] + meta.tail;
    t += total;
    return { id: k, idx: i, start, total, voStart: start + meta.lead, voDur: dur[k] };
  });
  const tl = { lang, fps: meta.fps, duration: Math.round(t * 1000) / 1000, scenes };
  fs.writeFileSync('timeline-' + lang + '.json', JSON.stringify(tl, null, 2));
  console.log(lang.toUpperCase() + ' timeline: ' + tl.duration.toFixed(1) + 's  (' + scenes.map(s => s.id + ':' + s.total.toFixed(1)).join(' ') + ')');
}
"
