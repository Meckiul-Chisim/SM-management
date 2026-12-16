import { ChevronLeft, ChevronRight, Pencil } from 'lucide-react'
import Card from '../ui/Card.jsx'
import Badge from '../ui/Badge.jsx'
import { POST_STATUSES } from '../../data/constants.js'
import { DEFAULT_BRAND_COLOUR } from '../../utils/colour.js'
import { formatDateTime } from '../../utils/dates.js'
import PlatformName from '../ui/PlatformName.jsx'
import { checklistProgress } from '../../data/postChecklist.js'

// A compact post for the pipeline board. Posts move between columns with the arrow
// buttons (no drag and drop, so it works the same with a keyboard or a touch screen).
function BoardCard({ post, brand, onEdit, onStatusChange }) {
  const index = POST_STATUSES.indexOf(post.status)
  const previous = POST_STATUSES[index - 1]
  const next = POST_STATUSES[index + 1]
  const progress = checklistProgress(post.checklist)
  const arrow = 'flex size-11 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface hover:text-ink disabled:opacity-30 sm:size-9'

  return (
    <Card
      as="article"
      aria-labelledby={`board-title-${post.id}`}
      data-status={post.status}
      className="mp-board-card spine lift p-4"
      style={{ '--spine-colour': brand?.color || DEFAULT_BRAND_COLOUR }}
    >
      <h3 id={`board-title-${post.id}`} className="break-words font-sans text-sm font-semibold leading-snug tracking-normal text-ink">{post.title}</h3>
      <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted">
        <span className="truncate">{brand?.name || 'General workspace'}</span>
        <span aria-hidden="true">·</span>
        <PlatformName platform={post.platform} />
        {post.isSample && <Badge tone="neutral">Sample</Badge>}
      </p>
      {post.caption && <p className="mt-2 line-clamp-2 text-xs leading-5 text-muted">{post.caption}</p>}
      {post.tags?.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Tags">
          {post.tags.slice(0, 3).map((tag) => <li key={tag} className="mp-chip">#{tag}</li>)}
          {post.tags.length > 3 && <li className="mp-chip">+{post.tags.length - 3}</li>}
        </ul>
      )}
      {progress.total > 0 && (
        <div className="mt-2.5">
          <p className="flex items-center justify-between text-xs text-muted">
            <span>Before you post</span>
            <span className="font-semibold text-ink">{progress.done}/{progress.total}</span>
          </p>
          {/* Ten dots stand for the whole checklist; filled ones are the share that is ticked. */}
          <div className="mp-dots mt-1.5" aria-hidden="true">
            {Array.from({ length: 10 }, (_, index) => (
              <i key={index} data-on={index < Math.round((progress.done / progress.total) * 10) || undefined} />
            ))}
          </div>
        </div>
      )}
      {post.scheduledAt && <p className="mt-2 text-xs font-medium text-gold-ink">{formatDateTime(post.scheduledAt)}</p>}
      <div className="mt-3 flex items-center justify-between border-t border-line pt-2">
        <button type="button" className={arrow} disabled={!previous} onClick={() => onStatusChange(previous)} aria-label={previous ? `Move ${post.title} back to ${previous}` : 'Already first stage'}>
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
        <button type="button" className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-muted hover:bg-surface hover:text-ink sm:min-h-9" onClick={onEdit}>
          <Pencil size={14} aria-hidden="true" /> Edit
        </button>
        <button type="button" className={arrow} disabled={!next} onClick={() => onStatusChange(next)} aria-label={next ? `Move ${post.title} forward to ${next}` : 'Already last stage'}>
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>
    </Card>
  )
}

export default BoardCard
