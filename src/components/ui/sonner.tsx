"use client"

// UNIFIED THEME (2026-11-21): this toaster now follows the SGTX app theme
// (src/components/sgtx/ThemeProvider) instead of next-themes — the app never
// mounts next-themes' provider, so the old useTheme() always returned
// "system" and the root layout had to hardcode theme="dark" to compensate
// (mismatched dark toasts on the light app). Rendering this component inside
// <ThemeProvider> makes toasts match the live theme in both modes.
import { Toaster as Sonner, ToasterProps } from "sonner"
import { useTheme } from "@/components/sgtx/ThemeProvider"

const Toaster = ({ ...props }: ToasterProps) => {
  // Falls back to "light" (the SGTX default) when rendered outside the
  // provider — same default as ThemeProvider's context.
  const { theme } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
        } as React.CSSProperties
      }
      {...props}
    />
  )
}

export { Toaster }
