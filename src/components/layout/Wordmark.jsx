import BrandLogo from './HavenLogo.jsx'

// Splits "MultiPublish" into "Multi" + "Publish" so the two halves can be styled apart.
function splitName(name) {
  const at = name.search(/(?<=[a-z])[A-Z]/)
  return at > 0 ? [name.slice(0, at), name.slice(at)] : [name, '']
}

// The brand lockup: logo, name and an optional caption line, aligned as one block.
// `compactOnPhones` shows only the logo on very narrow screens, to leave room for a nav.
function Wordmark({ name = 'MultiPublish', caption = '', captionTitle, compactOnPhones = false }) {
  const [first, second] = splitName(name)
  return (
    <span className="mp-wordmark">
      <BrandLogo />
      <span className={`mp-wordmark__text ${compactOnPhones ? 'hidden min-[480px]:flex' : ''}`}>
        <span className="mp-wordmark__name">
          {first}
          {second && <span className="mp-wordmark__accent">{second}</span>}
        </span>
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
