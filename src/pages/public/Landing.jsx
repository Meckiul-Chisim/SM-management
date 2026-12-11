import { CalendarDays, HardDrive, MessageSquareText, Sparkles, UsersRound, Youtube } from 'lucide-react'
import ButtonLink from '../../components/ui/ButtonLink.jsx'
import Card from '../../components/ui/Card.jsx'
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js'

// Only features that exist today are listed here.
const features = [
  { icon: UsersRound, title: 'Brands and accounts', text: 'Keep every brand and its social handles organised in one place.' },
  { icon: Sparkles, title: 'Content studio', text: 'Draft posts, attach media and move each one from idea to published.' },
  { icon: CalendarDays, title: 'Content calendar', text: 'See what is planned across platforms and spot the gaps.' },
  { icon: MessageSquareText, title: 'Engagement log', text: 'Track comments, messages and follow-ups so nothing slips.' },
  { icon: Youtube, title: 'YouTube upload', text: 'Publish a video to your channel straight from a post.' },
  { icon: HardDrive, title: 'Yours to keep', text: 'Your workspace is stored in your browser, with export and restore.' },
]

function Landing() {
  useDocumentTitle(
    'Social Media Content Planner & Publishing Workspace',
    'Plan social media content, organise brand accounts, draft posts, manage your content calendar and track engagement follow-ups in one focused workspace with MultiPublish.',
    { indexable: true },
  )
  return (
    <>
      <section className="py-14 text-center sm:py-24">
        <p className="haven-page-eyebrow mb-4">CONTENT WORKSPACE</p>
        <h1 className="mx-auto max-w-3xl text-4xl font-semibold leading-[1.08] tracking-[-0.035em] sm:text-6xl">
          One calm place to plan and publish everywhere.
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-base leading-7 text-muted sm:text-lg">
          MultiPublish helps creators and small teams organise brands, write posts, schedule a calendar and follow up on engagement.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <ButtonLink to="/dashboard">Open workspace</ButtonLink>
          <ButtonLink to="/pricing" variant="secondary">See plans</ButtonLink>
        </div>
      </section>

      <section aria-labelledby="features-heading">
        <h2 id="features-heading" className="sr-only">Features</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(({ icon: Icon, title, text }) => (
            <Card key={title} className="p-5">
              <span className="mb-3 flex size-10 items-center justify-center rounded-xl bg-brand-50 text-brand-800"><Icon size={19} aria-hidden="true" /></span>
              <h3 className="text-base font-semibold">{title}</h3>
              <p className="mt-1.5 text-sm leading-6 text-muted">{text}</p>
            </Card>
          ))}
        </div>
      </section>
    </>
  )
}

export default Landing
