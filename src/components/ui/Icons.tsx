const PATHS = {
  back: 'M15 4 L6 12 L15 20', pause: 'M8 5 V19 M16 5 V19', full: 'M4 9 V4 H9 M15 4 H20 V9 M20 15 V20 H15 M9 20 H4 V15', small: 'M9 4 V9 H4 M20 9 H15 V4 M15 20 V15 H20 M4 15 H9 V20',
  sound: 'M4 9 H8 L13 5 V19 L8 15 H4 Z M16.5 9 Q18.5 12 16.5 15 M19 6.5 Q22.5 12 19 17.5', mute: 'M4 9 H8 L13 5 V19 L8 15 H4 Z M17 9.5 L22 14.5 M22 9.5 L17 14.5',
  play: 'M7 5 L19 12 L7 19 Z', next: 'M5 5 L15 12 L5 19 Z M19 5 V19', skip: 'M4 5 L12 12 L4 19 Z M12 5 L20 12 L12 19 Z',
  lock: 'M7 11 V8 A5 5 0 0 1 17 8 V11 M5 11 H19 V20 H5 Z', spin: 'M4 12 A8 8 0 0 1 18 6.5 M20 12 A8 8 0 0 1 6 17.5 M18 3 V7 H14 M6 21 V17 H10',
} as const;
export function Icon({ name, className = 'size-6' }: { name: keyof typeof PATHS; className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>;
}
