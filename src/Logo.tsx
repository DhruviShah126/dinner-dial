// DD monogram: a solid D and an open "dial" D with a pointer.
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={(size * 72) / 64} height={size} viewBox="0 0 72 64" role="img" aria-label="Dinner Dial">
      <path d="M6 8h12a24 24 0 0 1 0 48H6z" fill="var(--accent)" />
      <path d="M36 8h8a24 24 0 0 1 0 48h-8z" fill="none" stroke="var(--primary)" strokeWidth="6" />
      <path d="M44 32l10-10" stroke="var(--primary)" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}
