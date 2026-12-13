"use client"

// Fresh build: the root layout mounts next-themes' ThemeProvider
// (src/components/providers.tsx), so the toaster follows the live theme
// through useTheme() — standard shadcn/ui wiring.
import { Toaster as Sonner, ToasterProps } from "sonner"
import { useTheme } from "next-themes"

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "dark" } = useTheme()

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
