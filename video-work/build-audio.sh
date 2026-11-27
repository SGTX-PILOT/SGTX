#!/usr/bin/env bash
# SGTX film — audio master: place per-scene VO on the timeline, synthesize a
# subtle ambient bed, mix + EBU R128 loudness normalize. → build/audio-<lang>-master.wav
set -euo pipefail
cd "$(dirname "$0")"
LANG_="${1:?usage: build-audio.sh <en|ar>}"
TL="timeline-$LANG_.json"
DUR=$(bun -e "console.log(require('./$TL').duration.toFixed(3))")
NSC=$(bun -e "console.log(require('./$TL').scenes.length)")

# 1) build the filtergraph: each scene VO delayed to its exact voStart
FILTER=$(bun -e "
const tl = require('./$TL');
const parts = [];
tl.scenes.forEach((s, i) => {
  parts.push('[' + i + ':a]aresample=48000,aformat=channel_layouts=mono,adelay=' + Math.round(s.voStart * 1000) + ':all=1[v' + i + ']');
});
const n = tl.scenes.length;
console.log(parts.join(';') + ';' + Array.from({length: n}, (_, i) => '[v' + i + ']').join('') + 'amix=inputs=' + n + ':normalize=0,apad=whole_dur=' + (tl.duration + 1).toFixed(0) + '[vo]');
")

# 2) ambient bed: slow A-minor drone, detuned partials, amplitude LFO, lowpassed
BED_EXPR="0.16*sin(2*PI*110*t+0.4*sin(2*PI*0.061*t))+0.12*sin(2*PI*164.81*t+0.35*sin(2*PI*0.043*t))+0.10*sin(2*PI*220*t)+0.07*sin(2*PI*261.63*t)+0.05*sin(2*PI*329.63*t+0.3*sin(2*PI*0.052*t))"

SCENES=$(bun -e "console.log(require('./$TL').scenes.map(s => 'audio/$LANG_/' + s.id + '.mp3').join(' '))")

ffmpeg -y -loglevel error \
  $(for f in $SCENES; do echo -n "-i $f "; done) \
  -f lavfi -t "$DUR" -i "aevalsrc=$BED_EXPR:s=48000:d=$DUR" \
  -filter_complex "$FILTER;[${NSC}:a]lowpass=f=850,volume=0.14[bed];[vo][bed]amix=inputs=2:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11,afade=t=in:st=0:d=0.6,afade=t=out:st=$(bun -e "console.log(($DUR - 1.6).toFixed(2))"):d=1.6,aformat=channel_layouts=stereo[out]" \
  -map "[out]" -t "$DUR" -ar 48000 -c:a pcm_s16le "build/audio-$LANG_-master.wav"

ffprobe -v error -show_entries format=duration -of csv=p=0 "build/audio-$LANG_-master.wav" | xargs -I{} echo "audio master $LANG_: {}s (target $DUR)"
