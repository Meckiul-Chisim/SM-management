import { BookOpen, CheckCircle2, FolderOpen, Sparkles, Users } from 'lucide-react'
import Badge from '../components/ui/Badge.jsx'
import Card from '../components/ui/Card.jsx'
import Notice from '../components/ui/Notice.jsx'
import PageHeader from '../components/ui/PageHeader.jsx'
import { useDocumentTitle } from '../hooks/useDocumentTitle.js'

const ITEMS = [
  { icon: Sparkles, title: 'AI-assisted content ideas', needs: 'A clearly labelled writing assistant with user-controlled suggestions and transparent usage limits. The current starter draft helper uses built-in templates.' },
  { icon: Users, title: 'Team workspaces and approvals', needs: 'Invitations, workspace roles, permissions and review workflows for people collaborating on content.' },
  { icon: FolderOpen, title: 'Shared media library', needs: 'A searchable, reusable media library with clear storage, organisation and sharing controls. Individual post attachments are available today.' },
  { icon: BookOpen, title: 'More planning and reporting tools', needs: 'Additional ways to review content consistency, compare planning periods and export useful workspace reports.' },
]

function Roadmap() {
  useDocumentTitle('Roadmap')
  return (
    <>
      <PageHeader title="Roadmap" description="A transparent view of product improvements being considered for TSOMA." />
      <Notice tone="info" className="mb-6">
        TSOMA is a content planning and organisation workspace. Social handles are reference notes only. Inbox syncing, analytics dashboards for your own accounts, uploading and publishing integrations are outside the product scope. The one exception is the leaderboard: a member can optionally connect their Google account with read-only YouTube access, so the view counts of their own channel can be read and ranked. TSOMA cannot upload, edit or delete anything on a channel.
      </Notice>
      <ul className="stagger grid gap-4 sm:grid-cols-2">
        {ITEMS.map(({ icon: Icon, title, needs }) => (
          <li key={title}>
            <Card as="article" className="flex h-full gap-4 p-5">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-gold-soft text-gold-ink"><Icon size={18} aria-hidden="true" /></span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2"><h2 className="text-base font-medium text-ink">{title}</h2><Badge tone="neutral">Planned</Badge></div>
                <p className="mt-1.5 text-sm leading-6 text-muted">{needs}</p>
              </div>
            </Card>
          </li>
        ))}
      </ul>
      <p className="mt-6 flex items-center gap-2 text-sm text-muted"><CheckCircle2 size={16} aria-hidden="true" /> Roadmap items are possibilities, not promises or currently available features.</p>
    </>
  )
}
export default Roadmap
