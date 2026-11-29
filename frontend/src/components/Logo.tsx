import { useId } from "react";

/**
 * MedSync logo — recreation of the official mark: a rounded medical cross
 * in a navy→teal gradient with a white heartbeat pulse line across it and
 * an orbit swoosh wrapping diagonally. Wordmark: "Med" + "Sync" (teal).
 */
export default function Logo({
  size = 36,
  showWordmark = true,
  className = "",
}: {
  size?: number;
  showWordmark?: boolean;
  className?: string;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const crossId = `ms-cross-${uid}`;
  const swooshId = `ms-swoosh-${uid}`;
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        role="img"
        aria-label="MedSync"
        className="shrink-0"
      >
        <defs>
          <linearGradient id={crossId} gradientUnits="userSpaceOnUse" x1="10" y1="10" x2="54" y2="54">
            <stop offset="0%" stopColor="#0A2F6B" />
            <stop offset="55%" stopColor="#00B4A6" />
            <stop offset="100%" stopColor="#14C8CC" />
          </linearGradient>
          <linearGradient id={swooshId} gradientUnits="userSpaceOnUse" x1="6" y1="50" x2="58" y2="14">
            <stop offset="0%" stopColor="#14C8CC" />
            <stop offset="100%" stopColor="#7FE7DC" />
          </linearGradient>
        </defs>
        {/* Orbit swoosh (behind the cross, sweeping diagonally) */}
        <ellipse
          cx="32"
          cy="32"
          rx="27"
          ry="11.5"
          transform="rotate(-24 32 32)"
          fill="none"
          stroke={`url(#${swooshId})`}
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeDasharray="96 34"
          strokeDashoffset="-14"
        />
        {/* Rounded medical cross */}
        <rect x="24" y="9" width="16" height="46" rx="6" fill={`url(#${crossId})`} />
        <rect x="9" y="24" width="46" height="16" rx="6" fill={`url(#${crossId})`} />
        {/* Heartbeat pulse line */}
        <polyline
          points="11,32 24,32 28,24.5 33,40 37,27.5 40,32 53,32"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {showWordmark && (
        <span className="font-display font-bold tracking-tight text-paper" style={{ fontSize: Math.max(14, size * 0.55), lineHeight: 1 }}>
          Med<span className="text-teal-bright">Sync</span>
        </span>
      )}
    </span>
  );
}
