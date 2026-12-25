import { Check, Copy, Plus, Users } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx'
import { SelectField, TextField } from '../components/ui/Field.jsx'
import Modal from '../components/ui/Modal.jsx'
import Notice from '../components/ui/Notice.jsx'
import PageHeader from '../components/ui/PageHeader.jsx'
import { SITE_URL } from '../config/downloads.js'
import { useAuth } from '../hooks/useAuth.js'
import { useDocumentTitle } from '../hooks/useDocumentTitle.js'
import { useTeams } from '../hooks/useTeams.js'
import { useToast } from '../hooks/useToast.js'
import { createInvite, createTeam, leaveTeam, removeMember, revokeInvite, setApprovalRule, setMemberRole } from '../services/teamsApi.js'
import { isNativeApp } from '../utils/platform.js'

const ROLE_LABELS = { owner: 'Owner', editor: 'Editor', approver: 'Approver', viewer: 'Viewer' }
const ROLE_HELP = {
  editor: 'Can edit and submit posts for approval.',
  approver: 'Can edit, and approve posts or request changes.',
  viewer: 'Can read everything but not change it.',
}
const inviteLink = (token) => `${isNativeApp() ? SITE_URL : window.location.origin}/join/${token}`
const when = (value) => new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

function InviteSection({ team, onChanged, run }) {
  const [role, setRole] = useState('editor')
  const [created, setCreated] = useState(null)
  const [copied, setCopied] = useState(false)
  const full = team.seats.used >= team.seats.limit

  async function make() {
    const result = await run((token) => createInvite(token, team.id, role))
    if (result) { setCreated({ link: inviteLink(result.token), expiresAt: result.expiresAt }); setCopied(false); onChanged() }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(created.link); setCopied(true) } catch { setCopied(false) }
  }

  return (
    <div className="mt-6 border-t border-line pt-5">
      <h3 className="text-sm font-semibold text-ink">Invite someone</h3>
      <p className="mt-1 text-sm text-muted">Create a link and send it yourself. It works once and expires in 7 days. No email is sent.</p>
      <div className="mt-3 grid gap-3 sm:max-w-xl sm:grid-cols-[1fr_auto] sm:items-end">
        <SelectField label="Role" hint={ROLE_HELP[role]} value={role} onChange={(event) => setRole(event.target.value)}>
          <option value="editor">Editor</option>
          <option value="approver">Approver</option>
          <option value="viewer">Viewer</option>
        </SelectField>
        <Button onClick={make} disabled={full}>Create invite link</Button>
      </div>
      {full && <p className="mt-2 text-sm text-muted">All {team.seats.limit} {team.seats.limit === 1 ? 'seat is' : 'seats are'} used. Remove a member, or <Link to="/billing" className="font-medium text-brand-700 underline">choose a plan with more team members</Link>.</p>}
      {created && (
        <div className="mt-4 rounded-xl border border-line bg-surface p-3 sm:max-w-xl">
          <p className="text-xs text-muted">Copy this link now. For safety it is not shown again. Expires {when(created.expiresAt)}.</p>
          <div className="mt-2 flex items-center gap-2">
            <input readOnly value={created.link} aria-label="Invite link" onFocus={(event) => event.target.select()} className="min-w-0 flex-1 rounded-lg border border-line bg-panel px-3 py-2 text-sm text-ink" />
            <Button variant="secondary" size="sm" onClick={copy}>{copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}{copied ? 'Copied' : 'Copy'}</Button>
          </div>
        </div>
      )}
      {team.invites.length > 0 && (
        <ul className="mt-4 space-y-2 sm:max-w-xl" aria-label="Unused invites">
          {team.invites.map((invite) => (
            <li key={invite.id} className="flex items-center justify-between gap-3 text-sm">
              <span className="text-muted">{ROLE_LABELS[invite.role]} invite · expires {when(invite.expiresAt)}</span>
              <Button variant="ghost" size="sm" onClick={async () => { if (await run((token) => revokeInvite(token, team.id, invite.id))) onChanged() }}>Revoke</Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function TeamCard({ team, active, onOpen, onChanged, run }) {
  const isOwner = team.role === 'owner'
  const [removing, setRemoving] = useState(null)
  const [leaving, setLeaving] = useState(false)

  return (
    <Card as="section" className="mb-6 p-5" aria-label={team.name}>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold text-ink">{team.name}</h2>
        <Badge>{ROLE_LABELS[team.role]}</Badge>
        <span className="text-sm text-muted">{team.seats.used} of {team.seats.limit} seats · {team.plan} plan</span>
        <div className="ml-auto">
          {active ? <Badge tone="success">Open now</Badge> : <Button variant="secondary" size="sm" onClick={() => onOpen()}>Open this workspace</Button>}
        </div>
      </div>

      <ul className="mt-4 divide-y divide-line" aria-label={`${team.name} members`}>
        {team.members.map((member) => (
          <li key={member.userId} className="flex flex-wrap items-center gap-3 py-3">
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{member.email || 'Member'}{member.you ? ' (you)' : ''}</span>
            {isOwner && member.role !== 'owner' ? (
              <>
                <select
                  aria-label={`Role for ${member.email}`}
                  value={member.role}
                  onChange={async (event) => { const role = event.target.value; if (await run((token) => setMemberRole(token, team.id, member.userId, role))) onChanged() }}
                  className="rounded-lg border border-line bg-panel px-2 py-1.5 text-sm text-ink"
                >
                  <option value="editor">Editor</option>
                  <option value="approver">Approver</option>
                  <option value="viewer">Viewer</option>
                </select>
                <Button variant="ghost" size="sm" onClick={() => setRemoving(member)}>Remove</Button>
              </>
            ) : <Badge tone="neutral">{ROLE_LABELS[member.role]}</Badge>}
          </li>
        ))}
      </ul>

      {isOwner && (
        <label className="mt-5 flex items-start gap-3 rounded-lg border border-line p-3 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 size-4"
            checked={team.requireApproval}
            onChange={async (event) => { const required = event.target.checked; if (await run((token) => setApprovalRule(token, team.id, required))) onChanged() }}
          />
          <span>
            <span className="block font-medium text-ink">Require approval before Ready or Planned</span>
            <span className="block text-muted">A post can only be Ready or Planned once an approver or the owner approves it, and nobody can approve a post they submitted themselves. Needs at least two people who can approve between you.</span>
          </span>
        </label>
      )}
      {!isOwner && team.requireApproval && <p className="mt-5 text-sm text-muted">This team requires approval before a post is Ready or Planned.</p>}
      {isOwner && <InviteSection team={team} onChanged={onChanged} run={run} />}
      {!isOwner && <div className="mt-5"><Button variant="secondary" size="sm" onClick={() => setLeaving(true)}>Leave team</Button></div>}

      {removing && (
        <ConfirmDialog title={`Remove ${removing.email || 'this member'}?`} confirmLabel="Remove" onCancel={() => setRemoving(null)}
          onConfirm={async () => { const target = removing; setRemoving(null); if (await run((token) => removeMember(token, team.id, target.userId))) onChanged() }}>
          They lose access to this team workspace. Nothing in the workspace is deleted.
        </ConfirmDialog>
      )}
      {leaving && (
        <ConfirmDialog title={`Leave ${team.name}?`} confirmLabel="Leave" onCancel={() => setLeaving(false)}
          onConfirm={async () => { setLeaving(false); if (await run((token) => leaveTeam(token, team.id))) { onOpen(''); onChanged() } }}>
          You lose access to this team workspace until the owner invites you again.
        </ConfirmDialog>
      )}
    </Card>
  )
}

function Team() {
  useDocumentTitle('Team')
  const { configured, getToken } = useAuth()
  const { teams, activeTeamId, setActiveTeamId, refresh, error, settled } = useTeams()
  const toast = useToast()
  const [name, setName] = useState('')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const [creating, setCreating] = useState(false)

  // Runs one server action. Errors are shown, never swallowed. Returns the result, or null.
  async function run(task) {
    setProblem('')
    setBusy(true)
    try {
      return await task(await getToken())
    } catch (failure) {
      setProblem(failure.message)
      return null
    } finally {
      setBusy(false)
    }
  }

  async function submitCreate(event) {
    event.preventDefault()
    const result = await run((token) => createTeam(token, name))
    if (!result) return
    setName('')
    setCreating(false)
    await refresh()
    setActiveTeamId(result.teamId)
    toast.show('Team created.')
  }

  const header = <PageHeader title="Team" description="Share a workspace with your team. Editors write, approvers sign off, viewers read." />
  if (!configured) return <>{header}<Notice tone="info">Team workspaces need an account, and accounts are not set up on this site.</Notice></>

  return (
    <>
      {header}
      {error && <Notice tone="warning" className="mb-5">Teams could not be loaded: {error}</Notice>}
      {problem && !creating && <Notice tone="danger" className="mb-5">{problem}</Notice>}
      {teams.map((team) => (
        <TeamCard key={team.id} team={team} active={team.id === activeTeamId} onOpen={(id = team.id) => setActiveTeamId(id)} onChanged={refresh} run={run} />
      ))}
      <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center" aria-label="Add a team">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-800"><Users size={20} aria-hidden="true" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold text-ink">{teams.length ? 'Add another team' : 'Work together in a team'}</h2>
          <p className="mt-1 text-sm text-muted">A team has its own shared workspace. It uses your plan for its limits, including how many people can join: 1 on Free, 2 on Creator, 3 on Pro, 5 on Business and 15 on Agency. Your personal workspace is not changed.</p>
        </div>
        <Button onClick={() => { setProblem(''); setName(''); setCreating(true) }} disabled={!settled}><Plus size={17} aria-hidden="true" />Add team</Button>
      </Card>
      {creating && (
        <Modal title="Add a team" description="Choose a name your team will recognise. You can invite people afterwards." onClose={() => setCreating(false)}>
          <form onSubmit={submitCreate} className="space-y-4" noValidate>
            <TextField label="Team name" value={name} onChange={(event) => setName(event.target.value)} maxLength={60} autoComplete="off" data-autofocus />
            {problem && <p role="alert" className="text-sm font-medium text-danger">{problem}</p>}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="secondary" onClick={() => setCreating(false)}>Cancel</Button>
              <Button type="submit" disabled={busy}>Create team</Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  )
}

export default Team
