import Link from "next/link";
import { cn } from "@/lib/utils";

/** Original VOXCAREER mark: a rising voice-bar glyph inside a soft tile. */
export function Logo({ className }: { className?: string }) {
  return (
    <Link href="/" className={cn("group inline-flex items-center gap-2.5 rounded-md", className)} aria-label="VOXCAREER home">
      <span className="grid size-7 place-items-center rounded-lg bg-foreground text-background transition-transform group-hover:scale-105">
        <svg viewBox="0 0 16 16" className="size-4" aria-hidden>
          {[3, 6, 9, 12].map((x, i) => (
            <rect key={x} x={x - 1} y={11 - [3, 6, 9, 5][i]} width="2" height={[3, 6, 9, 5][i] + 2} rx="1"
              fill={i === 2 ? "var(--ember)" : "currentColor"} />
          ))}
        </svg>
      </span>
      <span className="text-[0.82rem] font-semibold tracking-[0.18em]">VOXCAREER</span>
    </Link>
  );
}

export function Eyebrow({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={cn("inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground", className)}>
      <span className="size-1.5 rounded-full bg-ember" />
      {children}
    </p>
  );
}

export function PageHeader({ eyebrow, title, description, actions }: {
  eyebrow?: string; title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 border-b border-border pb-8 md:flex-row md:items-end md:justify-between">
      <div className="space-y-3">
        {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        <h1 className="text-3xl font-medium md:text-4xl">{title}</h1>
        {description && <p className="max-w-2xl text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ icon, title, description, action }: {
  icon: React.ReactNode; title: string; description: string; action?: React.ReactNode;
}) {
  return (
    <div className="grain flex flex-col items-center rounded-2xl border border-dashed border-border px-6 py-20 text-center">
      <div className="mb-5 grid size-12 place-items-center rounded-full border border-border bg-card text-ember">{icon}</div>
      <h2 className="text-xl font-medium">{title}</h2>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">{description}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function Card({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("rounded-2xl border border-border bg-card p-6", className)} {...props} />;
}

export const ELEVENLABS_URL = "https://elevenlabs.io";

/** Attribution pill. Text only: no authorized ElevenLabs logo asset ships with this repo, so none is drawn. */
export function PoweredByElevenLabs({ className }: { className?: string }) {
  return (
    <a href={ELEVENLABS_URL} target="_blank" rel="noopener noreferrer"
      className={cn("inline-flex items-center gap-2 rounded-full border border-border bg-card/70 px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:border-ember/40 hover:text-foreground", className)}>
      <span className="size-1.5 rounded-full bg-ember" aria-hidden />
      Powered by <span className="font-semibold tracking-tight text-foreground">ElevenLabs</span>
      <span className="sr-only">(opens elevenlabs.io in a new tab)</span>
    </a>
  );
}

/** VOXCAREER × ElevenLabs lockup: our own mark, then ElevenLabs as plain text (never a redrawn logo). */
export function IntegrationLockup({ className }: { className?: string }) {
  return (
    <div className={cn("inline-flex items-center gap-4 sm:gap-5", className)}>
      <Logo />
      <span className="text-lg font-light text-muted-foreground/70" aria-hidden>×</span>
      <span className="flex flex-col leading-none">
        <span className="text-[0.95rem] font-semibold tracking-tight">ElevenLabs</span>
        <span className="mt-1 text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Conversational AI</span>
      </span>
    </div>
  );
}
