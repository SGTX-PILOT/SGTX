#!/usr/bin/env bash
# SGTX film — final assembly: mux master video + audio, derive web 1080p,
# extract posters. → build/sgtx-film-<lang>-2160p.mp4 + -1080p.mp4 + poster
set -euo pipefail
cd "$(dirname "$0")"
LANG_="${1:?usage: build-final.sh <en|ar>}"
TL="timeline-$LANG_.json"
DUR=$(bun -e "console.log(require('./$TL').duration.toFixed(3))")

# poster moment: the USTN terminal scene, 70% through it
POSTER_T=$(bun -e "const tl=require('./$TL'); const s5=tl.scenes.find(s=>s.id==='s5'); console.log((s5.start + s5.total*0.72).toFixed(2))")

# 1) 2160p master mux (video copy + AAC audio)
ffmpeg -y -loglevel error \
  -i "build/master-$LANG_-2160p.mp4" -i "build/audio-$LANG_-master.wav" \
  -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -ar 48000 \
  -movflags +faststart -t "$DUR" \
  "build/sgtx-film-$LANG_-2160p.mp4"

# 2) 1080p web derivative (lanczos downscale from the 4K supersample + light sharpen)
ffmpeg -y -loglevel error \
  -i "build/sgtx-film-$LANG_-2160p.mp4" \
  -vf "scale=1920:1080:flags=lanczos,unsharp=5:5:0.35:5:5:0.0" \
  -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p -c:a aac -b:a 160k \
  -movflags +faststart \
  "build/sgtx-film-$LANG_-1080p.mp4"

# 3) poster frames (4K + web-sized)
ffmpeg -y -loglevel error -ss "$POSTER_T" -i "build/sgtx-film-$LANG_-2160p.mp4" -frames:v 1 -q:v 2 "build/poster-$LANG_-2160.jpg"
ffmpeg -y -loglevel error -ss "$POSTER_T" -i "build/sgtx-film-$LANG_-1080p.mp4" -frames:v 1 -q:v 3 "build/poster-$LANG_-1080.jpg"

for f in "build/sgtx-film-$LANG_-2160p.mp4" "build/sgtx-film-$LANG_-1080p.mp4"; do
  echo "$f → $(ffprobe -v error -show_entries format=duration:stream=width,height,codec_name -of csv=p=0 "$f" | tr '\n' ' ')"
done
echo "poster @ ${POSTER_T}s ✓"
