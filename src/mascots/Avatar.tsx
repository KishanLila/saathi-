import type { Helper } from "./cast";

export function Avatar({ helper, size = 36, walking = false }: { helper: Helper; size?: number; walking?: boolean }) {
  return (
    <svg className={`avatar ${walking ? "walking" : ""}`} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <ellipse cx="32" cy="56" rx="16" ry="4" fill="rgba(0,0,0,.28)" />
      <g className="avatar-body">
        <circle cx="32" cy="30" r="20" fill={helper.color} stroke="rgba(20,16,10,.45)" strokeWidth="1.6" />
        <circle cx="32" cy="30" r="20" fill="url(#shine)" opacity=".25" />
        <circle cx="24" cy="28" r="3.2" fill="#1a1d22" />
        <circle cx="40" cy="28" r="3.2" fill="#1a1d22" />
        <circle cx="25" cy="27" r="1" fill="#fff" />
        <circle cx="41" cy="27" r="1" fill="#fff" />
        <path d="M24 38c3 4 13 4 16 0" fill="none" stroke="#1a1d22" strokeWidth="2" strokeLinecap="round" />
        <circle cx="18" cy="34" r="3" fill={helper.accent} opacity=".8" />
        <circle cx="46" cy="34" r="3" fill={helper.accent} opacity=".8" />
        {helper.id === "nova" && <path d="M32 8l2 5h5l-4 3 1.5 5L32 18l-4.5 3 1.5-5-4-3h5z" fill={helper.accent} />}
        {helper.id === "mailo" && <rect x="24" y="8" width="16" height="10" rx="2" fill={helper.accent} />}
        {helper.id === "tika" && <circle cx="32" cy="12" r="6" fill="none" stroke={helper.accent} strokeWidth="2" />}
        {helper.id === "scout" && <circle cx="44" cy="14" r="5" fill="none" stroke={helper.accent} strokeWidth="2" />}
        {helper.id === "bolt" && <path d="M34 6l-8 12h7l-3 10 12-14h-7z" fill={helper.accent} />}
        {helper.id === "pixel" && <rect x="22" y="8" width="20" height="8" rx="2" fill={helper.accent} />}
      </g>
      <g className="avatar-legs">
        <rect x="24" y="48" width="5" height="8" rx="2" fill={helper.color} />
        <rect x="35" y="48" width="5" height="8" rx="2" fill={helper.color} />
      </g>
    </svg>
  );
}
