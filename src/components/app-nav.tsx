"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { AudioLines, ClipboardList, FileText, Globe, Hand, LayoutDashboard, Mic, Search, UserRound } from "lucide-react";
import { Logo } from "./brand";
import { ThemeToggle } from "./theme";
import { languageLabel } from "@/lib/demo-data";
import { useCareer } from "@/lib/store";
import { cn } from "@/lib/utils";

export const APP_LINKS = [
  { href: "/interview", label: "Interview", icon: Mic },
  { href: "/find-work", label: "Find work", short: "Find", icon: AudioLines },
  { href: "/profile", label: "Profile", icon: UserRound },
  { href: "/resume", label: "Resume", icon: FileText },
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/jobs", label: "Jobs", icon: Search },
  { href: "/applications", label: "Applications", short: "Applied", icon: ClipboardList },
  { href: "/worker", label: "Worker Hub", short: "Hub", icon: Hand },
];

export function AppNav() {
  const path = usePathname();
  const { prefs, profile } = useCareer();
  const initials = (profile?.personal.name || prefs.name || "You")
    .split(" ").map((s) => s[0]).join("").slice(0, 2).toUpperCase();

  return (
    <>
    <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-6 px-4 md:px-6">
        <Logo />
        <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
          {APP_LINKS.map(({ href, label }) => {
            const active = path.startsWith(href);
            return (
              <Link key={href} href={href}
                className={cn("relative rounded-full px-3.5 py-1.5 text-sm transition-colors",
                  active ? "text-foreground" : "text-muted-foreground hover:text-foreground")}>
                {active && (
                  <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-full bg-secondary"
                    transition={{ type: "spring", stiffness: 400, damping: 34 }} />
                )}
                <span className="relative">{label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <span className="hidden items-center gap-1.5 rounded-full border border-border px-3 py-1 text-xs text-muted-foreground sm:inline-flex">
            <Globe className="size-3.5" /> {languageLabel(prefs.language)}
          </span>
          <ThemeToggle />
          <span className="grid size-8 place-items-center rounded-full bg-secondary text-xs font-medium" aria-label="Account">
            {initials}
          </span>
        </div>
      </div>
    </header>
      {/* Mobile tab bar — outside the header: backdrop-filter would trap `fixed` */}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-background/95 backdrop-blur md:hidden" aria-label="Main mobile">
        {APP_LINKS.map(({ href, label, short, icon: Icon }) => (
          <Link key={href} href={href} aria-label={label}
            className={cn("flex min-w-0 flex-auto flex-col items-center gap-1 py-2.5 text-[10px] sm:text-[11px]",
              path.startsWith(href) ? "text-ember" : "text-muted-foreground")}>
            <Icon className="size-5" /> <span className="max-w-full truncate">{short ?? label}</span>
          </Link>
        ))}
      </nav>
    </>
  );
}
