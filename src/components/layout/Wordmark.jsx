import MultiPublishLogo from './HavenLogo.jsx'

function Wordmark({ name = 'MultiPublish' }) {
  return (
    <span className="flex items-center gap-2.5">
      <MultiPublishLogo />
      <span className="truncate font-display text-[1.2rem] font-semibold tracking-[-0.03em] text-ink">
        {name}
      </span>
    </span>
  )
}

export default Wordmark