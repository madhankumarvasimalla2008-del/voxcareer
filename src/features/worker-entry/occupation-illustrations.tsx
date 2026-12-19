import type { OccupationId } from "./translations";

/** Crisp, recognizable trade illustrations using the existing VOXCAREER palette. */
export function OccupationIllustration({ id, className = "size-10" }: { id: OccupationId; className?: string }) {
  switch (id) {
    case "mechanic":
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <circle cx="14" cy="33" r="7" stroke="currentColor" strokeWidth="2.4" />
          <circle cx="34" cy="33" r="7" stroke="currentColor" strokeWidth="2.4" />
          <path d="M14 33l7-12h9l4 12M20 21l-3-5h-4M27 21l3-6h5" stroke="var(--ember)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "electrician":
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path d="M27 8L14 26h9l-2 14 13-18h-9l2-14z" stroke="var(--ember)" strokeWidth="2.4" strokeLinejoin="round" />
          <circle cx="24" cy="24" r="18" stroke="currentColor" strokeWidth="2" strokeDasharray="4 4" />
        </svg>
      );
    case "plumber":
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path d="M10 18h14v12h14" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M20 12h8M24 12v6" stroke="var(--ember)" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M38 35c0 2.5-2 4.5-4 4.5s-4-2-4-4.5c0-2.2 4-6.5 4-6.5s4 4.3 4 6.5z" fill="var(--ember)" />
        </svg>
      );
    case "carpenter":
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path d="M11 33l20-20 6 6-20 20H11v-6z" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M26 18l6 6M14 36l4-4" stroke="var(--ember)" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case "welder":
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <rect x="12" y="10" width="24" height="28" rx="6" stroke="currentColor" strokeWidth="2.4" />
          <rect x="17" y="16" width="14" height="8" rx="2" fill="var(--ember)" fillOpacity="0.25" stroke="var(--ember)" strokeWidth="2" />
          <path d="M24 31v-3M19 33l2-2M29 33l-2-2" stroke="var(--ember)" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case "painter":
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <rect x="10" y="10" width="24" height="10" rx="3" stroke="currentColor" strokeWidth="2.4" />
          <path d="M34 15h4v9l-14 4v10" stroke="var(--ember)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="21" y="34" width="6" height="6" rx="1.5" stroke="currentColor" strokeWidth="2.2" />
        </svg>
      );
    case "driver":
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <circle cx="24" cy="24" r="15" stroke="currentColor" strokeWidth="2.6" />
          <circle cx="24" cy="24" r="4" stroke="var(--ember)" strokeWidth="2.4" />
          <path d="M10 22h10M28 22h10M24 28v11" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case "tailor":
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <circle cx="15" cy="33" r="5" stroke="currentColor" strokeWidth="2.4" />
          <circle cx="33" cy="33" r="5" stroke="currentColor" strokeWidth="2.4" />
          <path d="M18 29l15-17M30 29L15 12" stroke="var(--ember)" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
  }
}
