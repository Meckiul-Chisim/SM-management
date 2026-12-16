import { platformColour } from '../../utils/platformColours.js'

// A platform's name with a small dot in its familiar colour.
function PlatformName({ platform }) {
  return (
    <span className="mp-platform">
      <i aria-hidden="true" style={{ background: platformColour(platform) }} />
      {platform}
    </span>
  )
}

export default PlatformName
