import { useId } from 'react'

// The MultiPublish mark: a white "M" on a soft violet gradient tile.
// Original artwork. Gradient ids are unique per instance so several logos can share a page.
function BrandLogo({ className = '' }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg className={`haven-logo ${className}`} viewBox="0 0 40 40" role="img" aria-label="MultiPublish">
      <defs>
        <linearGradient id={`${id}-fill`} x1="4" y1="2" x2="36" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#8b6df5" />
          <stop offset="1" stopColor="#5a46c8" />
        </linearGradient>
        <linearGradient id={`${id}-shine`} x1="0" y1="0" x2="0" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff" stopOpacity="0.22" />
          <stop offset="0.55" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="12" fill={`url(#${id}-fill)`} />
      <rect width="40" height="40" rx="12" fill={`url(#${id}-shine)`} />
      <path className="haven-logo-letter" d="M11 28V13.5L20 22.5L29 13.5V28" />
    </svg>
  )
}

export default BrandLogo
