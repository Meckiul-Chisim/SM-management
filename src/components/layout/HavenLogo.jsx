import { useId } from 'react'

// The MultiPublish mark: a glowing gradient "M" ribbon on a deep violet tile.
// Original artwork. Gradient ids are unique per instance so several logos can share a page.
function BrandLogo({ className = '' }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg className={`haven-logo ${className}`} viewBox="0 0 40 40" role="img" aria-label="MultiPublish">
      <defs>
    <linearGradient id={`${id}-tile`} x1="6" y1="0" x2="34" y2="40" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#2b2850"/><stop offset="1" stopColor="#0b0a16"/></linearGradient>
    <radialGradient id={`${id}-glow`} cx="12" cy="36" r="26" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#7a5cf2" stopOpacity=".55"/><stop offset="1" stopColor="#7a5cf2" stopOpacity="0"/></radialGradient>
    <radialGradient id={`${id}-glow2`} cx="34" cy="6" r="20" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#ff7a59" stopOpacity=".22"/><stop offset="1" stopColor="#ff7a59" stopOpacity="0"/></radialGradient>
    <linearGradient id={`${id}-ribbon`} x1="9" y1="0" x2="31" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#9b7bff"/><stop offset=".5" stopColor="#ff5c93"/><stop offset="1" stopColor="#ffb23e"/></linearGradient>
    <linearGradient id={`${id}-shade`} x1="0" y1="12" x2="0" y2="30" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#fff" stopOpacity=".5"/><stop offset=".5" stopColor="#fff" stopOpacity="0"/><stop offset="1" stopColor="#000" stopOpacity=".28"/></linearGradient>
    <clipPath id={`${id}-clip`}><rect width="40" height="40" rx="12"/></clipPath>
    <linearGradient id={`${id}-sheen`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#fff" stopOpacity="0"/><stop offset=".5" stopColor="#fff" stopOpacity=".55"/><stop offset="1" stopColor="#fff" stopOpacity="0"/></linearGradient>
    <filter id={`${id}-blur`} x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.2"/></filter>
  </defs>
  <rect width="40" height="40" rx="12" fill={`url(#${id}-tile)`}/>
  <rect width="40" height="40" rx="12" fill={`url(#${id}-glow)`}/>
  <rect width="40" height="40" rx="12" fill={`url(#${id}-glow2)`}/>
  <path d="M10.5 29.5V13.5L20 23L29.5 13.5V29.5" fill="none" stroke={`url(#${id}-ribbon)`} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" className="mp-logo-glow" pathLength="1" opacity=".75" filter={`url(#${id}-blur)`}/>
  <path d="M10.5 29.5V13.5L20 23L29.5 13.5V29.5" fill="none" stroke={`url(#${id}-ribbon)`} className="mp-logo-draw" pathLength="1" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round"/>
  <path d="M10.5 29.5V13.5L20 23L29.5 13.5V29.5" fill="none" stroke={`url(#${id}-shade)`} className="mp-logo-draw" pathLength="1" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round"/>
  <path className="mp-logo-edge" d="M9.6 27V14.6M11 13.6L20 22.2L29 13.6" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth=".9" strokeLinecap="round" strokeLinejoin="round" transform="translate(.4 -.5)"/>
  <g clipPath={`url(#${id}-clip)`}>
    <g transform="rotate(20 20 20)"><rect className="mp-logo-shine" x="-26" y="-12" width="9" height="64" fill={`url(#${id}-sheen)`} /></g>
  </g>
  <rect x=".5" y=".5" width="39" height="39" rx="11.5" fill="none" stroke="#fff" strokeOpacity=".10"/>
    </svg>
  )
}

export default BrandLogo
