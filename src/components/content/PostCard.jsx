import { Check, ClipboardList, Copy, CopyPlus, ExternalLink, Instagram, Layers, Paperclip, Pencil, Trash2, Upload } from 'lucide-react'
import Button from '../ui/Button.jsx'
import Card from '../ui/Card.jsx'
import Badge from '../ui/Badge.jsx'
import { POST_STATUSES } from '../../data/constants.js'
import { checklistProgress } from '../../data/postChecklist.js'
import { DEFAULT_BRAND_COLOUR } from '../../utils/colour.js'
import { formatDateTime } from '../../utils/dates.js'
import PlatformName from '../ui/PlatformName.jsx'
import { APPROVAL_LABELS, approvalActions, approvalState, statusNeedsApproval, submittedBy } from '../../utils/approval.js'

const ACTION_LABELS = { submit: 'Submit for approval', withdraw: 'Withdraw', approve: 'Approve', requestChanges: 'Request changes', reopen: 'Reopen for edits' }
const STATE_TONES = { none: 'neutral', pending: 'warning', approved: 'success', changes_requested: 'danger' }
const day = (value) => (value ? new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '')

// One post. The status can be changed right here; moving to Planned without a date
// opens the editor so a date can be chosen (a plan always needs a date).
function PostCard({ post, brand, copied, copiedDetails, highlighted, onCopy, onCopyDetails, onToggleStep, onTagClick, onEdit, onRepurpose, onDuplicate, onDelete, onStatusChange, onUpload, onInstagram, uploadBlockedReason = '', teamRole, onApproval, approvalRequired = false, userId = '' }) {
  const state = approvalState(post)
  // Approval only exists in team workspaces (teamRole is set there).
  const actions = teamRole ? approvalActions(teamRole, state, { ownPost: approvalRequired && submittedBy(post, userId) }) : []
  return (
    <Card
      as="article"
      id={`post-${post.id}`}
      aria-labelledby={`post-title-${post.id}`}
      className={`spine lift flex min-w-0 flex-col p-5 ${highlighted ? 'ring-2 ring-brand-700' : ''}`}
      style={{ '--spine-colour': brand?.color || DEFAULT_BRAND_COLOUR }}
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 id={`post-title-${post.id}`} className="break-words font-sans text-base font-semibold tracking-normal text-ink">{post.title}</h2>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted">
            <span className="truncate">{brand?.name || 'General workspace'}</span>
            <span aria-hidden="true">·</span>
            <PlatformName platform={post.platform} />
            {post.isSample && <Badge tone="neutral">Sample</Badge>}
          </p>
        </div>
        <label className="shrink-0">
          <span className="sr-only">Status of {post.title}</span>
          <select
            value={post.status}
            onChange={(event) => onStatusChange(event.target.value)}
            className="rounded-md border border-line bg-surface px-2 py-1.5 text-xs font-medium text-ink hover:border-brand-100 focus-visible:outline-2 focus-visible:outline-brand-700"
          >
            {POST_STATUSES.map((status) => <option key={status} value={status} disabled={statusNeedsApproval(approvalRequired, post, status)}>{status}</option>)}
          </select>
        </label>
      </div>

      <p className="mt-4 line-clamp-4 whitespace-pre-wrap text-sm leading-6 text-muted">{post.caption || 'No text yet.'}</p>

      {post.tags?.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Tags">
          {post.tags.slice(0, 6).map((tag) => (
            <li key={tag}>
              <button
                type="button"
                onClick={() => onTagClick(tag)}
                title={`Show only posts tagged ${tag}`}
                className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-800 hover:bg-brand-100 focus-visible:outline-2 focus-visible:outline-brand-700"
              >
                #{tag}
              </button>
            </li>
          ))}
          {post.tags.length > 6 && <li className="px-1 py-1 text-xs text-muted">+{post.tags.length - 6} more</li>}
        </ul>
      )}

      {post.platform === 'YouTube' && post.details && (
        <p className="mt-3 text-xs leading-5 text-muted">
          {[
            post.details.visibility,
            post.details.category,
            post.details.chapters ? 'chapters' : '',
          ].filter(Boolean).join(' · ') || 'YouTube details saved'}
        </p>
      )}

      {post.checklist?.length > 0 && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-xs font-medium text-muted hover:text-ink">
            Before you post · {checklistProgress(post.checklist).done} of {post.checklist.length} done
          </summary>
          <ul className="mt-2 space-y-1">
            {post.checklist.map((step, index) => (
              <li key={index}>
                <label className="flex min-h-8 cursor-pointer items-center gap-2">
                  <input type="checkbox" checked={step.done} onChange={() => onToggleStep(index)} className="size-4 shrink-0 accent-brand-700" />
                  <span className={step.done ? 'text-muted line-through' : 'text-ink'}>{step.text}</span>
                </label>
              </li>
            ))}
          </ul>
        </details>
      )}

      {post.media && (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted">
          <Paperclip size={13} aria-hidden="true" className="shrink-0" />
          <span className="truncate">{post.media.name}</span>
        </p>
      )}

      {post.media && (
        <p className="mt-2 text-xs leading-5 text-muted">Attachment saved with this post for your own use.</p>
      )}

      {post.instagram && (
        <p className="mt-2 text-xs">
          <a href={post.instagram.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-brand-700 underline">
            View on Instagram <ExternalLink size={13} aria-hidden="true" />
          </a>
        </p>
      )}

      {post.youtube && (
        <p className="mt-2 text-xs">
          <a href={post.youtube.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-brand-700 underline">
            Watch on YouTube <ExternalLink size={13} aria-hidden="true" />
          </a>
          <span className="ml-2 text-muted">{post.youtube.privacy === 'private' ? 'Private' : post.youtube.privacy === 'unlisted' ? 'Unlisted' : 'Public'}</span>
        </p>
      )}

      {teamRole && (
        <div className="mt-3 flex flex-wrap items-center gap-2" aria-label="Approval">
          <Badge tone={STATE_TONES[state]}>{APPROVAL_LABELS[state]}</Badge>
          {state !== 'none' && post.approval?.by && <span className="text-xs text-muted">{post.approval.by}{post.approval.at ? ` · ${day(post.approval.at)}` : ''}</span>}
          {actions.map((action) => (
            <Button key={action} variant={action === 'approve' ? 'primary' : 'secondary'} size="sm" onClick={() => onApproval(action)}>{ACTION_LABELS[action]}</Button>
          ))}
          {state === 'changes_requested' && post.approval?.note && <p className="basis-full text-xs leading-5 text-muted">“{post.approval.note}”</p>}
        </div>
      )}

      <div className="mt-auto pt-5">
        {post.scheduledAt && (
          <p className="mb-3 text-xs text-muted">
            {post.status === 'Published' ? 'Posted' : 'Planned for'} {formatDateTime(post.scheduledAt)}
            {post.status === 'Planned' && ' · plan only, not scheduled on the platform'}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-1 border-t border-line pt-3">
          <Button variant="ghost" size="sm" onClick={onCopy}>
            {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
            {copied ? 'Copied' : 'Copy text'}
          </Button>
          {post.platform === 'YouTube' && (
            <Button variant="ghost" size="sm" onClick={onCopyDetails}>
              {copiedDetails ? <Check size={15} aria-hidden="true" /> : <ClipboardList size={15} aria-hidden="true" />}
              {copiedDetails ? 'Copied' : 'Copy all details'}
            </Button>
          )}
          {post.platform === 'YouTube' && post.media && !post.youtube && onUpload && (
            <Button variant="ghost" size="sm" onClick={onUpload} disabled={Boolean(uploadBlockedReason)} title={uploadBlockedReason || undefined}>
              <Upload size={15} aria-hidden="true" /> Upload to YouTube
            </Button>
          )}
          {post.platform === 'Instagram' && post.media?.type?.startsWith('video/') && !post.instagram && onInstagram && (
            <Button variant="ghost" size="sm" onClick={onInstagram} disabled={Boolean(uploadBlockedReason)} title={uploadBlockedReason || undefined}>
              <Instagram size={15} aria-hidden="true" /> Post to Instagram
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={onEdit}><Pencil size={15} aria-hidden="true" /> Edit</Button>
          <Button variant="ghost" size="sm" onClick={onRepurpose}><Layers size={15} aria-hidden="true" /> Repurpose</Button>
          <Button variant="ghost" size="sm" onClick={onDuplicate}><CopyPlus size={15} aria-hidden="true" /> Duplicate</Button>
          <button
            type="button"
            aria-label={`Delete ${post.title}`}
            title="Delete"
            onClick={onDelete}
            className="ml-auto flex size-11 items-center justify-center rounded-lg text-muted hover:bg-danger-bg hover:text-danger sm:size-9"
          >
            <Trash2 size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
    </Card>
  )
}

export default PostCard
