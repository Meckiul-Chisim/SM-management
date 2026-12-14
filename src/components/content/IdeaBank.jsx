import { useState } from 'react'
import { ChevronDown, Lightbulb, PenLine, Plus, Trash2 } from 'lucide-react'
import Badge from '../ui/Badge.jsx'
import Button from '../ui/Button.jsx'
import Card from '../ui/Card.jsx'
import { SelectField, TextField } from '../ui/Field.jsx'
import { PLATFORMS } from '../../data/constants.js'
import { hasErrors, validateIdea } from '../../data/validators.js'
import { useToast } from '../../hooks/useToast.js'

const BLANK = { title: '', notes: '', brandId: '', platform: '' }

// A place to catch content ideas before they are ready to write. An idea is a short note;
// "Write it" opens the normal post form pre-filled, and the idea is removed once that post is saved.
// Collapsed by default so the post list stays the focus.
function IdeaBank({ ideas, brands, onAdd, onDelete, onRestore, onWrite }) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(BLANK)
  const [errors, setErrors] = useState({})

  const set = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.value }))

  function submit(event) {
    event.preventDefault()
    const result = validateIdea(form)
    setErrors(result.errors)
    if (hasErrors(result.errors)) return
    onAdd(result.values)
    // Brand and platform stay selected so several ideas for one brand can be added quickly.
    setForm((current) => ({ ...BLANK, brandId: current.brandId, platform: current.platform }))
  }

  function remove(idea) {
    onDelete(idea.id)
    toast.show('Idea deleted.', 'success', { label: 'Undo', onAction: () => { onRestore(idea); toast.show('Idea restored.') } })
  }

  const brandName = (id) => brands.find((brand) => brand.id === id)?.name || 'General workspace'

  return (
    <Card className="mb-6 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls="idea-bank-panel"
        className="flex min-h-14 w-full items-center gap-3 px-5 py-3 text-left hover:bg-surface/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-700"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-800"><Lightbulb size={17} aria-hidden="true" /></span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2 font-semibold text-ink">
            Idea bank <Badge tone="neutral">{ideas.length}</Badge>
          </span>
          <span className="block text-xs text-muted">Catch ideas now, turn them into drafts when you are ready.</span>
        </span>
        <ChevronDown size={18} aria-hidden="true" className={`shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div id="idea-bank-panel" className="border-t border-line">
          <form onSubmit={submit} className="grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_11rem_10rem_auto]" noValidate>
            <TextField label="Idea" required value={form.title} error={errors.title} onChange={set('title')} placeholder="e.g. Reel: how I plan a week in 20 minutes" />
            <TextField label="Notes (optional)" value={form.notes} error={errors.notes} onChange={set('notes')} placeholder="Hook, angle, or a link to a source" />
            <SelectField label="Brand" value={form.brandId} onChange={set('brandId')}>
              <option value="">General workspace</option>
              {brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}
            </SelectField>
            <SelectField label="Platform" value={form.platform} onChange={set('platform')}>
              <option value="">Not decided</option>
              {PLATFORMS.map((platform) => <option key={platform} value={platform}>{platform}</option>)}
            </SelectField>
            <div className="flex items-end">
              <Button type="submit"><Plus size={16} aria-hidden="true" /> Add idea</Button>
            </div>
          </form>

          {ideas.length > 0 ? (
            <ul className="divide-y divide-line border-t border-line">
              {ideas.map((idea) => (
                <li key={idea.id} className="flex flex-col gap-3 px-5 py-3 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <p className="break-words font-medium text-ink">{idea.title}</p>
                    {idea.notes && <p className="mt-0.5 break-words text-sm text-muted">{idea.notes}</p>}
                    <p className="mt-1 text-xs text-muted">{brandName(idea.brandId)}{idea.platform ? ` · ${idea.platform}` : ''}</p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Button variant="secondary" size="sm" onClick={() => onWrite(idea)}><PenLine size={15} aria-hidden="true" /> Write it</Button>
                    <Button variant="ghost" size="sm" onClick={() => remove(idea)} aria-label={`Delete idea: ${idea.title}`}><Trash2 size={15} aria-hidden="true" /></Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="border-t border-line px-5 py-6 text-center text-sm text-muted">No ideas yet. Add the next one that crosses your mind.</p>
          )}
        </div>
      )}
    </Card>
  )
}

export default IdeaBank
