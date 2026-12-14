import { useState } from 'react'
import { Check, ChevronDown, Copy, Plus, Trash2, TextCursorInput } from 'lucide-react'
import Badge from '../ui/Badge.jsx'
import Button from '../ui/Button.jsx'
import Card from '../ui/Card.jsx'
import { SelectField, TextField, TextareaField } from '../ui/Field.jsx'
import { SNIPPET_KINDS } from '../../data/constants.js'
import { hasErrors, validateSnippet } from '../../data/validators.js'
import { copyText } from '../../utils/clipboard.js'
import { useToast } from '../../hooks/useToast.js'

const BLANK = { name: '', kind: 'Hashtags', text: '' }

// Saved pieces of text (hashtag sets, calls to action, sign-offs) that creators reuse in many posts.
// They can be copied from here, or inserted into a post while writing it (see PostFormModal).
// Collapsed by default so the post list stays the focus.
function SnippetLibrary({ snippets, onAdd, onDelete, onRestore }) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(BLANK)
  const [errors, setErrors] = useState({})
  const [copiedId, setCopiedId] = useState('')

  const set = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.value }))

  function submit(event) {
    event.preventDefault()
    const result = validateSnippet(form)
    setErrors(result.errors)
    if (hasErrors(result.errors)) return
    onAdd(result.values)
    setForm((current) => ({ ...BLANK, kind: current.kind }))
  }

  async function copy(snippet) {
    if (await copyText(snippet.text)) {
      setCopiedId(snippet.id)
      window.setTimeout(() => setCopiedId((current) => (current === snippet.id ? '' : current)), 1800)
    } else {
      toast.show('Copy is not available here. Select the text and copy it manually.', 'error')
    }
  }

  function remove(snippet) {
    onDelete(snippet.id)
    toast.show('Snippet deleted.', 'success', { label: 'Undo', onAction: () => { onRestore(snippet); toast.show('Snippet restored.') } })
  }

  return (
    <Card className="mb-6 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls="snippet-library-panel"
        className="flex min-h-14 w-full items-center gap-3 px-5 py-3 text-left hover:bg-surface/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-700"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-800"><TextCursorInput size={17} aria-hidden="true" /></span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2 font-semibold text-ink">
            Snippets <Badge tone="neutral">{snippets.length}</Badge>
          </span>
          <span className="block text-xs text-muted">Save hashtag sets, calls to action and sign-offs to reuse in posts.</span>
        </span>
        <ChevronDown size={18} aria-hidden="true" className={`shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div id="snippet-library-panel" className="border-t border-line">
          <form onSubmit={submit} className="grid gap-4 p-5 sm:grid-cols-2" noValidate>
            <TextField label="Name" required value={form.name} error={errors.name} onChange={set('name')} placeholder="e.g. Coding hashtags" />
            <SelectField label="Type" value={form.kind} onChange={set('kind')}>
              {SNIPPET_KINDS.map((kind) => <option key={kind} value={kind}>{kind}</option>)}
            </SelectField>
            <TextareaField className="sm:col-span-2" label="Text" required value={form.text} error={errors.text} onChange={set('text')} placeholder="#coding #buildinpublic #startup" />
            <div className="sm:col-span-2">
              <Button type="submit"><Plus size={16} aria-hidden="true" /> Save snippet</Button>
            </div>
          </form>

          {snippets.length > 0 ? (
            <ul className="divide-y divide-line border-t border-line">
              {snippets.map((snippet) => (
                <li key={snippet.id} className="flex flex-col gap-3 px-5 py-3 sm:flex-row sm:items-start">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 font-medium text-ink">{snippet.name} <Badge tone="neutral">{snippet.kind}</Badge></p>
                    <p className="mt-1 line-clamp-3 whitespace-pre-wrap break-words text-sm text-muted">{snippet.text}</p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Button variant="secondary" size="sm" onClick={() => copy(snippet)} aria-label={`Copy snippet: ${snippet.name}`}>
                      {copiedId === snippet.id ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                      {copiedId === snippet.id ? 'Copied' : 'Copy'}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => remove(snippet)} aria-label={`Delete snippet: ${snippet.name}`}><Trash2 size={15} aria-hidden="true" /></Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="border-t border-line px-5 py-6 text-center text-sm text-muted">No snippets yet. Save the text you keep retyping.</p>
          )}
        </div>
      )}
    </Card>
  )
}

export default SnippetLibrary
