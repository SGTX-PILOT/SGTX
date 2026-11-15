"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — PRO FILM SECTION (sovereign navy theme)
// ═══════════════════════════════════════════════════════════════════════════════
// "The Film" — the two-minute brand film explaining the whole SGTX platform,
// in two narration languages (English · Egyptian Arabic). Rendered at 4K and
// supersampled down to a razor-sharp 1080p web master.
//   • Language toggle: English / العربية — swaps video + poster
//   • Poster-first player (no autoplay ambush): click → controls + play
//   • 4K master download links for each language
//   • Framer-motion reveals consistent with the other Pro sections

import { useCallback, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Play, Languages, Download, Film } from "lucide-react";

type FilmLang = "en" | "ar";

const FILM_SOURCES: Record<
  FilmLang,
  { video: string; poster: string; label: string; nativeLabel: string; download: string }
> = {
  en: {
    video: "/film/sgtx-film-en-1080p.mp4",
    poster: "/film/poster-en-1080.jpg",
    label: "English",
    nativeLabel: "English",
    download: "/film/sgtx-film-en-2160p.mp4",
  },
  ar: {
    video: "/film/sgtx-film-ar-1080p.mp4",
    poster: "/film/poster-ar-1080.jpg",
    label: "Arabic",
    nativeLabel: "العربية · مصر",
    download: "/film/sgtx-film-ar-2160p.mp4",
  },
};

export function ProFilm() {
  const reduce = useReducedMotion();
  const [lang, setLang] = useState<FilmLang>("en");
  const [playing, setPlaying] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  const src = FILM_SOURCES[lang];

  // Language switch: the <video key={lang}> remount gives us a fresh poster
  // state for free — no autoplay surprise, just reset the overlay state here.
  const switchLang = useCallback((k: FilmLang) => {
    setPlaying(false);
    setLang(k);
  }, []);

  const start = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    v.controls = true;
    void v.play();
    setPlaying(true);
  }, []);

  return (
    <section id="film" aria-label="Brand film" className="relative bg-[#04060F]">
      <div aria-hidden className="pro-dot-grid pointer-events-none absolute inset-0 h-[420px]" />

      <div className="relative mx-auto max-w-6xl px-6 py-20 sm:py-24 lg:px-8 lg:py-28">
        <div className="grid items-center gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
          {/* ── Left — heading, language toggle, meta ─────────────────── */}
          <div>
            <motion.div
              initial={{ opacity: 0, y: reduce ? 0 : 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            >
              <div className="flex items-center gap-3">
                <span className="font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-[#5FCBFF]">
                  00
                </span>
                <span className="h-px w-8 bg-white/20" aria-hidden />
                <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#7A8CA6]">
                  The Film
                </span>
              </div>

              <h2 className="mt-5 text-[30px] font-semibold leading-[1.08] tracking-[-0.03em] text-white sm:text-4xl lg:text-[44px]">
                Two minutes.{" "}
                <br />
                The whole platform.
              </h2>

              <p className="mt-4 max-w-md text-[15.5px] leading-relaxed text-[#9FB0C0]">
                From fragmented counterparties to governed settlement — the SGTX
                story, narrated in English and Egyptian Arabic. Rendered at 4K,
                supersampled to a razor-sharp master.
              </p>
            </motion.div>

            {/* Language toggle */}
            <motion.div
              initial={{ opacity: 0, y: reduce ? 0 : 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.55, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="mt-8"
              role="group"
              aria-label="Film narration language"
            >
              <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] p-1">
                <Languages className="mx-2 h-3.5 w-3.5 text-[#5A6B85]" aria-hidden />
                {(Object.keys(FILM_SOURCES) as FilmLang[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => switchLang(k)}
                    aria-pressed={lang === k}
                    className={`rounded-full px-4 py-2 text-[13px] font-medium transition-colors ${
                      lang === k
                        ? "bg-[#1E5BD6] text-white"
                        : "text-[#9FB0C0] hover:text-white"
                    }`}
                  >
                    <span dir={k === "ar" ? "rtl" : "ltr"}>{FILM_SOURCES[k].nativeLabel}</span>
                  </button>
                ))}
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-2">
                {["4K master", "24 fps", "2:02", "EN · EG-AR"].map((chip) => (
                  <span
                    key={chip}
                    className="rounded-full border border-white/10 px-3 py-1 font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#7A8CA6]"
                  >
                    {chip}
                  </span>
                ))}
              </div>

              <a
                href={src.download}
                download
                className="mt-6 inline-flex items-center gap-2 text-[13.5px] font-medium text-[#3FA9FF] transition-colors hover:text-[#5FCBFF]"
              >
                <Download className="h-4 w-4" aria-hidden />
                Download the 4K master
                <span dir={lang === "ar" ? "rtl" : "ltr"} className="text-[#5A6B85]">
                  ({lang === "ar" ? "العربية" : "English"})
                </span>
              </a>
            </motion.div>
          </div>

          {/* ── Right — the player card ───────────────────────────────── */}
          <motion.div
            initial={{ opacity: 0, y: reduce ? 0 : 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.6, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
          >
            <div className="group relative overflow-hidden rounded-2xl border border-white/10 bg-[#050B1A] shadow-[0_24px_60px_-24px_rgba(0,0,0,0.5)]">
              <video
                ref={videoRef}
                key={lang}
                className="aspect-video w-full object-cover"
                poster={src.poster}
                preload="none"
                playsInline
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onEnded={() => setPlaying(false)}
              >
                <source src={src.video} type="video/mp4" />
                <track
                  kind="subtitles"
                  src={`/film/sgtx-film-${lang}.vtt`}
                  srcLang={lang}
                  label={lang === "ar" ? "العربية" : "English"}
                />
                Your browser does not support embedded video.
              </video>

              {/* Poster overlay — click to play */}
              {!playing && (
                <button
                  type="button"
                  onClick={start}
                  aria-label={
                    lang === "ar"
                      ? "شغّل فيلم إس جي تي إكس"
                      : "Play the SGTX brand film"
                  }
                  className="absolute inset-0 flex items-center justify-center bg-[#050B1A]/35 transition-colors hover:bg-[#050B1A]/20"
                >
                  <span className="flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-[#1E5BD6] to-[#3FA9FF] text-white shadow-[0_12px_32px_rgba(30,91,214,0.5)] transition-transform duration-300 group-hover:scale-105 sm:h-24 sm:w-24">
                    <Play className="ml-1 h-8 w-8 sm:h-9 sm:w-9" aria-hidden />
                  </span>
                  <span className="absolute bottom-5 flex items-center gap-2 rounded-full bg-[#050B1A]/80 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.18em] text-white/85 backdrop-blur">
                    <Film className="h-3.5 w-3.5" aria-hidden />
                    {lang === "ar" ? "شغّل الفيلم · 2:02" : "Play the film · 2:02"}
                  </span>
                </button>
              )}

              {/* Corner watermark while on poster */}
              {!playing && (
                <div className="pointer-events-none absolute right-5 top-5 font-mono text-[11px] tracking-[0.34em] text-white/60">
                  SGTX
                </div>
              )}
            </div>

            <p className="mt-4 text-center font-mono text-[11px] uppercase tracking-[0.16em] text-[#5A6B85]">
              {lang === "ar"
                ? "فيلم إس جي تي إكس · سرد باللهجة المصرية"
                : "SGTX brand film · English narration"}
            </p>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
