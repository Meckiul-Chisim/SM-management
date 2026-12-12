import { useEffect, useRef, useState } from 'react'
import { Pencil, Plus, Trash2, UsersRound } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import BrandFormModal from '../components/brands/BrandFormModal.jsx'
import DeleteBrandDialog from '../components/brands/DeleteBrandDialog.jsx'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import Notice from '../components/ui/Notice.jsx'
import PageHeader from '../components/ui/PageHeader.jsx'
import { countBrandRecords } from '../data/workspaceReducer.js'
import { useDocumentTitle } from '../hooks/useDocumentTitle.js'
import { useBilling } from '../hooks/useBilling.js'
import { useToast } from '../hooks/useToast.js'
import { useWorkspace } from '../hooks/useWorkspace.js'
import { DEFAULT_BRAND_COLOUR, readableTextColour } from '../utils/colour.js'

function Brands() {
  useDocumentTitle('Brands & profiles')
  const { data, addBrand, updateBrand, deleteBrand } = useWorkspace()
  const toast = useToast()
  const { canAdd, limitFor } = useBilling()
  // Opens the new-brand form, or explains the plan limit.
  function openNew() {
    if (!canAdd('brands', data.brands.length)) {
      toast.show(`Your plan includes ${limitFor('brands')} brand${limitFor('brands') === 1 ? '' : 's'}. See Pricing to add more.`, 'info')
      return
    }
    setEditing('new')
  }
  // null = closed, 'new' = creating, a brand = editing it.
  const [editing, setEditing] = useState(null)
  const [params, setParams] = useSearchParams()
  // The effect below always calls the latest openNew without re-running when it changes.
  const openNewRef = useRef(openNew)
  useEffect(() => { openNewRef.current = openNew })

  // ?new=1 (from the quick-actions palette) opens the new brand form once.
  useEffect(() => {
    if (params.get('new') !== '1') return
    openNewRef.current()
    const next = new URLSearchParams(params)
    next.delete('new')
    setParams(next, { replace: true })
  }, [params, setParams])
  const [deleting, setDeleting] = useState(null)

  function save(values) {
    if (editing === 'new') {
      addBrand(values)
      toast.show(`${values.name} added.`)
    } else {
      updateBrand(editing.id, values)
      toast.show(`${values.name} updated.`)
    }
    setEditing(null)
  }

  function confirmDelete({ removeRecords }) {
    const counts = countBrandRecords(data, deleting.id)
    deleteBrand(deleting.id, { removeRecords })
    const moved = counts.posts + counts.interactions
    toast.show(
      removeRecords || moved === 0
        ? `${deleting.name} deleted.`
        : `${deleting.name} deleted. Its ${moved === 1 ? 'record was' : 'records were'} moved to General workspace.`,
    )
    setDeleting(null)
  }

  return (
    <div className="haven-route haven-route--brands">
      <PageHeader
        title="Brands & social profiles"
        description="Organise each brand and keep its social profile details alongside your content."
        actions={<Button onClick={openNew}><Plus size={17} aria-hidden="true" /> Add brand</Button>}
      />

      <Notice tone="info" className="mb-5">
        These are profile references for planning—not connected social accounts. Add handles here for reference. To authorise a real platform connection, use Settings; YouTube is currently the only active connection for uploads.
      </Notice>

      {data.brands.length ? (
        <ul className="grid gap-4 lg:grid-cols-2">
          {data.brands.map((brand, index) => {
            const counts = countBrandRecords(data, brand.id)
            const brandColour = brand.color || DEFAULT_BRAND_COLOUR
            return (
              <li key={brand.id}>
                <Card
                  as="article"
                  className="brand-card flex h-full flex-col overflow-hidden"
                  style={{ '--brand-card-delay': `${Math.min(index * 70, 350)}ms` }}
                  aria-labelledby={`brand-${brand.id}`}
                >
                  <div className="flex items-start gap-4 p-5">
                    <span
                      className="brand-mark flex size-11 shrink-0 items-center justify-center rounded-lg font-display text-lg font-semibold"
                      style={{ backgroundColor: brandColour, color: readableTextColour(brandColour) }}
                      aria-hidden="true"
                    >
                      {brand.name.trim().slice(0, 1).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 id={`brand-${brand.id}`} className="truncate text-base font-semibold text-ink">{brand.name}</h2>
                        {brand.isSample && <Badge tone="neutral">Sample</Badge>}
                      </div>
                      <p className="mt-0.5 text-xs text-muted">{brand.industry || 'No category'}</p>
                      <p className="mt-2 text-xs text-muted">
                        <Link to={`/content?brand=${brand.id}`} className="font-semibold text-brand-800 underline-offset-2 hover:underline">
                          {counts.posts} {counts.posts === 1 ? 'post' : 'posts'}
                        </Link>
                        {' · '}
                        <Link to={`/engagement?brand=${brand.id}`} className="font-semibold text-brand-800 underline-offset-2 hover:underline">
                          {counts.interactions} {counts.interactions === 1 ? 'follow-up' : 'follow-ups'}
                        </Link>
                      </p>
                    </div>
                    <div className="-mr-2 flex shrink-0">
                      <button
                        type="button"
                        aria-label={`Edit ${brand.name}`}
                        title="Edit"
                        onClick={() => setEditing(brand)}
                        className="flex size-11 items-center justify-center rounded-lg text-muted hover:bg-surface hover:text-ink sm:size-10"
                      >
                        <Pencil size={16} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${brand.name}`}
                        title="Delete"
                        onClick={() => setDeleting(brand)}
                        className="flex size-11 items-center justify-center rounded-lg text-muted hover:bg-danger-bg hover:text-danger sm:size-10"
                      >
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <div className="flex-1 border-t border-line bg-surface/60 p-4">
                    {brand.accounts.length ? (
                      <ul className="space-y-2">
                        {brand.accounts.map((account, accountIndex) => (
                          <li
                            key={account.platform}
                            className="brand-account flex items-center gap-3 rounded-lg bg-panel px-3 py-2.5"
                            style={{ '--brand-account-delay': `${accountIndex * 55}ms` }}
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium text-ink">{account.platform}</p>
                              <p className="truncate text-xs text-muted">{account.handle || 'No handle added'}</p>
                            </div>
                            <Badge tone="neutral">Note only</Badge>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="px-1 py-2 text-sm text-muted">No profile references yet. Edit this brand to add social handles for your own reference.</p>
                    )}
                  </div>
                </Card>
              </li>
            )
          })}
        </ul>
      ) : (
        <EmptyState
          icon={UsersRound}
          title="No brands yet"
          description="Create a brand to organise its content and keep social profile references together. You can also create posts without a brand."
          action={<Button onClick={openNew}><Plus size={17} aria-hidden="true" /> Add your first brand</Button>}
        />
      )}

      {editing && (
        <BrandFormModal
          brand={editing === 'new' ? null : editing}
          brands={data.brands}
          onSave={save}
          onClose={() => setEditing(null)}
        />
      )}
      {deleting && (
        <DeleteBrandDialog
          brand={deleting}
          counts={countBrandRecords(data, deleting.id)}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  )
}

export default Brands
