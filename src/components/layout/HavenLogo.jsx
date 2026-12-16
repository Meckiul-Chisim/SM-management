// The Creators Space mark: a "C" with a small dot in its opening, on the accent colour.
// Original artwork. Colours come from CSS so it follows the theme.
function BrandLogo({ className = '' }) {
  return (
    <svg
      className={`haven-logo ${className}`}
      viewBox="0 0 40 40"
      role="img"
      aria-label="Creators Space"
    >
      <rect className="haven-logo-frame" width="40" height="40" rx="12" />
      <path className="haven-logo-letter" d="M25.9 14.1A9 9 0 1 0 25.9 26.9" />
      <circle className="haven-logo-dot" cx="29.5" cy="20.5" r="2.4" />
    </svg>
  )
}

export default BrandLogo
