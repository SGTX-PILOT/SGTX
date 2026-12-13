# Explore Portals — UI Flash Audit & Fix (2026-12-03)

**Reported defect:** pressing "Explore Portals" (sgtx.vercel.app) "opens a
different UI, then in a few seconds it goes to another UI."

## Root cause (browser-audited)

The 24 portal dashboard/workflow components rendered inside the
PortalLauncher modal used landing-page **scroll-reveal** animations
(framer-motion `whileInView`, initial `opacity: 0`, IntersectionObserver,
staggered delays). Inside a freshly-opened modal the observer fires late, so
the modal first appeared as a shell with ONLY the centered "Open Interactive
Dashboard" button (heading + card grid invisible at opacity 0), then the full
preview UI popped in seconds later (longer on cold cache while per-portal
chunks downloaded). Video evidence: `explore-portals-transition.webm`,
`precise-timeline.webm`; frames `02-after-click-immediate.png` (blank state,
63 KB) vs `03-after-1s.png` (settled, 112 KB).

## Fix (commit ad62393b)

1. `portal-dashboard-*.tsx` / `portal-workflow-*.tsx` — `whileInView` →
   `animate` (mount animation), 88 dead `viewport` props removed.
2. `SectionHeading` — opt-in `instant` prop (mount animation) for the 23
   portal call sites; landing sections keep scroll-reveal.
3. `page.tsx` — preload the default portal (Buyer #1) chunk on idle, removing
   the "Loading portal…" phase from the main click path.

## Evidence files

| File | What it shows |
|---|---|
| `01-landing-initial.png` … `05-after-6s.png` | Original bug repro on production (pre-fix): landing → blank shell w/ lone button → settled preview |
| `explore-portals-transition.webm` | Video of the original repro |
| `t1-…png`–`t10-…png`, `precise-timeline.webm` | Rapid-frame timeline pinning the blank phase (~0.4 s warm cache; seconds on cold cache) |
| `local-01-landing.png`, `local-fix-t*.png`, `local-2nd-t*.png` | Local dev verification post-fix: first open = spinner (dev on-demand compile) → full content; second open = full content immediately |
| `local-fixed-transition.webm` | Video of the local post-fix transition |
| `local-seller-portal.png`, `local-seller-workflow.png` | Portal switch + Workflow mode toggle render fully |
| `local-mobile-launcher.png` | Mobile (390px) launcher renders correctly |
| `prod-fixed-01-landing.png`, `prod-fix-t*.png` | Production post-fix — NOTE: `prod-fix-t1.png` still shows the old blank state because the browser session reused stale cached chunks; chunk-set comparison confirmed the domain already served the new build |
| `prod-fixed-02-landing-fresh.png`, `prod2-t*.png`, `prod2-2nd-t*.png`, `prod-fixed2.webm` | Production post-fix on a cache-busted fresh load: content fades in coherently with the modal; second open shows full content immediately |
| `prod2-lsp-portal.png` | Portal switching on production renders fully |

## Verification result

- Production serves `ad62393b` (confirmed: identical immutable-chunk set vs
  the deployment's URL).
- Fresh load, first open: modal opens with kicker/heading/description/cards
  fading in together — **no blank intermediate UI, no spinner** (preload).
- Second open: full content in the first captured frame (~0.25 s).
- Portal switch (LSP): fully rendered. Mobile path: fully rendered.
- Zero console/page errors on local and production.
- Cosmetic observation (pre-existing, out of scope): the preview components'
  dark-theme headings/descriptions are low-contrast inside the light rebrand
  theme — visible both before and after this fix; no regression.
