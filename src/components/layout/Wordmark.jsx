import BrandLogo from './HavenLogo.jsx'

// The brand lockup: symbol, the TSOMA name and an optional caption line, aligned as one block.
// The name is the fixed product name; callers pass a caption, never a different name.
// `compactOnPhones` shows only the symbol below 640px, to leave room for a nav.
function Wordmark({ name = 'TSOMA', caption = '', captionTitle, compactOnPhones = false }) {
  return (
    <span className="mp-wordmark">
      <BrandLogo />
      <span className={`mp-wordmark__text ${compactOnPhones ? 'mp-wordmark__text--compact' : ''}`}>
        <span className="mp-wordmark__name">{name}</span>
        {caption && (
          <span className="mp-wordmark__caption" title={captionTitle}>
            {caption}
          </span>
        )}
      </span>
    </span>
  )
}

export default Wordmark
