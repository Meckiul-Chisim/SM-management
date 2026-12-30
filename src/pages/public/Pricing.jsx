import { Check } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import Button from '../../components/ui/Button.jsx'
import ButtonLink from '../../components/ui/ButtonLink.jsx'
import Card from '../../components/ui/Card.jsx'
import Notice from '../../components/ui/Notice.jsx'
import { FEATURE_LABELS, LIMIT_LABELS, PLANS, PLAN_ORDER, limitText, planDirection, priceLabel } from '../../config/plans.js'
import { useAuth } from '../../hooks/useAuth.js'
import { useBilling } from '../../hooks/useBilling.js'
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js'
import { useToast } from '../../hooks/useToast.js'
import { requestPlanChange, startCheckout } from '../../services/billingApi.js'

const hasAnnual = PLAN_ORDER.some((id) => PLANS[id].paid && PLANS[id].displayPrice.annual)

function Pricing() {
  useDocumentTitle('TSOMA Pricing & Plans', 'Compare TSOMA Free, Creator, Pro, Business and Agency plans for organising brands, preparing content and planning social media.', { indexable: true })
  const { configured, user, getToken } = useAuth()
  const { planId, subscription, refresh } = useBilling()
  const toast = useToast()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [interval, setInterval] = useState('monthly')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  const subscribed = planId !== 'free' && subscription

  async function choose(plan) {
    setError('')
    if (!user) return navigate(`/signup?next=${encodeURIComponent('/pricing')}`)
    setBusy(plan)
    try {
      const token = await getToken()
      if (subscribed) {
        await requestPlanChange(token, plan, interval)
        toast.show('Plan change requested. It will appear here once confirmed.')
        navigate('/billing?checkout=return')
      } else {
        const { url } = await startCheckout(token, plan, interval)
        // The payment happens on Dodo's secure page. Access is granted later, by the server,
        // when Dodo confirms the payment.
        window.location.assign(url)
        return
      }
    } catch (failure) {
      setError(failure.code === 'plan_not_configured' ? 'This plan is not available to buy yet.' : failure.message)
    }
    setBusy('')
    refresh()
  }

  function action(plan) {
    if (!plan.paid) return <ButtonLink to="/dashboard" variant="secondary" className="w-full">{planId === 'free' ? 'Your current plan' : 'Open workspace'}</ButtonLink>
    if (!configured) return <Button className="w-full" disabled>Not available yet</Button>
    if (planId === plan.id) return <Button className="w-full" variant="secondary" disabled>Your current plan</Button>
    const label = subscribed ? (planDirection(planId, plan.id) === 'upgrade' ? `Upgrade to ${plan.name}` : `Switch to ${plan.name}`) : `Choose ${plan.name}`
    return <Button className="w-full" variant={plan.highlighted ? 'primary' : 'secondary'} disabled={Boolean(busy)} onClick={() => choose(plan.id)}>{busy === plan.id ? 'Please wait…' : label}</Button>
  }

  return (
    <div className="py-10 sm:py-16">
      <div className="mp-banner mp-banner--hero text-center" data-tone="blue">
        <p className="haven-page-eyebrow mp-banner__eyebrow relative z-[1] mb-3">PRICING</p>
        <h1 className="mp-banner__title relative z-[1] mx-auto max-w-2xl text-4xl font-semibold tracking-[-0.035em] sm:text-5xl">Plans that grow with your content</h1>
        <p className="mp-banner__text relative z-[1] mx-auto mt-4 max-w-2xl">Start free. Upgrade for higher workspace limits as your content workspace grows.</p>
        <p className="mp-banner__text relative z-[1] mx-auto mt-2 max-w-2xl text-xs leading-5">Every plan supports content preparation and planning. Social handles are saved as notes only. No plan includes scheduled publishing, publishing to platforms other than YouTube and Instagram, inbox syncing or live platform analytics. Optional YouTube upload and Instagram Reels posting are available on every plan.</p>
      </div>

      {params.get('checkout') === 'cancelled' && <Notice tone="info" className="mx-auto mt-6 max-w-xl">Checkout was cancelled. You have not been charged.</Notice>}
      {error && <Notice tone="danger" className="mx-auto mt-6 max-w-xl">{error}</Notice>}
      {!configured && <Notice tone="info" className="mx-auto mt-6 max-w-xl">Paid plans open once accounts and billing are set up on this site.</Notice>}

      {hasAnnual && (
        <div className="mt-8 flex justify-center" role="group" aria-label="Billing period">
          {['monthly', 'annual'].map((value) => (
            <button key={value} type="button" aria-pressed={interval === value} onClick={() => setInterval(value)}
              className={`min-h-10 rounded-full px-4 text-sm font-semibold transition-colors ${interval === value ? 'bg-brand-700 text-on-brand' : 'text-muted hover:text-ink'}`}>
              {value === 'monthly' ? 'Monthly' : 'Annual'}
            </button>
          ))}
        </div>
      )}

      <div className="mt-10 grid gap-5 lg:grid-cols-3 xl:grid-cols-5">
        {PLAN_ORDER.map((id) => {
          const plan = PLANS[id]
          const price = priceLabel(id, interval)
          return (
            <Card key={id} className={`flex flex-col p-5 ${plan.highlighted ? 'ring-2 ring-brand-700' : ''}`}>
              <h2 className="text-lg font-semibold">{plan.name}</h2>
              <p className="mt-1 min-h-12 text-sm leading-6 text-muted">{plan.tagline}</p>
              <p className="mt-4 text-3xl font-semibold tracking-[-0.03em]">
                {price === 'Free' ? 'Free' : price || <span className="text-lg text-muted">Shown at checkout</span>}
                {price && price !== 'Free' && <span className="ml-1 text-sm font-normal text-muted">/ {interval === 'monthly' ? 'month' : 'year'}</span>}
              </p>
              <ul className="mt-5 flex-1 space-y-2.5 text-sm">
                {Object.keys(LIMIT_LABELS).map((key) => (
                  <li key={key} className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0 text-brand-700" aria-hidden="true" />{limitText(key, plan.limits[key])}</li>
                ))}
                {Object.entries(FEATURE_LABELS).filter(([key]) => plan.features[key]).map(([key, label]) => (
                  <li key={key} className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0 text-brand-700" aria-hidden="true" />{label}</li>
                ))}
              </ul>
              <div className="mt-6">{action(plan)}</div>
            </Card>
          )
        })}
      </div>
    </div>
  )
}

export default Pricing
