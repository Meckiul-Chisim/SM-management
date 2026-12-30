import { useState } from 'react'
import InstagramSection from '../components/settings/InstagramSection.jsx'
import PublishingSection from '../components/settings/PublishingSection.jsx'
import BackupSection from '../components/settings/BackupSection.jsx'
import Button from '../components/ui/Button.jsx'
import ButtonLink from '../components/ui/ButtonLink.jsx'
import Card from '../components/ui/Card.jsx'
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx'
import Notice from '../components/ui/Notice.jsx'
import PageHeader from '../components/ui/PageHeader.jsx'
import { countSampleRecords } from '../data/workspaceReducer.js'
import { useAuth } from '../hooks/useAuth.js'
import { useDocumentTitle } from '../hooks/useDocumentTitle.js'
import { useToast } from '../hooks/useToast.js'
import { useWorkspace } from '../hooks/useWorkspace.js'
import { setAmbientEnabled, useAmbientEnabled } from '../utils/ambientPreference.js'

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`

function Settings() {
  useDocumentTitle('Settings')
  const { data, remote, removeSampleData, addSampleData, clearWorkspace } = useWorkspace()
  const { user, signOut } = useAuth()
  const toast = useToast()
  const ambient = useAmbientEnabled()
  const [confirm, setConfirm] = useState(null) // 'sample' | 'add' | 'clear'
  const sampleCount = countSampleRecords(data)

  const actions = {
    sample: {
      title: 'Remove sample data?',
      description: `This deletes the ${plural(sampleCount, 'sample record')}. Anything you created yourself is kept.`,
      label: 'Remove sample data',
      run: () => { removeSampleData(); toast.show('Sample data removed.') },
    },
    add: {
      title: 'Add sample data?',
      description: 'Adds invented example brands, posts and follow-ups, each marked “Sample”. Nothing you created is changed, and you can remove the samples at any time.',
      label: 'Add sample data',
      run: () => { addSampleData(); toast.show('Sample data added.') },
    },
    clear: {
      title: 'Delete all workspace data?',
      description: 'All brands, posts and follow-ups in this browser will be deleted. The workspace name is kept. Export a backup first if you may need it.',
      label: 'Delete everything',
      run: () => { clearWorkspace(); toast.show('Workspace cleared.') },
    },
  }

  return (
    <div className="haven-route haven-route--settings">
      <PageHeader title="Settings" description="Manage your account, workspace backups and app preferences." />

      {remote ? (
        <Notice tone="info" className="mb-6">
          Your workspace records are saved to your account and sync across devices. Attached media may be stored in private account storage or remain on the device where it was added, depending on the upload and recovery flow.
        </Notice>
      ) : (
      <Notice tone="warning" className="mb-6">
        <strong>Browser-only workspace.</strong> Account sync is not active in this setup, so workspace changes stay in this browser. Configure account services to enable sign-in and cloud sync.
      </Notice>
      )}

      <div className="grid gap-5 xl:grid-cols-2">
        {user && (
          <Card className="p-5 sm:p-6 xl:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-semibold text-ink">Account</h2>
                <p className="mt-1 text-sm text-muted">Signed in as {user.email}.</p>
              </div>
              <div className="flex gap-2">
                <ButtonLink to="/billing" variant="secondary">Billing</ButtonLink>
                <Button variant="secondary" onClick={signOut}>Sign out</Button>
              </div>
            </div>
          </Card>
        )}
        {user && remote && <PublishingSection />}
        {user && remote && <InstagramSection />}
        <Card className="p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="font-semibold text-ink">Product identity</h2>
            <span className="rounded-full border border-line px-2.5 py-1 text-xs font-medium text-muted">Fixed</span>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-line bg-surface/70 p-4">
            <div className="flex size-10 items-center justify-center rounded-xl bg-brand-50 font-semibold text-brand-800" aria-hidden="true">M</div>
            <div>
              <p className="font-semibold text-ink">TSOMA</p>
              <p className="text-xs text-muted">Official app name and brand</p>
            </div>
          </div>
          <p className="mt-3 text-xs leading-5 text-muted">This identity is fixed across the logo, sign-in pages, browser tab and public website.</p>
        </Card>

        <BackupSection />

        <Card className="p-5 sm:p-6">
          <h2 className="font-semibold text-ink">Appearance</h2>
          <label className="mt-3 flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={ambient}
              onChange={(event) => setAmbientEnabled(event.target.checked)}
              className="mt-1 size-4 accent-brand-700"
            />
            <span>
              <span className="block text-sm font-medium text-ink">Animated background</span>
              <span className="block text-sm leading-6 text-muted">The slow scene behind each page. Turn it off to save battery. It is already still if your device asks for reduced motion.</span>
            </span>
          </label>
        </Card>

        {!remote && (
        <Card className="p-5 sm:p-6">
          <h2 className="font-semibold text-ink">Sample data</h2>
          <p className="mt-1 text-sm leading-6 text-muted">
            {sampleCount > 0
              ? `This workspace contains ${plural(sampleCount, 'sample record')} (marked “Sample”), invented for demonstration.`
              : 'There is no sample data in this workspace.'}
          </p>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <Button variant="secondary" disabled={sampleCount === 0} onClick={() => setConfirm('sample')}>Remove sample data</Button>
            <Button variant="secondary" disabled={sampleCount > 0} onClick={() => setConfirm('add')}>Add sample data</Button>
          </div>
        </Card>
        )}

        <Card className="border-danger p-5 sm:p-6 xl:col-span-2" glass={false}>
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-semibold text-danger">Delete all data</h2>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-muted">Removes every brand, post and follow-up from your workspace. This cannot be undone.</p>
            </div>
            <Button variant="danger" onClick={() => setConfirm('clear')}>Delete all data</Button>
          </div>
        </Card>
      </div>

      <p className="mt-6 max-w-3xl text-xs leading-5 text-muted">
        Privacy: when you are signed in, workspace and account data are stored with your TSOMA account. Attached media may be stored in private account storage or remain on the device where it was added, depending on the upload and recovery flow; backups do not include video bytes. TSOMA does not send your content to social platforms.
      </p>

      {confirm && (
        <ConfirmDialog
          title={actions[confirm].title}
          description={actions[confirm].description}
          confirmLabel={actions[confirm].label}
          onConfirm={() => { actions[confirm].run(); setConfirm(null) }}
          onCancel={() => setConfirm(null)}
        />
      )}
    </div>
  )
}

export default Settings