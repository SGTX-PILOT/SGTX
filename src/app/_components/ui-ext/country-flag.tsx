"use client";

/**
 * CountryFlag — renders an inline country flag next to a country name / code.
 *
 * Used in:
 *   - POL (Port of Loading) and POD (Port of Discharge) fields across
 *     air-freight / roro / fcl / lcl surfaces
 *   - Anywhere a country or country-code reference appears in a dashboard:
 *     buyer Smart Inbox, active trades, sanctions screens, etc.
 *
 * Default render path: an `<img>` from flagcdn.com (CC-BY 4.0 SVG/PNG CDN).
 * If the image fails to load (e.g. offline / blocked / territory without a
 * flag in the CDN), we transparently fall back to the Unicode regional
 * indicator emoji (`🇪🇬`) which works on macOS, iOS, Android, modern Windows
 * 11 + most Linux desktops.
 *
 * Set `fallbackEmoji={true}` to skip the image entirely and render just the
 * Unicode emoji (useful for compact table cells, list items, dropdowns).
 *
 * Sizing:
 *   xs → 16px (table rows, dropdowns, inline list items)
 *   sm → 24px (default — most cards / surfaces)
 *   md → 32px (hero cards / detail headers)
 *   lg → 48px (large detail panels)
 */

import { useState } from "react";
import {
  getFlagByAlpha2,
  getFlagByAlpha3,
  getFlagUrl,
  type CountryFlag as CountryFlagData,
} from "@/lib/sgtx/reference-data/country-flags";

export interface CountryFlagProps {
  /** ISO alpha-2 — "EG". Use either this or `alpha3`. */
  alpha2?: string;
  /** ISO alpha-3 — "EGY" (alternative input). */
  alpha3?: string;
  /** Visual size. xs=16, sm=24, md=32, lg=48 (default "sm"). */
  size?: "xs" | "sm" | "md" | "lg";
  /** Append the country name after the flag (e.g. "🇪🇬 Egypt"). */
  showName?: boolean;
  /** Append the alpha-2 code after the flag (e.g. "🇪🇬 EG"). */
  showCode?: boolean;
  /** Extra Tailwind classes on the wrapping span. */
  className?: string;
  /** Render the Unicode emoji instead of the flagcdn image. Default false. */
  fallbackEmoji?: boolean;
}

const SIZE_PX: Record<NonNullable<CountryFlagProps["size"]>, number> = {
  xs: 16,
  sm: 24,
  md: 32,
  lg: 48,
};

// Maps to a flagcdn PNG width. We round UP to the next available CDN size
// (16, 32, 48, 64) so we always pull a sharp image even on retina displays.
function resolveImgPx(size: "xs" | "sm" | "md" | "lg"): number {
  const px = SIZE_PX[size];
  if (px <= 16) return 16;
  if (px <= 32) return 32;
  if (px <= 48) return 48;
  return 64;
}

export function CountryFlag({
  alpha2,
  alpha3,
  size = "sm",
  showName = false,
  showCode = false,
  className = "",
  fallbackEmoji = false,
}: CountryFlagProps) {
  // Resolve alpha2 from either input + look up the full flag record (if any).
  const resolvedAlpha2 = (() => {
    if (alpha2) return alpha2.toUpperCase();
    if (alpha3) return getFlagByAlpha3(alpha3)?.alpha2 ?? "";
    return "";
  })();
  const record: CountryFlagData | undefined = resolvedAlpha2
    ? getFlagByAlpha2(resolvedAlpha2)
    : undefined;

  // Local fallback state — flipped true if the <img> fails to load (e.g.
  // network blocked, or flagcdn doesn't have the requested territory).
  const [imgFailed, setImgFailed] = useState(false);

  const px = SIZE_PX[size];
  const imgPx = resolveImgPx(size);
  const emoji = record?.emoji ?? "🏳️";
  const displayName = record?.name ?? alpha2 ?? alpha3 ?? "";
  const alt = `${emoji} ${resolvedAlpha2 || displayName}`;

  // Inline-flex wrapper so the flag image / emoji + optional text sit on the
  // same baseline as surrounding text without breaking line-height.
  const wrapperCls = `inline-flex items-center gap-1.5 align-middle whitespace-nowrap ${className}`;

  // --- Render: emoji-only mode (forced via prop, or auto-fallback on img error)
  if (fallbackEmoji || imgFailed || !resolvedAlpha2) {
    return (
      <span className={wrapperCls} role="img" aria-label={alt} title={displayName}>
        <span style={{ fontSize: `${Math.round(px * 0.85)}px`, lineHeight: 1 }}>
          {emoji}
        </span>
        {showName && displayName ? (
          <span className="text-foreground">{displayName}</span>
        ) : null}
        {showCode && resolvedAlpha2 ? (
          <span className="text-muted-foreground text-[0.8em] uppercase tracking-wide">
            {resolvedAlpha2}
          </span>
        ) : null}
      </span>
    );
  }

  // --- Render: image mode (default)
  const imgSrc = getFlagUrl(resolvedAlpha2, imgPx as 16 | 32 | 48 | 64 | "svg" | undefined);
  return (
    <span className={wrapperCls}>
      <img
        src={imgSrc}
        alt={alt}
        title={displayName}
        width={px}
        height={Math.round(px * 0.75)}
        loading="lazy"
        decoding="async"
        onError={() => setImgFailed(true)}
        style={{
          width: px,
          height: "auto",
          aspectRatio: "4 / 3",
          display: "inline-block",
          borderRadius: 2,
          boxShadow: "0 0 0 1px rgba(0,0,0,0.06)",
        }}
      />
      {showName && displayName ? (
        <span className="text-foreground">{displayName}</span>
      ) : null}
      {showCode && resolvedAlpha2 ? (
        <span className="text-muted-foreground text-[0.8em] uppercase tracking-wide">
          {resolvedAlpha2}
        </span>
      ) : null}
    </span>
  );
}

export default CountryFlag;
