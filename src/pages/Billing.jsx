import { ExternalLink } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import Button from '../components/ui/Button.jsx'
import ButtonLink from '../components/ui/ButtonLink.jsx'
import Card from '../components/ui/Card.jsx'
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx'
import Notice from '../components/ui/Notice.jsx'
import PageHeader from '../components/ui/PageHeader.jsx'
import { LIMIT_LABELS, describeLimit, getPlan, getLimit, isPaidPlan } from '../config/plans.js'
import { useAuth } from '../hooks/useAuth.js'
import { useBilling } from '../hooks/useBilling.js'
import { useDocumentTitle } from '../hooks/useDocumentTitle.js'
import { useToast } from '../hooks/useToast.js'
import { countUsage } from '../utils/usage.js'
import { useWorkspace } from '../hooks/useWorkspace.js'
import { changeCancellation, openPortal } from '../services/billingApi.js'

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

function Billing() {
  useDocumentTitle('Billing')
  const { configured, loading, user, getToken, signOut } = useAuth()
  const { status, error, entitlement, subscription, payments, refresh } = useBilling()
  const { data } = useWorkspace()
  const toast = useToast()
  const [params] = useSearchParams()
  const [busy, setBusy] = useState('')
  const [confirmCancel, setConfirmCancel] = useState(false)
  const returning = params.get('checkout') === 'return'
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
  const usage = countUsage(data)
  const paid = isPaidPlan(entitlement.planId)
  const confirming = returning && !paid && polls.current < 10

  return (
    <>
      <PageHeader title="Billing" description={`Signed in as ${user.email}.`} actions={<Button variant="secondary" onClick={signOut}>Sign out</Button>} />
      <div className="space-y-5">
        {confirming && <Notice tone="info"><span role="status">Confirming your payment… your plan will update here as soon as it is verified.</span></Notice>}
        {returning && !paid && !confirming && <Notice tone="warning">We have not received confirmation yet. If you completed payment, refresh in a minute; your plan updates automatically.</Notice>}
        {status === 'error' && <Notice tone="danger">{error}</Notice>}
        {entitlement.restricted && <Notice tone="warning">There is a problem with your last payment, so you are on the Free plan for now. Update your payment method to restore access.</Notice>}
        {entitlement.graceEndsAt && <Notice tone="warning">Your last renewal failed. You keep your plan until {date(entitlement.graceEndsAt)}. Update your payment method to avoid losing access.</Notice>}
        {entitlement.cancelsAt && <Notice tone="info">Your subscription is set to end on {date(entitlement.cancelsAt)}. You keep {plan.name} until then.</Notice>}

        <Card className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="haven-page-eyebrow mb-1">CURRENT PLAN</p>
              <h2 className="text-2xl font-semibold tracking-[-0.02em]">{plan.name}</h2>
              {paid && subscription?.currentPeriodEnd && !entitlement.cancelsAt && <p className="mt-1 text-sm text-muted">Renews on {date(subscription.currentPeriodEnd)}.</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              <ButtonLink to="/pricing" variant={paid ? 'secondary' : 'primary'}>{paid ? 'Change plan' : 'See paid plans'}</ButtonLink>
              {subscription && <Button variant="secondary" disabled={Boolean(busy)} onClick={() => run('portal', openPortal)}>{busy === 'portal' ? 'Opening…' : 'Payment method & invoices'}</Button>}
              {paid && !entitlement.cancelsAt && <Button variant="ghost" onClick={() => setConfirmCancel(true)}>Cancel subscription</Button>}
              {paid && entitlement.cancelsAt && <Button variant="secondary" disabled={Boolean(busy)} onClick={() => run('resume', (token) => changeCancellation(token, 'resume'), 'Resume requested. It will update here shortly.')}>Keep my subscription</Button>}
            </div>
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <h2 className="text-base font-semibold">Usage</h2>
          <dl className="mt-3 grid gap-4 sm:grid-cols-3">
            {Object.entries(LIMIT_LABELS).map(([key, label]) => {
              const limit = getLimit(entitlement.planId, key)
              return (
                <div key={key}>
                  <dt className="text-sm text-muted">{label}</dt>
                  <dd className="mt-0.5 text-lg font-semibold">{usage[key]} <span className="text-sm font-normal text-muted">of {describeLimit(limit).toLowerCase()}</span></dd>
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
