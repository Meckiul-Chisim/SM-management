import { Link } from 'react-router-dom'
import Button from '../ui/Button.jsx'
import Card from '../ui/Card.jsx'
import { compactNumber } from '../../utils/leaderboard.js'

// One creator in a list: name, short bio, top views, followers and a Follow button.
function CreatorCard({ creator, busy, onToggleFollow }) {
  return (
    <Card as="li" className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <Link to={`/creators/${encodeURIComponent(creator.handle)}`} className="block truncate text-sm font-semibold text-ink hover:underline">
          {creator.name}
        </Link>
        {creator.bio && <p className="mt-0.5 line-clamp-2 text-sm text-muted">{creator.bio}</p>}
        <p className="mt-1 text-xs text-faint">
          {compactNumber(creator.views)} views on top video · {creator.followers} {creator.followers === 1 ? 'follower' : 'followers'}
        </p>
      </div>
      {onToggleFollow && (
        <Button
          size="sm"
          variant={creator.following ? 'ghost' : 'primary'}
          disabled={busy}
          aria-label={`${creator.following ? 'Unfollow' : 'Follow'} ${creator.name}`}
          onClick={() => onToggleFollow(creator)}
        >
          {creator.following ? 'Following' : 'Follow'}
        </Button>
      )}
    </Card>
  )
}

export default CreatorCard
