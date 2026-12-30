export function Logo({ name, avatar, size = 36, mood = "" }: { name: string; avatar?: string; size?: number; mood?: "" | "working" | "thinking" | "listening" }) {
  if (avatar) {
    return <img className={`bot-avatar ${mood}`} src={avatar} alt="" width={size} height={size} />;
  }
  return (
    <svg className={`bot-logo ${mood}`} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect x="2" y="2" width="60" height="60" rx="18" fill="var(--gold)" />
      <circle cx="24" cy="30" r="10" fill="#1a1408" />
      <circle cx="42" cy="30" r="10" fill="#fff8ea" />
      <circle cx="24" cy="30" r="3.2" fill="#fff8ea" />
      <circle cx="42" cy="30" r="3.2" fill="#1a1408" />
      <path d="M20 46c6 6 18 6 24 0" fill="none" stroke="#1a1408" strokeWidth="3" strokeLinecap="round" />
      <title>{name}</title>
    </svg>
  );
}
