import BrandLogo from './HavenLogo.jsx'

// `compactOnPhones` shows only the logo on very narrow screens, to leave room for a nav.
function Wordmark({ name = 'Creators Space', compactOnPhones = false }) {
  return (
    <span className="flex items-center gap-2.5">
      <BrandLogo />
      <span className={`truncate font-display text-[1.2rem] font-semibold tracking-[-0.03em] text-ink ${compactOnPhones ? 'hidden min-[480px]:inline' : ''}`}>
        {name}
      </span>
    </span>
  )
}

export default Wordmark