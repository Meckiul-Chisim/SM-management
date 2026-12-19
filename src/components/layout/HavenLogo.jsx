// The TSOMA symbol: a "T" (the Tibetan script's headline bar over a stem) with a small dot
// beside the stem, echoing the tsek that separates syllables. Original artwork.
// Static on purpose: the logo is never animated or distorted.
function BrandLogo({ className = '' }) {
  return (
    <svg className={`haven-logo ${className}`} viewBox="0 0 40 40" role="img" aria-label="TSOMA">
      <rect width="40" height="40" rx="11" fill="#14171a" />
      <rect x=".5" y=".5" width="39" height="39" rx="10.5" fill="none" stroke="#fff" strokeOpacity=".16" />
      <path d="M9.5 13.2H30.5M20 13.2V29" fill="none" stroke="#f3f0e8" strokeWidth="4.4" strokeLinecap="round" />
      <circle cx="29.6" cy="27" r="2.5" fill="#79c4a0" />
    </svg>
  )
}

export default BrandLogo
