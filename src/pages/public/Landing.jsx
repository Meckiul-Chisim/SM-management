import { CalendarDays, Cloud, ImagePlus, MessageSquareText, PanelsTopLeft, StickyNote } from 'lucide-react'
import { Link } from 'react-router-dom'
import ButtonLink from '../../components/ui/ButtonLink.jsx'
import Card from '../../components/ui/Card.jsx'
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js'

const features = [
  { icon: PanelsTopLeft, title: 'Organise brands and content', text: 'Keep brand details, profile references, drafts and planning work together in one workspace.' },
  { icon: CalendarDays, title: 'Plan your content calendar', text: 'Choose dates, organise a posting rhythm and see what is coming up. A planned date is a reminder, not an automatic platform booking.' },
  { icon: ImagePlus, title: 'Attach images and videos', text: 'Keep the media for each post with its draft, so everything you need to publish is in one place. Files stay in your workspace. The only uploads TSOMA can make are a YouTube video or an Instagram Reel you choose to post yourself.' },
  { icon: MessageSquareText, title: 'Track follow-ups', text: 'Log comments or messages yourself, add a due date and keep track of what still needs a reply.' },
  { icon: Cloud, title: 'Keep your workspace in sync', text: 'Sign in to save your workspace to your account and access it across devices. Media may have separate device or storage requirements.' },
  { icon: StickyNote, title: 'Profiles are notes, not connections', text: 'Save the handles you use for each brand as reference notes. TSOMA never signs in to your social accounts.' },
]

function Landing() {
  useDocumentTitle(
    'TSOMA – Social Media Management & Content Publishing Workspace',
    'Plan, create, organize and manage your social media presence with TSOMA. Your unified workspace for content planning, publishing workflow, brand management and insights. You publish on each platform yourself, except YouTube uploads and Instagram Reels you choose to make.',
    { indexable: true },
  )

  return (
    <>
      <section className="mp-banner mp-banner--hero mb-12 mt-6 text-center" data-tone="sunset">
        <p className="haven-page-eyebrow mp-banner__eyebrow relative z-[1] mb-4">CREATE. ORGANIZE. PUBLISH.</p>
        <h1 className="mp-banner__title relative z-[1] mx-auto max-w-3xl text-4xl font-semibold leading-[1.08] tracking-[-0.035em] sm:text-6xl">
          Your Social Media Workflow, All in One Workspace.
        </h1>
        <p className="mp-banner__text relative z-[1] mx-auto mt-5 max-w-2xl text-base leading-7 sm:text-lg">
          Plan your content, manage your brands, organize publishing and track your social media workflow from one unified workspace. Prepare everything here, then publish on the platforms you use. For YouTube and Instagram you can optionally post straight from a post.
        </p>
        <div className="relative z-[1] mt-8 flex flex-wrap justify-center gap-3">
          <ButtonLink to="/dashboard">Open workspace</ButtonLink>
          <ButtonLink to="/pricing" variant="secondary">Compare plans</ButtonLink>
        </div>
        <p className="mp-banner__text relative z-[1] mx-auto mt-5 max-w-2xl text-xs leading-5">
          Social handles are saved as notes only. YouTube and Instagram are the optional connections: read-only YouTube for the Leaderboard and, if you turn them on, upload-only YouTube and Instagram Reels for publishing.
        </p>
      </section>

      <section aria-labelledby="features-heading" className="mb-14">
        <div className="mb-6 text-center">
          <p className="haven-page-eyebrow mb-2">WHAT YOU CAN DO TODAY</p>
          <h2 id="features-heading" className="text-2xl font-semibold tracking-tight">A clearer workflow, from idea to plan</h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(({ icon: Icon, title, text }, index) => (
            <Card key={title} className="p-5">
              <span className="mp-bento__icon mb-3" data-tone={['blue', 'red', 'amber', 'green', 'blue', 'red'][index % 6]}><Icon size={19} aria-hidden="true" /></span>
              <h3 className="text-base font-semibold">{title}</h3>
              <p className="mt-1.5 text-sm leading-6 text-muted">{text}</p>
            </Card>
          ))}
        </div>
      </section>

      <section aria-labelledby="scope-heading" className="mb-8 rounded-2xl border border-line bg-surface/70 p-6 sm:p-8">
        <p className="haven-page-eyebrow mb-2">NO SURPRISES</p>
        <h2 id="scope-heading" className="text-xl font-semibold tracking-tight">What TSOMA does—and does not do</h2>
        <div className="mt-5 grid gap-6 sm:grid-cols-2">
          <div>
            <h3 className="text-sm font-semibold text-ink">Available now</h3>
            <ul className="mt-2 space-y-2 text-sm leading-6 text-muted">
              <li>• Brand and social-profile organisation</li>
              <li>• Drafts, post statuses and calendar planning</li>
              <li>• Copy your prepared content and publish it yourself</li>
              <li>• Optional YouTube upload and Instagram Reel from a post, only when you press the button</li>
              <li>• Manually logged engagement and follow-ups</li>
              <li>• Workspace account sync, backups and billing</li>
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-ink">Not available yet</h3>
            <ul className="mt-2 space-y-2 text-sm leading-6 text-muted">
              <li>• Automatic or scheduled publishing</li>
              <li>• Publishing to platforms other than YouTube and Instagram</li>
              <li>• A live social inbox or live platform performance analytics</li>
              <li>• AI-powered writing—the draft helper uses local templates</li>
              <li>• Team seats, roles and approval workflows</li>
            </ul>
          </div>
        </div>
        <Link to="/roadmap" className="mt-5 inline-flex text-sm font-semibold text-brand-800 underline underline-offset-4">See what is planned</Link>
      </section>
    </>
  )
}

export default Landing
