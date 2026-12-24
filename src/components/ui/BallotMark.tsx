/** Circle of a ballot paper; the cross is drawn by CSS when the row is focused or `on` is set. */
export function BallotMark({ on = false, className = 'size-8' }: { on?: boolean; className?: string }) {
  return (
    <svg className={`ballot shrink-0 ${className}`} viewBox="0 0 48 48" data-on={on} aria-hidden="true">
      <circle cx="24" cy="24" r="20" />
      <path d="M13 12 L35 37" />
      <path d="M36 11 L12 36" />
    </svg>
  );
}
