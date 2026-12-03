import { brand } from "@/lib/brand";
import { cn } from "@/lib/cn";

/**
 * Ledgerly mark — a navy tile with a green "ledger lines + rising bar" glyph.
 * Purely geometric so it stays crisp at any size (also used by the icons script).
 */
export function Logo({ size = 32, className, mono = false }: { size?: number; className?: string; mono?: boolean }) {
  return (
    <span
      className={cn("inline-flex shrink-0 items-center justify-center rounded-[26%] shadow-sm", className)}
      style={{
        width: size,
        height: size,
        background: mono ? "var(--green)" : "#101C2C",
      }}
      aria-hidden
    >
      <svg width={size * 0.62} height={size * 0.62} viewBox="0 0 24 24" fill="none">
        <rect x="3" y="4" width="18" height="4.6" rx="1.6" fill={mono ? "#fff" : "#168568"} />
        <rect x="3" y="11" width="11.5" height="3.4" rx="1.5" fill={mono ? "rgba(255,255,255,0.75)" : "rgba(255,255,255,0.9)"} />
        <path
          d="M13.5 19.2 17 15.4l2.4 2 2.1-3.6"
          stroke={mono ? "#fff" : "#168568"}
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect x="3" y="17" width="7.4" height="3.4" rx="1.5" fill={mono ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.55)"} />
      </svg>
    </span>
  );
}

export function Wordmark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <Logo size={size} />
      <span
        className="font-semibold tracking-tight text-[var(--text)]"
        style={{ fontSize: size * 0.56 }}
      >
        {brand.name}
      </span>
    </span>
  );
}
