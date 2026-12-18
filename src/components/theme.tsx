"use client";

import { useSyncExternalStore } from "react";
import { ThemeProvider as NextThemes, useTheme } from "next-themes";
import { Monitor, Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

/** next-themes: class on <html>, saved to localStorage, applied by an inline script before paint (no flash). */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemes attribute="class" defaultTheme="dark" enableSystem themes={["light", "dark"]}>
      {children}
    </NextThemes>
  );
}

const noop = () => () => {};
/** false during SSR and hydration, true after: avoids rendering a theme guess the server couldn't know. */
const useMounted = () => useSyncExternalStore(noop, () => true, () => false);

/** Sun/moon switch. Icons swap with CSS (`dark:`), so server and client markup match. */
export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <button
      type="button"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
      aria-label="Toggle light and dark theme"
      title="Toggle light and dark theme"
      className={cn(
        "relative grid size-8 shrink-0 place-items-center rounded-full border border-border text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground",
        className,
      )}
    >
      <Sun className="size-4 dark:hidden" aria-hidden />
      <Moon className="hidden size-4 dark:block" aria-hidden />
    </button>
  );
}

const OPTIONS = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

/** Light / Dark / System radio group (dashboard). Arrow keys move between options, like any radio group. */
export function ThemeSelect({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  const current = useMounted() ? theme : undefined;
  return (
    <div role="radiogroup" aria-label="Appearance" className={cn("inline-flex rounded-full border border-border bg-card p-0.5", className)}>
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const on = current === value;
        return (
          <label key={value}
            className={cn("relative inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring",
              on ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground")}>
            <input type="radio" name="theme" value={value} checked={on} onChange={() => setTheme(value)} className="sr-only" />
            <Icon className="size-3.5" aria-hidden /> {label}
          </label>
        );
      })}
    </div>
  );
}
