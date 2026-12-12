import { Check, ExternalLink } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import Button from '../components/ui/Button.jsx'
import ButtonLink from '../components/ui/ButtonLink.jsx'
import Card from '../components/ui/Card.jsx'
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx'
import Notice from '../components/ui/Notice.jsx'
import PageHeader from '../components/ui/PageHeader.jsx'
import { FEATURE_LABELS, LIMIT_LABELS, PLAN_ORDER, PLANS, describeLimit, getPlan, getLimit, isPaidPlan, limitText, planDirection, priceLabel } from '../config/plans.js'
import { useAuth } from '../hooks/useAuth.js'
import { useBilling } from '../hooks/useBilling.js'
import { useDocumentTitle } from '../hooks/useDocumentTitle.js'
import { useToast } from '../hooks/useToast.js'
import { countUsage } from '../utils/usage.js'
import { useWorkspace } from '../hooks/useWorkspace.js'
import { changeCancellation, openPortal, requestPlanChange, startCheckout } from '../services/billingApi.js'
import { fetchPlatforms } from '../services/connectionsApi.js'

const date = (value) => (value ? new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : '')

// Amounts arrive in the smallest unit of the currency (cents).
function money(amount, currency) {
  if (amount === null || amount === undefined || !currency) return '—'
  try {
    const formatter = new Intl.NumberFormat(undefined, { style: 'currency', currency })
    return formatter.format(amount / 10 ** formatter.resolvedOptions().maximumFractionDigits)
  } catch {
    return `${amount / 100} ${currency}`
  }
}

const PAYMENT_LABELS = { succeeded: 'Paid', failed: 'Failed', cancelled: 'Cancelled', processing: 'Processing', refunded: 'Refunded', partially_refunded: 'Partly refunded' }
const hasAnnual = PLAN_ORDER.some((id) => PLANS[id].paid && PLANS[id].displayPrice.annual)

