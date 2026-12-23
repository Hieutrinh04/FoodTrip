import { useId } from 'react'

const route = 'M22 142 C70 68 164 82 160 126 C156 171 80 142 144 84 C189 43 257 50 310 93'

// The mask reveals the dashes at the same speed as the plane.
export default function JourneyTrail({ className }) {
  const mask = useId()
  return <svg aria-hidden="true" viewBox="0 0 350 180" className={`ft-journey ${className}`} fill="none">
    <defs>
      <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="350" height="180">
        <path d={route} pathLength="1" className="ft-journey-ink" stroke="white" strokeWidth="6" strokeDasharray="1 1" />
      </mask>
    </defs>
    <circle cx="22" cy="142" r="7" stroke="currentColor" strokeWidth="2" />
    <circle cx="22" cy="142" r="3" fill="currentColor" />
    <path d={route} mask={`url(#${mask})`} stroke="currentColor" strokeWidth="2.5" strokeDasharray="5 8" strokeLinecap="round" />
    <g className="ft-journey-plane" style={{offsetPath:`path('${route}')`}}>
      <path d="M17 0 Q16 -3 9 -3 L4 -3 -5 -15 -9 -15 -5 -3 -12 -2 -16 -7 -18 -7 -16 0 -18 7 -16 7 -12 2 -5 3 -9 15 -5 15 4 3 9 3 Q16 3 17 0Z" fill="currentColor" />
    </g>
    <g transform="translate(310 93)">
      <ellipse rx="14" ry="5" className="ft-journey-ring" stroke="currentColor" strokeWidth="2" />
      <g className="ft-journey-pin">
        <path d="M0 0 C-6 -8 -17 -18 -17 -28 A17 17 0 1 1 17 -28 C17 -18 6 -8 0 0Z" fill="#e6511d" stroke="white" strokeWidth="2.5" />
        <circle cy="-28" r="6" fill="white" />
      </g>
    </g>
  </svg>
}
