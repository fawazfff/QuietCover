export default function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="QuietCover" className="shrink-0 rounded-lg">
      <rect width="64" height="64" rx="10" fill="#0B0E11" />
      <circle cx="32" cy="7" r="2.2" fill="#F0B90B" />
      <rect x="31.2" y="8" width="1.6" height="4" fill="#F0B90B" />
      <path d="M8 31 A25 25 0 0 1 56 31 A8.5 8.5 0 0 0 40 31 A8.5 8.5 0 0 0 32 30.2 A8.5 8.5 0 0 0 24 31 A8.5 8.5 0 0 0 8 31 Z" fill="#F0B90B" />
      <rect x="31.4" y="13" width="1.2" height="17" fill="#0B0E11" />
      <path d="M23 42 v-3 a9 9 0 0 1 18 0 v3 h-4.5 v-3 a4.5 4.5 0 0 0 -9 0 v3 Z" fill="#F0B90B" />
      <rect x="19" y="41" width="26" height="16" rx="3.5" fill="#F0B90B" />
      <circle cx="32" cy="47.5" r="3" fill="#0B0E11" />
      <path d="M30.6 49.5 h2.8 l0.9 4.5 h-4.6 Z" fill="#0B0E11" />
    </svg>
  );
}
