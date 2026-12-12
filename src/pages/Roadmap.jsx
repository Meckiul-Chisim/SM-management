import { Cable, CheckCircle2, LineChart, MessageCircle, Send, ShieldCheck, Sparkles, Users } from 'lucide-react'
import Badge from '../components/ui/Badge.jsx'
import Card from '../components/ui/Card.jsx'
import Notice from '../components/ui/Notice.jsx'
import PageHeader from '../components/ui/PageHeader.jsx'
import { useDocumentTitle } from '../hooks/useDocumentTitle.js'

const ITEMS = [
  { icon: Cable, title: 'More publishing integrations', needs: 'Approved developer apps and publishing APIs for Instagram, Facebook, TikTok and LinkedIn. YouTube is the only active publishing integration today.' },
  { icon: Send, title: 'Automatic scheduled publishing', needs: 'A reliable job runner, platform-specific publishing permissions and retry handling. Calendar dates currently organise your work; they do not trigger a publish.' },
  { icon: MessageCircle, title: 'Live social inbox', needs: 'Platform inbox permissions and background syncing for comments and messages. Engagement entries are currently added and updated manually.' },
  { icon: LineChart, title: 'Live platform analytics', needs: 'Official platform insights APIs and connected-account data. Current Insights reports on your own planned posts, not reach, views, likes or clicks.' },
  { icon: Users, title: 'Team seats and approvals', needs: 'Invitations, roles, permissions and review workflows for shared workspaces. Account sign-in and cloud workspace sync are already available.' },
  { icon: Sparkles, title: 'AI-powered writing assistant', needs: 'A connected language model service. The current draft helper uses built-in templates and does not call an AI model.' },
  { icon: ShieldCheck, title: 'Shared media library', needs: 'A searchable, reusable media library with clear storage and sharing controls. Individual post attachments and private media storage are available today.' },
]

function Roadmap() {
  useDocumentTitle('Roadmap')

  return (
    <>
      <PageHeader
        title="Roadmap"
        description="A transparent view of capabilities that are not available yet."
      />
      <Notice tone="info" className="mb-6">
        This list is intentionally limited to future work. Current features—including account sign-in, cloud workspace sync, backups and YouTube uploads—are not listed here as missing.
      </Notice>
      <ul className="stagger grid gap-4 sm:grid-cols-2">
        {ITEMS.map(({ icon: Icon, title, needs }) => (
          <li key={title}>
            <Card as="article" className="flex h-full gap-4 p-5">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-gold-soft text-gold-ink">
                <Icon size={18} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-medium text-ink">{title}</h2>
                  <Badge tone="neutral">Not available yet</Badge>
                </div>
                <p className="mt-1.5 text-sm leading-6 text-muted"><span className="font-medium text-ink">What is needed:</span> {needs}</p>
              </div>
            </Card>
          </li>
        ))}
      </ul>
      <p className="mt-6 flex items-center gap-2 text-sm text-muted">
        <CheckCircle2 size={16} aria-hidden="true" />
        Items leave this list only when the working feature is available in the app.
      </p>
    </>
  )
}

export default Roadmap