function Billing() {
  useDocumentTitle('Billing')
  const { configured, loading, user, getToken, signOut } = useAuth()
  const { status, error, entitlement, subscription, payments, refresh } = useBilling()
  const { data } = useWorkspace()
  const toast = useToast()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [busy, setBusy] = useState('')
  const [interval, setInterval] = useState('monthly')
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [connectedAccountCount, setConnectedAccountCount] = useState(null)
  const [connectionsUnavailable, setConnectionsUnavailable] = useState(false)
  const returning = params.get('checkout') === 'return'

  // The plan quota counts saved platform connections, including connections that need reconnecting—not profile handles saved under Brands.
  useEffect(() => {
    let current = true
    if (!user) return () => { current = false }
    getToken()
      .then((token) => fetchPlatforms(token))
      .then((result) => {
        if (!current) return
        setConnectedAccountCount((result.platforms || []).filter((platform) => !['not_connected', 'unavailable'].includes(platform.status)).length)
        setConnectionsUnavailable(false)
      })
      .catch(() => {
        if (!current) return
        setConnectionsUnavailable(true)
      })
    return () => { current = false }
  }, [user, getToken])
  const polls = useRef(0)

  // Back from checkout: the plan only changes once Dodo's confirmation reaches the server,
  // which can take a few seconds, so check a few times.
  useEffect(() => {
    if (!returning || !user || entitlement.planId !== 'free' || polls.current >= 10) return undefined
    const timer = setTimeout(() => { polls.current += 1; refresh() }, 3000)
    return () => clearTimeout(timer)
  }, [returning, user, entitlement.planId, status, refresh])

  async function run(label, task, success) {
    setBusy(label)
    try {
      const result = await task(await getToken())
      if (result?.url) { window.location.assign(result.url); return }
      if (success) toast.show(success)
      await refresh()
    } catch (failure) {
      toast.show(failure.message, 'info')
    }
    setBusy('')
  }

  async function choosePlan(planId) {
    setBusy(planId)
    try {
      const token = await getToken()
      if (subscription && isPaidPlan(entitlement.planId)) {
        await requestPlanChange(token, planId, interval)
        toast.show('Plan change requested. It will appear here once confirmed.')
        navigate('/billing?checkout=return')
      } else {
        const { url } = await startCheckout(token, planId, interval)
        // Dodo confirms payment server-side before entitlements change.
        window.location.assign(url)
        return
      }
    } catch (failure) {
      toast.show(failure.code === 'plan_not_configured' ? 'This plan is not available to buy yet.' : failure.message, 'info')
    }
    setBusy('')
    await refresh()
  }

  const header = <PageHeader title="Billing" description="Your plan, usage and payment history." />

  if (!configured) {
    return <>{header}<Notice tone="info">Accounts and billing are not set up on this site, so every feature is available without a plan.</Notice></>
  }
  if (loading) return <>{header}<p className="text-sm text-muted" role="status">Loading…</p></>
  if (!user) {
    return (
      <>{header}
        <Card className="p-6">
          <p className="text-sm text-muted">Sign in to see your plan and manage billing.</p>
          <div className="mt-4 flex gap-2"><ButtonLink to="/login?next=/billing">Sign in</ButtonLink><ButtonLink to="/signup?next=/billing" variant="secondary">Create account</ButtonLink></div>
        </Card>
      </>
    )
  }

  const plan = getPlan(entitlement.planId)
  const usage = { ...countUsage(data), connectedAccounts: connectedAccountCount }
  const paid = isPaidPlan(entitlement.planId)
  const confirming = returning && !paid && polls.current < 10

  return (
    <>
      <PageHeader title="Billing" description={`Signed in as ${user.email}.`} actions={<Button variant="secondary" onClick={signOut}>Sign out</Button>} />
      <div className="space-y-5">
        {confirming && <Notice tone="info"><span role="status">Confirming your payment… your plan will update here as soon as it is verified.</span></Notice>}
        {returning && !paid && !confirming && <Notice tone="warning">We have not received confirmation yet. If you completed payment, refresh in a minute; your plan updates automatically.</Notice>}
        {status === 'error' && <Notice tone="danger">{error}</Notice>}
        {entitlement.isManual && <Notice tone="info">Your Agency plan is manually enabled for this account. Billing controls are disabled for this entitlement.</Notice>}
        {entitlement.restricted && <Notice tone="warning">There is a problem with your last payment, so you are on the Free plan for now. Update your payment method to restore access.</Notice>}
        {entitlement.graceEndsAt && <Notice tone="warning">Your last renewal failed. You keep your plan until {date(entitlement.graceEndsAt)}. Update your payment method to avoid losing access.</Notice>}
        {entitlement.cancelsAt && <Notice tone="info">Your subscription is set to end on {date(entitlement.cancelsAt)}. You keep {plan.name} until then.</Notice>}

        <Card className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="haven-page-eyebrow mb-1">CURRENT PLAN</p>
              <h2 className="text-2xl font-semibold tracking-[-0.02em]">{plan.name}</h2>
              {entitlement.isManual ? <p className="mt-1 text-sm text-muted">Agency access granted by MultiPublish administration. No payment is required for this access.</p> : paid && subscription?.currentPeriodEnd && !entitlement.cancelsAt && <p className="mt-1 text-sm text-muted">Renews on {date(subscription.currentPeriodEnd)}.</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              {!entitlement.isManual && <ButtonLink to="/pricing" variant={paid ? 'secondary' : 'primary'}>{paid ? 'Change plan' : 'See paid plans'}</ButtonLink>}
              {subscription && <Button variant="secondary" disabled={Boolean(busy)} onClick={() => run('portal', openPortal)}>{busy === 'portal' ? 'Opening…' : 'Payment method & invoices'}</Button>}
              {paid && !entitlement.cancelsAt && <Button variant="ghost" onClick={() => setConfirmCancel(true)}>Cancel subscription</Button>}
              {paid && entitlement.cancelsAt && <Button variant="secondary" disabled={Boolean(busy)} onClick={() => run('resume', (token) => changeCancellation(token, 'resume'), 'Resume requested. It will update here shortly.')}>Keep my subscription</Button>}
            </div>
          </div>
        </Card>

        <section aria-labelledby="available-plans-heading">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="haven-page-eyebrow mb-1">PLANS</p>
              <h2 id="available-plans-heading" className="text-xl font-semibold tracking-tight">Choose the right plan</h2>
              <p className="mt-1 text-sm text-muted">Compare every MultiPublish plan and switch whenever your needs change.</p>
            </div>
            {hasAnnual && (
              <div className="flex rounded-full border border-line p-1" role="group" aria-label="Billing period">
                {['monthly', 'annual'].map((value) => (
                  <button key={value} type="button" aria-pressed={interval === value} onClick={() => setInterval(value)}
                    className={`min-h-9 rounded-full px-3 text-sm font-semibold transition-colors ${interval === value ? 'bg-brand-700 text-on-brand' : 'text-muted hover:text-ink'}`}>
                    {value === 'monthly' ? 'Monthly' : 'Annual'}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            {PLAN_ORDER.map((id) => {
              const option = PLANS[id]
              const price = priceLabel(id, interval)
              const current = entitlement.planId === id
              return (
                <Card key={id} className={`flex flex-col p-5 ${option.highlighted ? 'ring-2 ring-brand-700' : ''}`}>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-lg font-semibold">{option.name}</h3>
                    {current && <span className="rounded-full bg-brand-50 px-2 py-1 text-xs font-semibold text-brand-800">Current</span>}
                    {!current && option.highlighted && <span className="rounded-full bg-brand-50 px-2 py-1 text-xs font-semibold text-brand-800">Popular</span>}
                  </div>
                  <p className="mt-1 min-h-12 text-sm leading-6 text-muted">{option.tagline}</p>
                  <p className="mt-4 text-2xl font-semibold tracking-tight">
                    {price === 'Free' ? 'Free' : price || <span className="text-base text-muted">Price at checkout</span>}
                    {price && price !== 'Free' && <span className="ml-1 text-xs font-normal text-muted">/ {interval === 'monthly' ? 'month' : 'year'}</span>}
                  </p>
                  <ul className="mt-5 flex-1 space-y-2.5 text-sm">
                    {Object.keys(LIMIT_LABELS).map((key) => (
                      <li key={key} className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-brand-700" aria-hidden="true" />{limitText(key, option.limits[key])}</li>
                    ))}
                    {Object.entries(FEATURE_LABELS).filter(([key]) => option.features[key]).map(([key, label]) => (
                      <li key={key} className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-brand-700" aria-hidden="true" />{label}</li>
                    ))}
                  </ul>
                  <div className="mt-6">
                    {!option.paid ? (
                      <Button className="w-full" variant="secondary" disabled={current} onClick={() => navigate('/dashboard')}>{current ? 'Your current plan' : 'Open workspace'}</Button>
                    ) : !configured ? (
                      <Button className="w-full" disabled>Not available yet</Button>
                    ) : entitlement.isManual ? (
                      <Button className="w-full" variant="secondary" disabled>Included in Agency access</Button>
                    ) : current ? (
                      <Button className="w-full" variant="secondary" disabled>Your current plan</Button>
                    ) : (
                      <Button className="w-full" variant={option.highlighted ? 'primary' : 'secondary'} disabled={Boolean(busy)} onClick={() => choosePlan(id)}>
                        {busy === id ? 'Please wait…' : subscription && paid ? (planDirection(entitlement.planId, id) === 'upgrade' ? `Upgrade to ${option.name}` : `Switch to ${option.name}`) : `Choose ${option.name}`}
                      </Button>
                    )}
                  </div>
                </Card>
              )
            })}
          </div>
          <p className="mt-3 text-xs text-muted">{entitlement.isManual ? 'Your Agency access is managed separately from paid subscriptions.' : 'Plan access is updated only after the payment provider confirms the change. Displayed prices are the configured plan prices; final charges are confirmed at checkout.'}</p>
        </section>

        <Card className="p-5 sm:p-6">
          <h2 className="text-base font-semibold">Usage</h2>
          <p className="mt-1 text-xs leading-5 text-muted">Connected accounts counts saved platform connections (including ones that need reconnecting), not social handles saved as profile references under Brands. YouTube is currently the only available connection.</p>
          <dl className="mt-3 grid gap-4 sm:grid-cols-3">
            {Object.entries(LIMIT_LABELS).map(([key, label]) => {
              const limit = getLimit(entitlement.planId, key)
              return (
                <div key={key}>
                  <dt className="text-sm text-muted">{label}</dt>
                  <dd className="mt-0.5 text-lg font-semibold">{key === 'connectedAccounts' ? (connectionsUnavailable ? 'Unavailable' : connectedAccountCount === null ? 'Loading…' : connectedAccountCount) : usage[key]} <span className="text-sm font-normal text-muted">of {describeLimit(limit).toLowerCase()}</span></dd>
                </div>
              )
            })}
          </dl>
        </Card>

        <Card className="p-5 sm:p-6">
          <h2 className="text-base font-semibold">Payment history</h2>
          {payments.length === 0 ? (
            <p className="mt-2 text-sm text-muted">No payments yet.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[30rem] text-left text-sm">
                <thead className="text-muted"><tr><th className="py-2 pr-4 font-medium">Date</th><th className="py-2 pr-4 font-medium">Amount</th><th className="py-2 pr-4 font-medium">Status</th><th className="py-2 font-medium"><span className="sr-only">Invoice</span></th></tr></thead>
                <tbody>
                  {payments.map((payment) => (
                    <tr key={payment.id} className="border-t border-line">
                      <td className="py-2.5 pr-4">{date(payment.date)}</td>
                      <td className="py-2.5 pr-4">{money(payment.amount, payment.currency)}</td>
                      <td className="py-2.5 pr-4">{PAYMENT_LABELS[payment.status] || payment.status}</td>
                      <td className="py-2.5 text-right">{payment.invoiceUrl && <a className="inline-flex items-center gap-1 font-medium underline underline-offset-4" href={payment.invoiceUrl} target="_blank" rel="noreferrer">Invoice <ExternalLink size={13} aria-hidden="true" /></a>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <p className="text-sm text-muted">Questions about a charge? Use <Link className="underline underline-offset-4" to="/settings">Settings</Link> to export your workspace, and the invoice links above for receipts.</p>
      </div>

      {confirmCancel && (
        <ConfirmDialog
          title="Cancel your subscription?"
          confirmLabel="Cancel at period end"
          onCancel={() => setConfirmCancel(false)}
          onConfirm={() => { setConfirmCancel(false); run('cancel', (token) => changeCancellation(token, 'cancel'), 'Cancellation requested. You keep your plan until the period ends.') }}
        >
          You keep your plan until the end of the period you have paid for. You can change your mind before then.
        </ConfirmDialog>
      )}
    </>
  )
}

export default Billing
