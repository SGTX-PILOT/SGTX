# SGTX Brand Film — Production Dossier

**Deliverables:** Two 2-minute brand films explaining the SGTX platform for the home
landing page — English (`en-GB` narration) and Egyptian Arabic (`ar-EG` narration).

| Artifact | Purpose |
| --- | --- |
| `public/film/sgtx-film-en-1080p.mp4` | Web player master (English) |
| `public/film/sgtx-film-ar-1080p.mp4` | Web player master (Egyptian Arabic) |
| `public/film/sgtx-film-*-2160p.mp4` | 4K master downloads (site + repo) |
| `public/film/poster-*-1080.jpg` | Player poster frames |
| `public/film/sgtx-film-*.vtt` | WebVTT narration subtitles (20 EN / 16 AR cues) |
| `src/app/_components/pro/pro-film.tsx` | Landing page "The Film" section (EN/AR toggle) |
| `video-work/` | Full reproducible production pipeline (sources) |

## Pipeline (fully deterministic & reproducible)

1. **Script** — `video-work/script.json`: 8 scenes × bilingual copy (UI strings + narration), derived from the live landing-page content (portal registry, settlement gates, platform stats).
2. **Neural voiceover** — `video-work/gen-vo.sh`: Microsoft neural TTS via `edge-tts`
   - English: `en-GB-RyanNeural` (measured British delivery, rate +2%)
   - Egyptian Arabic: `ar-EG-ShakirNeural` (authentic Egyptian dialect)
   - Per-scene MP3s → probed with ffprobe → `timeline-{en,ar}.json` (VO start times drive scene pacing).
3. **Motion-graphics engine** — `video-work/film.html`: a self-contained HTML/CSS/JS render engine where `render(t)` is a **pure function of time** (zero CSS animation, zero randomness). 8 cinematic scenes on the institutional stone/emerald system:
   - S1 cold open (dark seal + wordmark draw)
   - S2 the problem (4 chaos cards that jitter then settle)
   - S3 one governed system (GTID / USTN identity rows)
   - S4 the 12 portals (staggered tile cascade + emerald sweep)
   - S5 the USTN settlement terminal (typed code, gate checks, progress)
   - S6 freight modes (route-line draw, 5 mode nodes)
   - S7 scale stats (count-up metrics)
   - S8 slogan outro (three-line manifesto + CTA)
   - Background darkness cross-fades through scene boundaries; full RTL mirroring + Cairo typeface for Arabic; Latin runs isolated with `dir="ltr"` (wordmark bidi fix); letter-spacing suppressed for Arabic script to preserve glyph joining.
   - Type system: Inter (Latin UI), JetBrains Mono (codes/terminal), Cairo (Arabic).
4. **Capture** — `video-work/capture.ts`: Playwright drives Chromium at 1920×1080 logical with `deviceScaleFactor: 2` → every frame is a **3840×2160** supersample; frames pipe as JPEG q92 into ffmpeg (`image2pipe`) x264 chunks, concatenated into the 4K master. Memory-lean encoder params (`ref=1:rc-lookahead=12`) because the sandbox has 4 GB RAM; the Next.js dev server is paused during capture.
5. **Audio** — `video-work/build-audio.sh`: per-scene VO placed at exact timeline offsets (`adelay` + `amix normalize=0`), a synthesized A-minor ambient drone bed (detuned partials, LFO, lowpassed, −17 dB under VO), `loudnorm` EBU R128 (I=-16 LUFS, TP=-1.5 dB), fades, 48 kHz stereo PCM.
6. **Assembly** — `video-work/build-final.sh`: 4K master mux (video copy + AAC 192k, faststart), 1080p web derivative (Lanczos downscale + light unsharp), poster extraction from the S5 terminal scene.
7. **QA** — VLM frame audits (two rounds, all issues fixed: RTL bidi wordmark reversal, Arabic letter-spacing disconnection, dead-space balancing, gate numbering clarity) + `video-understand` verification of the final cuts.

## Voice QA round-trip

- z-ai TTS voices cannot speak Arabic (verified — all 7 voices produce gibberish), so the film uses Microsoft's `ar-EG` neural voices; intelligibility was confirmed by ASR round-trip (the ASR auto-translated the Egyptian Arabic back with matching meaning).

## Reproduce

```bash
cd video-work
bash gen-vo.sh                 # TTS + timelines (needs internet for edge-tts)
bun probe.ts en probe-en       # optional spot-frame QA
bun capture.ts en 2            # 4K master chunks (pause dev server first)
bash build-audio.sh en
bash build-final.sh en
# repeat with `ar`
```

## Recommended extensions (awaiting the blueprint)

- Background music: replace the synthesized drone with a licensed cue when brand audio guidelines arrive.
- Subtitle tracks (EN/AR SRT burned or sidecar) for sound-off autoplay on mobile.
- 9:16 / 1:1 social cuts from the same render engine (add a `format` param to `__BOOT__`).
- Presenter-led variant with screencasts of the live portals cut into scene 4/5.
- Hindi/Urdu/French narrations — the pipeline is language-agnostic (add a block to `script.json`).
