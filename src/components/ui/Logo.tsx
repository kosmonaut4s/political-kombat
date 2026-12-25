import { useId } from 'react';

/** Own word mark: the O of KOMBAT is the circle of a ballot paper with a cross in it. */
export function Logo({ className = '', ...rest }: { className?: string; 'data-edge'?: string }) {
  const id = useId(), font = { fontFamily: "'Barlow Condensed', 'Arial Narrow', sans-serif", fontWeight: 800, fontStyle: 'italic' } as const;
  return (
    <svg className={className} viewBox="0 0 1000 418" role="img" aria-label="Political Kombat" {...rest}>
      <defs>
        <linearGradient id={`${id}m`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#fffdf6" /><stop offset=".42" stopColor="#d3d2cd" /><stop offset=".52" stopColor="#82858d" /><stop offset=".6" stopColor="#e6e3d9" /><stop offset="1" stopColor="#9b9ea6" /></linearGradient>
        <linearGradient id={`${id}r`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#ff4a50" /><stop offset="1" stopColor="#8d0f19" /></linearGradient>
      </defs>
      <text x="58" y="122" fontSize="140" letterSpacing="15.5" fill={`url(#${id}m)`} style={font}>POLITICAL</text>
      <g transform="skewX(-12)">
        <rect x="70" y="140" width="905" height="6" fill="#0c0c0e" stroke="#4a4d55" strokeWidth="1" />
        <rect x="70" y="147" width="905" height="6" fill="#d3222f" />
        <rect x="70" y="154" width="905" height="6" fill="#e2b13c" />
      </g>
      <g style={font} fontSize="318">
        <g fill="#7c0d16" transform="translate(7 8)"><text x="8" y="396">K</text><text x="356" y="396" letterSpacing="2">MBAT</text></g>
        <g fill={`url(#${id}m)`} stroke="#d3222f" strokeWidth="3.5" paintOrder="stroke"><text x="8" y="396">K</text><text x="356" y="396" letterSpacing="2">MBAT</text></g>
      </g>
      <g transform="translate(258 288) skewX(-10)">
        <circle r="88" fill="none" stroke="#7c0d16" strokeWidth="25" transform="translate(7 8)" />
        <circle r="88" fill="none" stroke="#d3222f" strokeWidth="27" />
        <circle r="88" fill="none" stroke={`url(#${id}m)`} strokeWidth="21" />
        <path d="M-66 -92 Q-8 -8 74 84 L58 98 Q-26 14 -84 -76 Z" fill={`url(#${id}r)`} stroke="#fff" strokeOpacity=".25" strokeWidth="1.5" />
        <path d="M86 -104 Q6 -14 -78 88 L-98 70 Q-14 -34 66 -118 Z" fill={`url(#${id}r)`} stroke="#fff" strokeOpacity=".25" strokeWidth="1.5" />
      </g>
    </svg>
  );
}
